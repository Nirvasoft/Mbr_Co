import Handlebars from 'handlebars';
import { prisma } from '../../common/prisma/prisma.service';
import { logger } from '../../common/utils/logger';
import { NotificationEvent, NotifChannel, NotifStatus } from '@prisma/client';

// ============================================================
// Types
// ============================================================

export interface NotifDispatchInput {
  tenantId: string;
  userId?: string;
  orgId?: string;
  event: NotificationEvent;
  channels?: NotifChannel[];
  recipient?: string;       // override; falls back to user lookup
  data: Record<string, any>;
  lang?: string;            // 'en' | 'zh' — defaults to 'en'
}

export interface NotifListFilter {
  userId: string;
  channel?: NotifChannel;
  status?: NotifStatus;
  page?: number;
  limit?: number;
}

// ============================================================
// Channel Senders — stubbed adapters, swap for real SDKs
// ============================================================

const channelSenders: Record<NotifChannel, (notif: any) => Promise<string | null>> = {
  EMAIL: async (notif) => {
    // TODO: Replace with AWS SES / Nodemailer
    // await ses.sendEmail({ from: 'noreply@coo.sg', to: notif.recipient, subject: notif.subject, html: notif.body });
    logger.info('[Notif:EMAIL] STUB → would send email', { to: notif.recipient, subject: notif.subject });
    return `stub-ses-${Date.now()}`;
  },
  SMS: async (notif) => {
    // TODO: Replace with Twilio SDK
    // await twilio.messages.create({ to: notif.recipient, from: process.env.TWILIO_FROM, body: notif.body });
    logger.info('[Notif:SMS] STUB → would send SMS', { to: notif.recipient });
    return `stub-twilio-${Date.now()}`;
  },
  PUSH: async (notif) => {
    // TODO: Replace with Firebase Admin SDK
    // await fcm.send({ token: notif.recipient, notification: { title: notif.subject, body: notif.body } });
    logger.info('[Notif:PUSH] STUB → would send push', { token: notif.recipient?.slice(0, 12) });
    return `stub-fcm-${Date.now()}`;
  },
  IN_APP: async (_notif) => {
    // IN_APP is stored in DB only — no external dispatch needed
    return null;
  },
  WHATSAPP: async (notif) => {
    // TODO: Replace with WhatsApp Business API / Twilio WhatsApp
    logger.info('[Notif:WHATSAPP] STUB → would send WhatsApp', { to: notif.recipient });
    return `stub-wa-${Date.now()}`;
  },
};

// ============================================================
// Template Service
// ============================================================

