import 'dotenv/config';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './common/prisma/prisma.service';
import { config } from './common/config/auth.config';
import { logger } from './common/utils/logger';
import { sessionService } from './modules/auth/services/session.service';
import { orgEventBus } from './common/events/org-event.bus';
import { slaMonitorService } from './modules/workflow/services/sla-monitor.service';
import { startWebhookWorker } from './modules/integration/webhook.queue';            // Module 14
import { dispatchWebhookEvent } from './modules/integration/integration.service';    // Module 14
import { runDailyCertExportCron } from './modules/integration/sftp-export.worker';  // Module 14 GAP-4
import { auditLog } from './common/audit/audit.logger';                              // §17.1
import { complianceService } from './modules/compliance/compliance.service';         // §17.2

async function bootstrap() {
  logger.info(`Starting COO System API (${config.nodeEnv})`);

  // Connect to database
  await connectDatabase();
  logger.info('Database connected');

  const app = createApp();

  const server = app.listen(config.port, () => {
    logger.info(`🚀 Server running on http://localhost:${config.port}`);
    logger.info(`📖 API prefix: ${config.apiPrefix}`);

    // ---- Background jobs ----

    // Session cleanup: expire idle/old sessions every hour
    const SESSION_CLEANUP_INTERVAL = 60 * 60 * 1000; // 1 hour
    setInterval(async () => {
      try {
        const count = await sessionService.cleanExpiredSessions();
        if (count > 0) logger.info(`Session cleanup: revoked ${count} expired session(s)`);
      } catch (err) {
        logger.error('Session cleanup failed', { error: err });
      }
    }, SESSION_CLEANUP_INTERVAL);

    // Run once on startup too
    sessionService.cleanExpiredSessions().then((n) => {
      if (n > 0) logger.info(`Startup cleanup: revoked ${n} expired session(s)`);
    }).catch(() => {});

    // KYC expiry job: once per day, mark overdue KYC as EXPIRED and revert org status (Gap P2 #11)
    const KYC_EXPIRY_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours
    const runKycExpiry = async () => {
      try {
        const { prisma } = await import('./common/prisma/prisma.service');
        const now = new Date();

        // Find KYC records that are APPROVED but nextReviewAt is in the past
        const expiredKyc = await prisma.kycRecord.findMany({
          where: { status: 'APPROVED', nextReviewAt: { lt: now } },
          select: { id: true, orgId: true },
        });

        if (expiredKyc.length === 0) return;

        // Mark records as EXPIRED + revert org back to PENDING_KYC
        for (const kyc of expiredKyc) {
          await prisma.$transaction([
            prisma.kycRecord.update({
              where: { id: kyc.id },
              data: { status: 'EXPIRED' },
            }),
            prisma.organization.updateMany({
              where: { id: kyc.orgId, status: 'ACTIVE' },
              data: { status: 'PENDING_KYC' },
            }),
          ]);
        }

        logger.info(`KYC expiry job: expired ${expiredKyc.length} KYC record(s), org(s) reverted to PENDING_KYC`);
      } catch (err) {
        logger.error('KYC expiry job failed', { error: err });
      }
    };

    setInterval(runKycExpiry, KYC_EXPIRY_INTERVAL);
    runKycExpiry().catch(() => {}); // Run once on startup

    // ── Membership expiry job: daily — mark ACTIVE memberships past endDate as EXPIRED ──
    const MEMBERSHIP_EXPIRY_INTERVAL = 24 * 60 * 60 * 1000;
    const runMembershipExpiry = async () => {
      try {
        const { prisma } = await import('./common/prisma/prisma.service');
        const { orgEventBus } = await import('./common/events/org-event.bus');
        const now = new Date();

        const expired = await prisma.membership.findMany({
          where: { status: 'ACTIVE', endDate: { lte: now } },
          select: { id: true, orgId: true, memberNo: true, tenantId: true },
        });

        if (expired.length === 0) return;

        for (const m of expired) {
          await prisma.membership.update({ where: { id: m.id }, data: { status: 'EXPIRED' } });
          // §17.1 — audit membership expiry
          auditLog({ tenantId: m.tenantId, action: 'MEMBERSHIP_EXPIRED',
            entityType: 'Membership', entityId: m.id, metadata: { orgId: m.orgId, memberNo: m.memberNo } });
          orgEventBus.publish({ type: 'membership.expired', payload: { membershipId: m.id, orgId: m.orgId, tenantId: m.tenantId, memberNo: m.memberNo } } as any);
        }

        logger.info(`Membership expiry job: expired ${expired.length} membership(s)`);
      } catch (err) {
        logger.error('Membership expiry job failed', { error: err });
      }
    };

    setInterval(runMembershipExpiry, MEMBERSHIP_EXPIRY_INTERVAL);
    runMembershipExpiry().catch(() => {});

    // ── Renewal reminder job: daily — log memberships expiring within renewalReminder days ──
    const REMINDER_INTERVAL_DAYS = 7; // re-send at most once per 7 days
    const runRenewalReminders = async () => {
      try {
        const { prisma } = await import('./common/prisma/prisma.service');
        const now = new Date();
        const dedupCutoff = new Date(now.getTime() - REMINDER_INTERVAL_DAYS * 86400000);

        const memberships = await prisma.membership.findMany({
          where: {
            status: 'ACTIVE',
            endDate: { not: null },
            OR: [
              { lastReminderSentAt: null },
              { lastReminderSentAt: { lt: dedupCutoff } },
            ],
          },
          select: { id: true, memberNo: true, orgId: true, endDate: true, renewalReminder: true, tenantId: true },
        });

        const toRemind: string[] = [];
        for (const m of memberships) {
          if (!m.endDate) continue;
          const daysLeft = Math.ceil((m.endDate.getTime() - now.getTime()) / 86400000);
          if (daysLeft <= m.renewalReminder && daysLeft > 0) {
            // Phase 4: replace this log with real email/SMS notification
            logger.info(`Renewal reminder: ${m.memberNo} expires in ${daysLeft} days`, { membershipId: m.id, orgId: m.orgId });
            toRemind.push(m.id);
          }
        }

        // Stamp lastReminderSentAt so this batch won't fire again for 7 days
        if (toRemind.length > 0) {
          await prisma.membership.updateMany({
            where: { id: { in: toRemind } },
            data: { lastReminderSentAt: now },
          });
          logger.info(`Renewal reminders: ${toRemind.length} membership(s) reminded`, { ids: toRemind });
        }
      } catch (err) {
        logger.error('Renewal reminder job failed', { error: err });
      }
    };

    setInterval(runRenewalReminders, MEMBERSHIP_EXPIRY_INTERVAL);
    runRenewalReminders().catch(() => {});

    // ── KYC-approved event listener → auto-approve pending membership if tier allows ──
    orgEventBus.on('kyc.approved', async (payload: any) => {
      try {
        const { prisma } = await import('./common/prisma/prisma.service');
        const pendingMembership = await prisma.membership.findFirst({
          where: { orgId: payload.orgId, status: 'PENDING' },
          include: { tier: true },
        });
        if (!pendingMembership || !pendingMembership.tier.autoApproval) return;

        const { membershipService } = await import('./modules/membership/services/membership.service');
        await membershipService.approve(
          pendingMembership.id,
          { remarks: 'Auto-approved: KYC approved + tier autoApproval enabled' },
          'SYSTEM',
          pendingMembership.tenantId,
        );
        logger.info('Auto-approved membership on KYC approval', { membershipId: pendingMembership.id, orgId: payload.orgId });
      } catch (err: any) {
        logger.error('Auto-approval on KYC event failed', { error: err?.message });
      }
    });

    // ── Module 4: SLA Monitor — runs every 15 minutes ──
    slaMonitorService.start(15 * 60 * 1000);

    // ── Module 4: Auto-start workflow when application is submitted ──
    orgEventBus.on('application.submitted', async (payload: any) => {
      try {
        const { workflowEngineService } = await import('./modules/workflow/services/workflow-engine.service');
        await workflowEngineService.startWorkflow(payload.applicationId, payload.tenantId);
        logger.info('Workflow auto-started for application', { applicationId: payload.applicationId });
      } catch (err: any) {
        logger.error('Auto-start workflow failed', { error: err?.message, applicationId: payload.applicationId });
      }
    });

    // ── Module 14: GAP-1 — Start BullMQ webhook delivery worker ──
    startWebhookWorker();
    logger.info('🔗 Webhook delivery worker started');

    // ── Module 14: GAP-2 — Wire domain events → outbound webhooks ──
    // COO lifecycle
    orgEventBus.subscribe('coo.submitted', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'COO_SUBMITTED', data: { applicationId: p.applicationId, applicationNo: p.applicationNo, orgId: p.orgId, cooType: p.cooType } });
    });
    orgEventBus.subscribe('coo.approved', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'COO_APPROVED', data: { applicationId: p.applicationId, applicationNo: p.applicationNo, orgId: p.orgId } });
    });
    orgEventBus.subscribe('coo.rejected', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'COO_REJECTED', data: { applicationId: p.applicationId, applicationNo: p.applicationNo, orgId: p.orgId, reason: p.reason } });
    });
    orgEventBus.subscribe('coo.issued', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'COO_ISSUED', data: { applicationId: p.applicationId, applicationNo: p.applicationNo, certificateNo: p.certificateNo, orgId: p.orgId, cooType: p.cooType } });
    });
    orgEventBus.subscribe('coo.rework_required', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'COO_REWORK_REQUIRED', data: { applicationId: p.applicationId, applicationNo: p.applicationNo, orgId: p.orgId, remarks: p.remarks } });
    });
    // Payments
    orgEventBus.subscribe('payment.received', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'PAYMENT_RECEIVED', data: { invoiceId: p.invoiceId, invoiceNo: p.invoiceNo, orgId: p.orgId, amount: p.amount, currency: p.currency } });
    });
    orgEventBus.subscribe('payment.failed', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'PAYMENT_FAILED', data: { invoiceId: p.invoiceId, invoiceNo: p.invoiceNo, orgId: p.orgId, reason: p.reason } });
    });
    // Memberships
    orgEventBus.subscribe('membership.approved', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'MEMBERSHIP_APPROVED', data: { membershipId: p.membershipId, orgId: p.orgId, memberNo: p.memberNo } });
    });
    orgEventBus.subscribe('membership.rejected', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'MEMBERSHIP_REJECTED', data: { membershipId: p.membershipId, orgId: p.orgId, memberNo: p.memberNo, reason: p.reason } });
    });
    // Certificates
    orgEventBus.subscribe('certificate.revoked', async (p) => {
      await dispatchWebhookEvent({ tenantId: p.tenantId, event: 'CERTIFICATE_REVOKED', data: { certificateId: p.certificateId, certificateNo: p.certificateNo, orgId: p.orgId, reason: p.reason } });
    });
    logger.info('🔗 Webhook event bridge registered (10 events)');

    // ── Module 14: GAP-4 — Daily SFTP certificate export cron (runs once/day at midnight) ──
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    const scheduleDailyCertExport = () => {
      // Calculate ms until next midnight UTC
      const now = new Date();
      const nextMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5, 0)); // 00:05 UTC
      const msUntilMidnight = nextMidnight.getTime() - now.getTime();
      setTimeout(() => {
        runDailyCertExportCron().catch((err) => logger.error('Daily cert export cron failed', { error: err?.message }));
        setInterval(() => {
          runDailyCertExportCron().catch((err) => logger.error('Daily cert export cron failed', { error: err?.message }));
        }, TWENTY_FOUR_HOURS);
      }, msUntilMidnight);
      logger.info(`📤 SFTP cert export cron scheduled (next run in ${Math.round(msUntilMidnight / 60000)} min)`);
    };
    scheduleDailyCertExport();

    // ── Module 17: §17.2 — Daily data retention enforcement (runs at 02:00 UTC) ──
    const scheduleRetentionCron = () => {
      const now = new Date();
      // Next 02:00 UTC
      const next2am = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 2, 0, 0));
      const msUntil2am = next2am.getTime() - now.getTime();
      setTimeout(() => {
        complianceService.enforceRetention()
          .then((stats) => logger.info('[Compliance] Daily retention run complete', stats))
          .catch((err) => logger.error('[Compliance] Daily retention run failed', { error: err?.message }));
        setInterval(() => {
          complianceService.enforceRetention()
            .then((stats) => logger.info('[Compliance] Daily retention run complete', stats))
            .catch((err) => logger.error('[Compliance] Daily retention run failed', { error: err?.message }));
        }, 24 * 60 * 60 * 1000);
      }, msUntil2am);
      logger.info(`[Compliance] Daily retention cron scheduled (next run in ${Math.round(msUntil2am / 60000)} min)`);
    };
    scheduleRetentionCron();
  });


  // Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info(`${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDatabase();
      logger.info('Database disconnected. Server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught Exception', { error: err.message, stack: err.stack });
    process.exit(1);
  });
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled Rejection', { reason });
    process.exit(1);
  });
}

bootstrap().catch((err) => {
  console.error('Bootstrap failed:', err);
  process.exit(1);
});
