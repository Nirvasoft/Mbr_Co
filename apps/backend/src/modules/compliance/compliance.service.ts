// lib/modules/compliance/compliance.service.ts
// §17.2 — Data Retention Enforcement + §17.3 — Compliance Report queries
// ============================================================

import { prisma } from '../../common/prisma/prisma.service';
import { logger } from '../../common/utils/logger';
import { RETENTION_POLICIES, retentionCutoff } from './retention-policy';

// ── §17.2 Retention enforcement ──────────────────────────────────

interface RetentionStats {
  notifications:      number; // deleted
  verificationLogs:   number; // deleted
  sessions:           number; // already handled by session cleanup cron — counted only
}

export const complianceService = {

  /**
   * Enforce data retention policies not already covered by other crons.
   *
   * Already handled elsewhere:
   *   - Sessions (90 days)     → main.ts session cleanup cron
   *   - Documents (7 years)    → DMS retention.service.ts
   *
   * This function covers the remaining policies:
   *   - Notifications (365 days) → hard delete
   *   - PublicVerificationLog (3 years) → hard delete
   */
  async enforceRetention(tenantId?: string): Promise<RetentionStats> {
    const stats: RetentionStats = { notifications: 0, verificationLogs: 0, sessions: 0 };

    // ── 1. Notifications — 365 days ───────────────────────────────
    const notifCutoff = retentionCutoff('NOTIFICATIONS');
    try {
      const notifWhere: any = { createdAt: { lt: notifCutoff } };
      if (tenantId) notifWhere.tenantId = tenantId;
      const { count: notifCount } = await prisma.notification.deleteMany({ where: notifWhere });
      stats.notifications = notifCount;
      if (notifCount > 0) {
        logger.info(`[Compliance] Purged ${notifCount} notification(s) older than ${RETENTION_POLICIES.NOTIFICATIONS.days} days`);
      }
    } catch (err: any) {
      logger.error('[Compliance] Notification retention failed', { error: err?.message });
    }

    // ── 2. PublicVerificationLog — 3 years ────────────────────────
    const verifCutoff = retentionCutoff('VERIFICATION_LOGS');
    try {
      const { count: verifCount } = await prisma.publicVerificationLog.deleteMany({
        where: { verifiedAt: { lt: verifCutoff } },
      });
      stats.verificationLogs = verifCount;
      if (verifCount > 0) {
        logger.info(`[Compliance] Purged ${verifCount} verification log(s) older than ${RETENTION_POLICIES.VERIFICATION_LOGS.years} years`);
      }
    } catch (err: any) {
      logger.error('[Compliance] VerificationLog retention failed', { error: err?.message });
    }

    return stats;
  },

  // ── §17.3 Audit Summary Report ────────────────────────────────

  /**
   * Compute the audit-summary report for a given period.
   * Spec §17.3: GET /compliance/audit-summary
   */
  async auditSummary(tenantId: string, from: Date, to: Date) {
    const baseWhere = {
      tenantId,
      createdAt: { gte: from, lte: to },
    };

    // Run all counts in parallel for efficiency
    const [
      totalActions,
      uniqueUsersRaw,
      failedLogins,
      suspiciousActivity,
      dataExports,
      configChanges,
      privilegeEscalations,
      topActionsRaw,
    ] = await Promise.all([
      // Total audit log entries
      prisma.auditLog.count({ where: baseWhere }),

      // Unique actors
      prisma.auditLog.findMany({
        where: { ...baseWhere, userId: { not: null } },
        select: { userId: true },
        distinct: ['userId'],
      }),

      // Failed logins
      prisma.auditLog.count({ where: { ...baseWhere, action: 'AUTH_LOGIN_FAILED' } }),

      // Suspicious activity: account lockouts + fraud alerts
      prisma.auditLog.count({
        where: {
          ...baseWhere,
          action: { in: ['AUTH_LOCKOUT', 'FRAUD_ALERT_CREATED', 'FRAUD_ALERT_ESCALATED'] },
        },
      }),

      // Data exports: audit CSV exports, cert downloads, document downloads, report exports
      prisma.auditLog.count({
        where: {
          ...baseWhere,
          action: { in: ['AUDIT_LOG_EXPORT', 'CERTIFICATE_DOWNLOAD', 'DOCUMENT_DOWNLOAD', 'REPORT_EXPORT', 'DATA_EXPORT'] },
        },
      }),

      // Config changes: role/permission management + tenant config changes
      prisma.auditLog.count({
        where: {
          ...baseWhere,
          action: { in: ['CONFIG_CHANGED', 'ROLE_ASSIGNED', 'ROLE_REVOKED', 'ROLE_CREATED', 'PERMISSION_CHANGED'] },
        },
      }),

      // Privilege escalations (explicit grant of elevated permissions)
      prisma.auditLog.count({
        where: { ...baseWhere, action: 'PRIVILEGE_ESCALATION' },
      }),

      // Top actions by frequency (raw groupBy)
      prisma.auditLog.groupBy({
        by: ['action'],
        where: baseWhere,
        _count: { action: true },
        orderBy: { _count: { action: 'desc' } },
        take: 10,
      }),
    ]);

    const topActions = topActionsRaw.map((row: any) => ({
      action: row.action,
      count:  row._count.action,
    }));

    return {
      period: { from: from.toISOString(), to: to.toISOString() },
      summary: {
        totalActions,
        uniqueUsers:           uniqueUsersRaw.length,
        failedLogins,
        suspiciousActivity,
        dataExports,
        configChanges,
        privilegeEscalations,
      },
      topActions,
    };
  },
};
