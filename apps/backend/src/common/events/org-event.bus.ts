import { EventEmitter } from 'events';
import { logger } from '../utils/logger';

// ============================================================
// Simple in-process event bus
// Provides typed emit/on for org lifecycle events.
// Replace with a message broker (RabbitMQ/SQS) in Phase 6.
// ============================================================

export type OrgEvent =
  | { type: 'organization.created';      payload: { orgId: string; tenantId: string; legalName: string; countryCode: string } }
  | { type: 'organization.updated';      payload: { orgId: string; tenantId: string; changes: Record<string, any> } }
  | { type: 'organization.deleted';      payload: { orgId: string; tenantId: string } }
  | { type: 'organization.suspended';    payload: { orgId: string; tenantId: string; reason: string; actorId: string } }
  | { type: 'organization.blacklisted';  payload: { orgId: string; tenantId: string; reason: string; actorId: string } }
  | { type: 'organization.activated';    payload: { orgId: string; tenantId: string; actorId: string } }
  | { type: 'kyc.submitted';             payload: { orgId: string; tenantId: string; docCount: number } }
  | { type: 'kyc.approved';              payload: { orgId: string; tenantId: string; actorId: string } }
  | { type: 'kyc.rejected';             payload: { orgId: string; tenantId: string; actorId: string; reason: string } }
  | { type: 'risk.score.updated';        payload: { orgId: string; riskScore: number; riskLevel: string } }
  | { type: 'watchlist.match';           payload: { orgId: string; entryType: string; reason: string } }
  // Module C — Membership events
  | { type: 'membership.applied';           payload: { membershipId: string; orgId: string; tenantId: string; tierId: string; memberNo: string } }
  | { type: 'membership.approved';          payload: { membershipId: string; orgId: string; tenantId: string; memberNo: string } }
  | { type: 'membership.rejected';          payload: { membershipId: string; orgId: string; tenantId: string; memberNo: string; reason: string } }
  | { type: 'membership.expired';           payload: { membershipId: string; orgId: string; tenantId: string; memberNo: string } }
  | { type: 'membership.expiry_reminder';   payload: { membershipId: string; orgId: string; tenantId: string; memberNo: string; daysRemaining: number } }
  | { type: 'membership.renewed';           payload: { membershipId: string; orgId: string; tenantId: string; memberNo: string; newEndDate: Date } }
  | { type: 'membership.upgraded';          payload: { membershipId: string; orgId: string; tenantId: string; newTierId: string } }
  // Module 3 — COO Application events
  | { type: 'coo.submitted';                payload: { applicationId: string; applicationNo: string; orgId: string; userId: string; tenantId: string; cooType: string } }
  | { type: 'coo.approved';                 payload: { applicationId: string; applicationNo: string; orgId: string; userId: string; tenantId: string } }
  | { type: 'coo.rejected';                 payload: { applicationId: string; applicationNo: string; orgId: string; userId: string; tenantId: string; reason: string } }
  | { type: 'coo.issued';                   payload: { applicationId: string; applicationNo: string; certificateNo: string; orgId: string; userId: string; tenantId: string; cooType: string; applicantName: string; downloadUrl: string } }
  | { type: 'coo.rework_required';          payload: { applicationId: string; applicationNo: string; orgId: string; userId: string; tenantId: string; remarks: string } }
  // Module 10 — Payment events
  | { type: 'payment.received';             payload: { invoiceId: string; invoiceNo: string; orgId: string; userId?: string; tenantId: string; amount: number; currency: string } }
  | { type: 'payment.failed';               payload: { invoiceId: string; invoiceNo: string; orgId: string; userId?: string; tenantId: string; reason: string } }
  // Module 4 — Workflow / Task events
  | { type: 'task.assigned';                payload: { taskId: string; assigneeId: string; tenantId: string; taskTitle: string; applicationNo: string; dueAt: string } }
  | { type: 'sla.breached';                 payload: { applicationId: string; applicationNo: string; tenantId: string; stepName: string; hoursOverdue: number } }
  // Module 7 — Certificate events
  | { type: 'certificate.revoked';          payload: { certificateId: string; certificateNo: string; orgId: string; tenantId: string; reason: string } };

class OrgEventBus extends EventEmitter {

  emit(event: string, ...args: any[]): boolean {
    logger.debug('OrgEvent emitted', { event, payload: args[0] });
    return super.emit(event, ...args);
  }

  publish<T extends OrgEvent>(event: T): void {
    this.emit(event.type, event.payload);
  }

  subscribe<T extends OrgEvent['type']>(
    eventType: T,
    handler: (payload: Extract<OrgEvent, { type: T }>['payload']) => void | Promise<void>,
  ): void {
    this.on(eventType, (payload) => {
      Promise.resolve(handler(payload)).catch((err) =>
        logger.error('OrgEvent handler error', { eventType, error: err?.message }),
      );
    });
  }
}

export const orgEventBus = new OrgEventBus();
orgEventBus.setMaxListeners(50);

// ---- Default log subscriber (dev visibility) ----
orgEventBus.on('organization.created', (p) => logger.info('📢 organization.created', p));
orgEventBus.on('kyc.approved',         (p) => logger.info('📢 kyc.approved', p));
orgEventBus.on('kyc.rejected',         (p) => logger.info('📢 kyc.rejected', p));
orgEventBus.on('risk.score.updated',   (p) => logger.info('📢 risk.score.updated', p));
orgEventBus.on('watchlist.match',      (p) => logger.warn('📢 watchlist.match', p));