export const templateService = {
  async list(tenantId: string) {
    return prisma.notificationTemplate.findMany({
      where: { tenantId },
      orderBy: [{ event: 'asc' }, { channel: 'asc' }],
    });
  },

  async getByEvent(tenantId: string, event: NotificationEvent, channel: NotifChannel) {
    return prisma.notificationTemplate.findFirst({
      where: { tenantId, event, channel, isActive: true },
    });
  },

  async create(tenantId: string, data: any) {
    return prisma.notificationTemplate.create({ data: { ...data, tenantId } });
  },

  async update(id: string, tenantId: string, data: any) {
    const existing = await prisma.notificationTemplate.findFirst({ where: { id, tenantId } });
    if (!existing) throw Object.assign(new Error('Template not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return prisma.notificationTemplate.update({ where: { id }, data });
  },

  /** Render a Handlebars template body in the requested language, with fallback to 'en'. */
  render(template: string | null | undefined, data: Record<string, any>): string {
    if (!template) return '';
    try {
      const compiled = Handlebars.compile(template, { noEscape: false });
      return compiled(data);
    } catch (err: any) {
      logger.warn('[Notif] Handlebars render error', { err: err.message });
      return template; // return raw on compile error
    }
  },

  resolveBody(
    bodyJson: any,
    lang: string,
    data: Record<string, any>,
  ): string {
    if (!bodyJson) return '';
    const raw = bodyJson[lang] ?? bodyJson['en'] ?? Object.values(bodyJson)[0] ?? '';
    return templateService.render(raw, data);
  },

  resolveSubject(subjectJson: any, lang: string, data: Record<string, any>): string {
    if (!subjectJson) return '';
    const raw = subjectJson[lang] ?? subjectJson['en'] ?? '';
    return templateService.render(raw, data);
  },
};

// ============================================================
// Notification Dispatch Service
// ============================================================

const MAX_ATTEMPTS = 3;

export const notificationService = {
  /**
   * Dispatch a notification for a given event across one or more channels.
   * - Looks up the NotificationTemplate for each channel.
   * - Falls back to a plain-text body if no template exists.
   * - Saves a Notification record and calls the channel sender.
   */
  async dispatch(input: NotifDispatchInput): Promise<void> {
    const {
      tenantId, userId, orgId, event,
      channels = [NotifChannel.IN_APP],
      recipient,
      data,
      lang = 'en',
    } = input;

    // Resolve recipient: use provided, or fall back to user email for EMAIL
    const resolveRecipient = async (channel: NotifChannel): Promise<string | null> => {
      if (recipient) return recipient;
      if (channel === NotifChannel.IN_APP && userId) return userId;
      if (channel === NotifChannel.EMAIL && userId) {
        const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
        return user?.email ?? null;
      }
      return null;
    };

    for (const channel of channels) {
      try {
        const to = await resolveRecipient(channel);
        if (!to) {
          logger.warn('[Notif] No recipient resolved, skipping', { event, channel, userId });
          continue;
        }

        const tmpl = await templateService.getByEvent(tenantId, event, channel);

        const subject = tmpl
          ? templateService.resolveSubject(tmpl.subject, lang, data)
          : `[${event.replace(/_/g, ' ')}]`;

        const body = tmpl
          ? templateService.resolveBody(
              channel === NotifChannel.SMS ? tmpl.bodySms :
              channel === NotifChannel.PUSH ? tmpl.bodyPush :
              tmpl.bodyHtml,
              lang,
              data,
            )
          : JSON.stringify(data); // raw fallback

        const notif = await prisma.notification.create({
          data: {
            tenantId, userId, orgId,
            channel, event,
            recipient: to,
            subject: subject || null,
            body,
            status: NotifStatus.PENDING,
            metadata: data as any,
          },
        });

        await notificationService.deliverWithRetry(notif.id, channel);
      } catch (err: any) {
        logger.error('[Notif] Dispatch error', { event, channel, err: err.message });
      }
    }
  },

  async deliverWithRetry(notifId: string, channel: NotifChannel): Promise<void> {
    const notif = await prisma.notification.findUnique({ where: { id: notifId } });
    if (!notif) return;

    let attempts = notif.attempts;
    let lastError = '';

    while (attempts < MAX_ATTEMPTS) {
      try {
        const externalId = await channelSenders[channel](notif);
        await prisma.notification.update({
          where: { id: notifId },
          data: {
            status: NotifStatus.SENT,
            sentAt: new Date(),
            attempts: attempts + 1,
            externalId: externalId ?? undefined,
            failureReason: null,
          },
        });
        return; // success
      } catch (err: any) {
        attempts++;
        lastError = err.message;
        logger.warn('[Notif] Send attempt failed', { notifId, channel, attempt: attempts, err: lastError });
        if (attempts < MAX_ATTEMPTS) await new Promise(r => setTimeout(r, 1000 * attempts));
      }
    }

    // All attempts exhausted
    await prisma.notification.update({
      where: { id: notifId },
      data: { status: NotifStatus.FAILED, attempts, failureReason: lastError },
    });
  },

  async list(filter: NotifListFilter) {
    const { userId, channel, status, page = 1, limit = 20 } = filter;
    const skip = (page - 1) * limit;
    const where: any = { userId };
    if (channel) where.channel = channel;
    if (status) where.status = status;

    const [items, total] = await Promise.all([
      prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      prisma.notification.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  },

  async markRead(id: string, userId: string) {
    const notif = await prisma.notification.findFirst({ where: { id, userId } });
    if (!notif) throw Object.assign(new Error('Notification not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return prisma.notification.update({
      where: { id },
      data: { status: NotifStatus.READ, readAt: new Date() },
    });
  },

  async markAllRead(userId: string, tenantId: string) {
    return prisma.notification.updateMany({
      where: { userId, tenantId, status: { in: [NotifStatus.PENDING, NotifStatus.SENT] } },
      data: { status: NotifStatus.READ, readAt: new Date() },
    });
  },

  async getUnreadCount(userId: string, tenantId: string): Promise<number> {
    return prisma.notification.count({
      where: {
        userId,
        tenantId,
        status: { in: [NotifStatus.PENDING, NotifStatus.SENT] },
      },
    });
  },
};

// ============================================================
// Event Handler — subscribes to orgEventBus and billing/COO
// events and routes them to notificationService.dispatch()
// ============================================================

export function registerNotificationHandlers() {
  // Import here to avoid circular deps at module load time
  const { orgEventBus } = require('../../common/events/org-event.bus');

  // GAP-1 fix: accept explicit busEvent name instead of auto-deriving
  // (auto-derive breaks compound names like coo.rework_required → coo.rework.required)
  const handle = (
    busEvent: string,
    event: NotificationEvent,
    channels: NotifChannel[],
    mapper: (payload: any) => Omit<NotifDispatchInput, 'event' | 'channels'>,
  ) => {
    orgEventBus.on(busEvent, (payload: any) => {
      const input = mapper(payload);
      notificationService.dispatch({ ...input, event, channels }).catch((err: any) =>
        logger.error('[Notif] Handler dispatch failed', { event, err: err.message }),
      );
    });
  };

  // ─── Membership Events ────────────────────────────────────
  handle('membership.applied', 'MEMBERSHIP_APPLIED' as NotificationEvent,
    [NotifChannel.EMAIL, NotifChannel.IN_APP], (p) => ({
      tenantId: p.tenantId, userId: undefined, orgId: p.orgId,
      data: { memberNo: p.memberNo, orgId: p.orgId },
    }));

  handle('membership.approved', 'MEMBERSHIP_APPROVED' as NotificationEvent,
    [NotifChannel.EMAIL, NotifChannel.IN_APP], (p) => ({
      tenantId: p.tenantId, orgId: p.orgId,
      data: { memberNo: p.memberNo },
    }));

  handle('membership.expired', 'MEMBERSHIP_EXPIRED' as NotificationEvent,
    [NotifChannel.EMAIL, NotifChannel.IN_APP], (p) => ({
      tenantId: p.tenantId, orgId: p.orgId,
      data: { memberNo: p.memberNo },
    }));

  // GAP-2 fix: membership.rejected — bus event already typed
  handle('membership.rejected', 'MEMBERSHIP_REJECTED' as NotificationEvent,
    [NotifChannel.IN_APP, NotifChannel.EMAIL], (p) => ({
      tenantId: p.tenantId, orgId: p.orgId,
      data: { memberNo: p.memberNo, reason: p.reason },
    }));

  // GAP-2 fix: membership.expiry_reminder — emitted by scheduleExpiryReminders()
  handle('membership.expiry_reminder', 'MEMBERSHIP_EXPIRY_REMINDER' as NotificationEvent,
    [NotifChannel.IN_APP, NotifChannel.EMAIL], (p) => ({
      tenantId: p.tenantId, orgId: p.orgId,
      data: { memberNo: p.memberNo, daysRemaining: p.daysRemaining },
    }));

  // ─── KYC Events ───────────────────────────────────────────
  handle('kyc.approved', 'KYC_APPROVED' as NotificationEvent,
    [NotifChannel.EMAIL, NotifChannel.IN_APP], (p) => ({
      tenantId: p.tenantId, orgId: p.orgId,
      data: { orgId: p.orgId },
    }));

  handle('kyc.rejected', 'KYC_REJECTED' as NotificationEvent,
    [NotifChannel.EMAIL, NotifChannel.IN_APP], (p) => ({
      tenantId: p.tenantId, orgId: p.orgId,
      data: { orgId: p.orgId, reason: p.reason },
    }));

  // ─── COO Application Events (subscribed by string) ───────
  orgEventBus.on('coo.submitted', (p: any) => {
    notificationService.dispatch({
      tenantId: p.tenantId, userId: p.userId, orgId: p.orgId,
      event: 'COO_SUBMITTED' as NotificationEvent,
      channels: [NotifChannel.IN_APP, NotifChannel.EMAIL],
      data: { applicationNo: p.applicationNo, cooType: p.cooType },
    }).catch((err: any) => logger.error('[Notif] coo.submitted dispatch failed', { err: err.message }));
  });

  orgEventBus.on('coo.approved', (p: any) => {
    notificationService.dispatch({
      tenantId: p.tenantId, userId: p.userId, orgId: p.orgId,
      event: 'COO_APPROVED' as NotificationEvent,
      channels: [NotifChannel.IN_APP, NotifChannel.EMAIL],
      data: { applicationNo: p.applicationNo },
    }).catch((err: any) => logger.error('[Notif] coo.approved dispatch failed', { err: err.message }));
  });

  orgEventBus.on('coo.rejected', (p: any) => {
    notificationService.dispatch({
      tenantId: p.tenantId, userId: p.userId, orgId: p.orgId,
      event: 'COO_REJECTED' as NotificationEvent,
      channels: [NotifChannel.IN_APP, NotifChannel.EMAIL],
      data: { applicationNo: p.applicationNo, reason: p.reason },
    }).catch((err: any) => logger.error('[Notif] coo.rejected dispatch failed', { err: err.message }));
  });

  orgEventBus.on('coo.issued', (p: any) => {
    notificationService.dispatch({
      tenantId: p.tenantId, userId: p.userId, orgId: p.orgId,
      event: 'COO_ISSUED' as NotificationEvent,
      channels: [NotifChannel.IN_APP, NotifChannel.EMAIL, NotifChannel.PUSH],
      data: {
        applicantName: p.applicantName, applicationNo: p.applicationNo,
        certificateNo: p.certificateNo, downloadUrl: p.downloadUrl, cooType: p.cooType,
      },
    }).catch((err: any) => logger.error('[Notif] coo.issued dispatch failed', { err: err.message }));
  });

  orgEventBus.on('coo.rework_required', (p: any) => {
    notificationService.dispatch({
      tenantId: p.tenantId, userId: p.userId, orgId: p.orgId,
      event: 'COO_REWORK_REQUIRED' as NotificationEvent,
      channels: [NotifChannel.IN_APP, NotifChannel.EMAIL],
      data: { applicationNo: p.applicationNo, remarks: p.remarks },
    }).catch((err: any) => logger.error('[Notif] coo.rework dispatch failed', { err: err.message }));
  });

  // GAP-2 fix: certificate.revoked — bus event already typed in org-event.bus.ts
  orgEventBus.on('certificate.revoked', (p: any) => {
    notificationService.dispatch({
      tenantId: p.tenantId, orgId: p.orgId,
      event: 'CERTIFICATE_REVOKED' as NotificationEvent,
      channels: [NotifChannel.IN_APP, NotifChannel.EMAIL],
      data: { certificateNo: p.certificateNo, reason: p.reason },
    }).catch((err: any) => logger.error('[Notif] certificate.revoked dispatch failed', { err: err.message }));
  });

  // ─── Payment Events ───────────────────────────────────────
  orgEventBus.on('payment.received', (p: any) => {
    notificationService.dispatch({
      tenantId: p.tenantId, userId: p.userId, orgId: p.orgId,
      event: 'PAYMENT_RECEIVED' as NotificationEvent,
      channels: [NotifChannel.IN_APP, NotifChannel.EMAIL],
      data: { invoiceNo: p.invoiceNo, amount: p.amount, currency: p.currency },
    }).catch((err: any) => logger.error('[Notif] payment.received dispatch failed', { err: err.message }));
  });

  orgEventBus.on('payment.failed', (p: any) => {
    notificationService.dispatch({
      tenantId: p.tenantId, userId: p.userId, orgId: p.orgId,
      event: 'PAYMENT_FAILED' as NotificationEvent,
      channels: [NotifChannel.IN_APP, NotifChannel.EMAIL],
      data: { invoiceNo: p.invoiceNo, reason: p.reason },
    }).catch((err: any) => logger.error('[Notif] payment.failed dispatch failed', { err: err.message }));
  });

  // ─── Task / SLA Events ───────────────────────────────────
  orgEventBus.on('task.assigned', (p: any) => {
    notificationService.dispatch({
      tenantId: p.tenantId, userId: p.assigneeId,
      event: 'TASK_ASSIGNED' as NotificationEvent,
      channels: [NotifChannel.IN_APP, NotifChannel.EMAIL],
      data: { taskTitle: p.taskTitle, applicationNo: p.applicationNo, dueAt: p.dueAt },
    }).catch((err: any) => logger.error('[Notif] task.assigned dispatch failed', { err: err.message }));
  });

  // GAP-3 fix: SLA_BREACHED — spec says notify SUPERVISOR + MANAGER roles.
  // Module 12 RBAC not yet built; fall back to env-var admin email so the
  // notification is never silently dropped (userId=undefined → recipient=null → skip).
  orgEventBus.on('sla.breached', (p: any) => {
    const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
    notificationService.dispatch({
      tenantId: p.tenantId,
      recipient: adminEmail,           // env fallback; replaced by role lookup in Module 12
      event: 'SLA_BREACHED' as NotificationEvent,
      channels: adminEmail
        ? [NotifChannel.IN_APP, NotifChannel.EMAIL]
        : [NotifChannel.IN_APP],       // IN_APP only when no admin email set
      data: { applicationNo: p.applicationNo, stepName: p.stepName, hoursOverdue: p.hoursOverdue },
    }).catch((err: any) => logger.error('[Notif] sla.breached dispatch failed', { err: err.message }));
  });

  logger.info('[Notif] All event handlers registered');
}

// ============================================================
// GAP-4: Membership Expiry Reminder Scheduler
// Sweeps ACTIVE memberships daily; emits membership.expiry_reminder
// at the tenant's configured renewalReminder day, plus 14d and 7d.
// ============================================================

export async function sendExpiryReminders(): Promise<{ reminded: number }> {
  const now = new Date();
  const lookahead = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

  const memberships = await prisma.membership.findMany({
    where: { status: 'ACTIVE', endDate: { gte: now, lte: lookahead } },
    select: {
      id: true, memberNo: true, orgId: true, tenantId: true,
      endDate: true, renewalReminder: true,
    },
  });

  const { orgEventBus } = require('../../common/events/org-event.bus');
  let reminded = 0;

  for (const m of memberships) {
    if (!m.endDate) continue;
    const daysRemaining = Math.ceil((m.endDate.getTime() - now.getTime()) / 86400000);
    // Fire on the tenant's custom window + standard 14d and 7d checkpoints
    if (daysRemaining !== m.renewalReminder && daysRemaining !== 14 && daysRemaining !== 7) continue;

    orgEventBus.emit('membership.expiry_reminder', {
      membershipId: m.id, memberNo: m.memberNo,
      orgId: m.orgId, tenantId: m.tenantId, daysRemaining,
    });
    reminded++;
  }

  if (reminded > 0) logger.info(`[Notif] Sent ${reminded} expiry reminder(s)`);
  return { reminded };
}

/** Schedule daily expiry-reminder sweep. Called once on controller import. */
export function scheduleExpiryReminders(): void {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  sendExpiryReminders().catch(err =>
    logger.error('[Notif] Initial expiry reminder sweep failed', { err: err.message }),
  );
  setInterval(() => {
    sendExpiryReminders().catch(err =>
      logger.error('[Notif] Daily expiry reminder sweep failed', { err: err.message }),
    );
  }, MS_PER_DAY);
  logger.info('[Notif] Daily membership expiry-reminder scheduled');
}
