import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import { orgEventBus } from '../../../common/events/org-event.bus';
import { RenewMembershipDto } from '../dto/membership.dto';
import { paymentService } from './payment.service';
import { certificateService } from './certificate.service';

// ============================================================
// Renewal Service — membership renewal workflow
// ============================================================

class RenewalService {
  async renew(membershipId: string, dto: RenewMembershipDto, actorId: string, tenantId: string) {
    const m = await prisma.membership.findFirst({
      where: { id: membershipId, tenantId },
      include: { tier: true },
    });
    if (!m) throw Object.assign(new Error('Membership not found'), { statusCode: 404, code: 'MEMBERSHIP_NOT_FOUND' });
    if (!['ACTIVE', 'EXPIRED'].includes(m.status)) {
      throw Object.assign(new Error(`Cannot renew membership in status: ${m.status}`), { statusCode: 422, code: 'INVALID_STATUS' });
    }

    // Determine new tier (default to current)
    const newTierId = dto.tierId ?? m.tierId;
    const newTier = await prisma.membershipTier.findFirst({ where: { id: newTierId, tenantId, isActive: true } });
    if (!newTier) throw Object.assign(new Error('Target tier not found or inactive'), { statusCode: 404, code: 'TIER_NOT_FOUND' });

    // Calculate new dates (extend from current endDate or today, whichever is later)
    const baseDate = m.endDate && m.endDate > new Date() ? m.endDate : new Date();
    const newEndDate = new Date(baseDate);
    newEndDate.setMonth(newEndDate.getMonth() + newTier.validityMonths);

    // Create renewal record
    const renewal = await prisma.membershipRenewal.create({
      data: {
        membershipId,
        oldTierId:   m.tierId,
        newTierId,
        oldEndDate:  m.endDate ?? new Date(),
        newEndDate,
        feeAmount:   newTier.annualFee,
        currency:    newTier.currency,
        initiatedBy: actorId,
        status:      'PENDING',
      },
    });

    // Create payment invoice for renewal
    const payment = await paymentService.createInvoice(membershipId, newTier, 'RENEWAL', tenantId);

    // Update membership: new tier + autoRenew preference
    await prisma.membership.update({
      where: { id: membershipId },
      data: {
        tierId:    newTierId,
        autoRenew: dto.autoRenew ?? m.autoRenew,
        status:    'ACTIVE',
        endDate:   newEndDate,
      },
    });

    // Mark renewal as completed (since we extend immediately; payment is pending)
    await prisma.membershipRenewal.update({
      where: { id: renewal.id },
      data: { status: 'PROCESSING', paymentId: payment.id },
    });

    // Issue new certificate
    const cert = await certificateService.issue(membershipId, baseDate, newEndDate, tenantId);

    orgEventBus.publish({ type: 'membership.renewed', payload: { membershipId, orgId: m.orgId, tenantId, memberNo: m.memberNo, newEndDate } } as any);
    auditLog({ tenantId, userId: actorId, action: 'MEMBERSHIP_RENEW', resource: 'Membership', resourceId: membershipId, metadata: { oldTierId: m.tierId, newTierId, newEndDate } });
    logger.info('Membership renewed', { membershipId, memberNo: m.memberNo, newEndDate });

    return { renewal, payment, certificate: cert };
  }

  async list(membershipId: string, tenantId: string) {
    const m = await prisma.membership.findFirst({ where: { id: membershipId, tenantId } });
    if (!m) throw Object.assign(new Error('Membership not found'), { statusCode: 404, code: 'MEMBERSHIP_NOT_FOUND' });
    return prisma.membershipRenewal.findMany({
      where: { membershipId },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const renewalService = new RenewalService();
