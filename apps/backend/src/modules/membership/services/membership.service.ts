import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import { orgEventBus } from '../../../common/events/org-event.bus';
import {
  ApplyMembershipDto, ApproveMembershipDto, RejectMembershipDto,
  SuspendMembershipDto, TerminateMembershipDto, MembershipFilterDto,
  UpgradeMembershipDto,
} from '../dto/membership.dto';
import { paymentService } from './payment.service';
import { certificateService } from './certificate.service';
import { MemberStatus, Prisma } from '@prisma/client';

// ============================================================
// Membership Service — Core lifecycle management
// ============================================================

/** Generate sequential member number: MBR-YYYY-NNNNNN */
async function generateMemberNo(tenantId: string): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `MBR-${year}-`;
  const count = await prisma.membership.count({
    where: { tenantId, memberNo: { startsWith: prefix } },
  });
  return `${prefix}${String(count + 1).padStart(6, '0')}`;
}

class MembershipService {
  // ─── Apply ────────────────────────────────────────────────────────────────
  async apply(dto: ApplyMembershipDto, actorId: string, tenantId: string) {
    // Verify org exists
    const org = await prisma.organization.findFirst({ where: { id: dto.orgId, tenantId } });
    if (!org) throw Object.assign(new Error('Organization not found'), { statusCode: 404, code: 'ORG_NOT_FOUND' });

    // Verify tier exists + active
    const tier = await prisma.membershipTier.findFirst({ where: { id: dto.tierId, tenantId, isActive: true } });
    if (!tier) throw Object.assign(new Error('Membership tier not found or inactive'), { statusCode: 404, code: 'TIER_NOT_FOUND' });

    // Guard: no duplicate active/pending membership
    const existing = await prisma.membership.findFirst({
      where: { orgId: dto.orgId, tenantId, status: { in: ['PENDING', 'ACTIVE'] } },
    });
    if (existing) throw Object.assign(new Error('Organization already has an active or pending membership'), { statusCode: 409, code: 'MEMBERSHIP_EXISTS' });

    // Validate contactPersonId belongs to org (if provided)
    if (dto.contactPersonId) {
      const contact = await prisma.contactPerson.findFirst({
        where: { id: dto.contactPersonId, orgId: dto.orgId },
      });
      if (!contact) throw Object.assign(new Error('contactPersonId not found or does not belong to this organization'), { statusCode: 422, code: 'INVALID_CONTACT_PERSON' });
    }
    const memberNo = await generateMemberNo(tenantId);

    const membership = await prisma.membership.create({
      data: {
        tenantId,
        orgId:           dto.orgId,
        tierId:          dto.tierId,
        memberNo,
        status:          'PENDING',
        autoRenew:       dto.autoRenew,
        remarks:         dto.remarks,
        contactPersonId: dto.contactPersonId ?? null,
        renewalReminder: 30,
      },
      include: { tier: true },   // Include tier so apply response can build spec shape
    });

    // Create initial payment/invoice
    const payment = await paymentService.createInvoice(membership.id, tier, 'NEW_MEMBERSHIP', tenantId);

    // Auto-approve if tier allows it AND org KYC is approved
    if (tier.autoApproval) {
      const kycApproved = await prisma.kycRecord.findFirst({
        where: { orgId: dto.orgId, status: 'APPROVED' },
      });
      if (kycApproved) {
        return this.approve(membership.id, { remarks: 'Auto-approved (tier autoApproval + KYC approved)' }, 'SYSTEM', tenantId);
      }
    }

    // Emit event
    orgEventBus.publish({ type: 'membership.applied', payload: { membershipId: membership.id, orgId: dto.orgId, tenantId, tierId: dto.tierId, memberNo } } as any);

    auditLog({ tenantId, userId: actorId, action: 'MEMBERSHIP_APPLY', resource: 'Membership', resourceId: membership.id, metadata: { memberNo, tierId: dto.tierId, orgId: dto.orgId } });
    logger.info('Membership applied', { membershipId: membership.id, memberNo, orgId: dto.orgId });

    return { membership, payment };
  }

  // ─── Approve ──────────────────────────────────────────────────────────────
  async approve(id: string, dto: ApproveMembershipDto, actorId: string, tenantId: string) {
    const m = await this.ensureExists(id, tenantId);
    if (m.status !== 'PENDING') throw Object.assign(new Error(`Cannot approve membership in status: ${m.status}`), { statusCode: 422, code: 'INVALID_STATUS' });

    const tier = await prisma.membershipTier.findUnique({ where: { id: m.tierId } });
    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + (tier?.validityMonths ?? 12));

    const updated = await prisma.membership.update({
      where: { id },
      data: {
        status:     'ACTIVE',
        approvedAt: new Date(),
        approvedBy: actorId,
        startDate,
        endDate,
      },
      include: { tier: true, certificates: true },
    });

    // Issue certificate
    const cert = await certificateService.issue(id, startDate, endDate, tenantId);

    // Confirm invoice as PAID if auto-approved
    if (dto.remarks?.includes('Auto-approved')) {
      await prisma.memberPayment.updateMany({ where: { membershipId: id, status: 'PENDING' }, data: { status: 'PAID', paidAt: new Date() } });
    }

    orgEventBus.publish({ type: 'membership.approved', payload: { membershipId: id, orgId: m.orgId, tenantId, memberNo: m.memberNo } } as any);
    auditLog({ tenantId, userId: actorId, action: 'MEMBERSHIP_APPROVE', resource: 'Membership', resourceId: id, metadata: { memberNo: m.memberNo, startDate, endDate } });
    logger.info('Membership approved', { membershipId: id, memberNo: m.memberNo, actorId });

    return { membership: updated, certificate: cert };
  }

  // ─── Reject ───────────────────────────────────────────────────────────────
  async reject(id: string, dto: RejectMembershipDto, actorId: string, tenantId: string) {
    const m = await this.ensureExists(id, tenantId);
    if (!['PENDING'].includes(m.status)) throw Object.assign(new Error(`Cannot reject membership in status: ${m.status}`), { statusCode: 422, code: 'INVALID_STATUS' });

    const updated = await prisma.membership.update({
      where: { id },
      data: { status: 'TERMINATED', terminatedAt: new Date(), terminateReason: dto.reason },
    });

    auditLog({ tenantId, userId: actorId, action: 'MEMBERSHIP_REJECT', resource: 'Membership', resourceId: id, metadata: { reason: dto.reason } });
    logger.info('Membership rejected', { membershipId: id, actorId });
    return updated;
  }

  // ─── Suspend ──────────────────────────────────────────────────────────────
  async suspend(id: string, dto: SuspendMembershipDto, actorId: string, tenantId: string) {
    const m = await this.ensureExists(id, tenantId);
    if (m.status !== 'ACTIVE') throw Object.assign(new Error('Only ACTIVE memberships can be suspended'), { statusCode: 422, code: 'INVALID_STATUS' });

    const updated = await prisma.membership.update({
      where: { id },
      data: { status: 'SUSPENDED', suspendedAt: new Date(), suspendReason: dto.reason },
    });
    auditLog({ tenantId, userId: actorId, action: 'MEMBERSHIP_SUSPEND', resource: 'Membership', resourceId: id, metadata: { reason: dto.reason } });
    logger.info('Membership suspended', { membershipId: id, actorId });
    return updated;
  }

  // ─── Activate (unsuspend) ─────────────────────────────────────────────────
  async activate(id: string, actorId: string, tenantId: string) {
    const m = await this.ensureExists(id, tenantId);
    if (m.status !== 'SUSPENDED') throw Object.assign(new Error('Only SUSPENDED memberships can be activated'), { statusCode: 422, code: 'INVALID_STATUS' });

    const updated = await prisma.membership.update({
      where: { id },
      data: { status: 'ACTIVE', suspendedAt: null, suspendReason: null },
    });
    auditLog({ tenantId, userId: actorId, action: 'MEMBERSHIP_ACTIVATE', resource: 'Membership', resourceId: id });
    return updated;
  }

  // ─── Terminate ────────────────────────────────────────────────────────────
  async terminate(id: string, dto: TerminateMembershipDto, actorId: string, tenantId: string) {
    const m = await this.ensureExists(id, tenantId);
    if (m.status === 'TERMINATED') throw Object.assign(new Error('Membership already terminated'), { statusCode: 422, code: 'INVALID_STATUS' });

    const updated = await prisma.membership.update({
      where: { id },
      data: { status: 'TERMINATED', terminatedAt: new Date(), terminateReason: dto.reason },
    });
    auditLog({ tenantId, userId: actorId, action: 'MEMBERSHIP_TERMINATE', resource: 'Membership', resourceId: id, metadata: { reason: dto.reason } });
    logger.info('Membership terminated', { membershipId: id, actorId });
    return updated;
  }

  // ─── Get by ID ────────────────────────────────────────────────────────────
  async getById(id: string, tenantId: string) {
    const m = await prisma.membership.findFirst({
      where: { id, tenantId },
      include: {
        tier: true,
        organization: { select: { id: true, legalName: true, uen: true, countryCode: true, status: true } },
        certificates: { where: { isRevoked: false }, orderBy: { issuedAt: 'desc' }, take: 1 },
        payments: { orderBy: { createdAt: 'desc' } },
        renewals: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!m) throw Object.assign(new Error('Membership not found'), { statusCode: 404, code: 'MEMBERSHIP_NOT_FOUND' });
    return m;
  }

  // ─── Status (with COO usage) ──────────────────────────────────────────────
  async getStatus(id: string, tenantId: string) {
    const m = await this.getById(id, tenantId);
    const now = new Date();
    const daysRemaining = m.endDate ? Math.max(0, Math.ceil((m.endDate.getTime() - now.getTime()) / 86400000)) : null;
    const isRenewalDue = daysRemaining !== null && daysRemaining <= m.renewalReminder;

    // COO usage this month (scoped to current calendar month)
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth   = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const cooIssuedThisMonth = await prisma.cooApplication.count({
      where: { orgId: m.orgId, createdAt: { gte: startOfMonth, lt: endOfMonth } },
    }).catch(() => 0); // Module 3 not yet built — graceful zero

    const activeCert = m.certificates[0] ?? null;

    return {
      memberNo: m.memberNo,
      status: m.status,
      tier: m.tier.name,
      tierLevel: m.tier.level,
      startDate: m.startDate,
      endDate: m.endDate,
      daysRemaining,
      isRenewalDue,
      cooIssuedThisMonth,
      cooLimitPerMonth: m.tier.maxCooPerMonth,
      autoRenew: m.autoRenew,
      certificate: activeCert ? {
        certificateNo: activeCert.certificateNo,
        qrCode: activeCert.qrCode,
        validFrom: activeCert.validFrom,
        validTo: activeCert.validTo,
        downloadUrl: `/api/v1/memberships/${id}/certificate/download`,
      } : null,
    };
  }

  // ─── List (paginated) ─────────────────────────────────────────────────────
  async list(filters: MembershipFilterDto, tenantId: string) {
    const { page, limit, status, tierId, orgId, search } = filters;
    const skip = (page - 1) * limit;

    const where: Prisma.MembershipWhereInput = {
      tenantId,
      ...(status && { status }),
      ...(tierId && { tierId }),
      ...(orgId  && { orgId }),
      ...(search && {
        OR: [
          { memberNo: { contains: search, mode: 'insensitive' } },
          { organization: { legalName: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };

    const [total, items] = await Promise.all([
      prisma.membership.count({ where }),
      prisma.membership.findMany({
        where, skip, take: limit,
        include: {
          tier: { select: { id: true, name: true, level: true, code: true } },
          organization: { select: { id: true, legalName: true, uen: true, countryCode: true } },
        },
        orderBy: { appliedAt: 'desc' },
      }),
    ]);

    return { data: items, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // ─── Validate for COO (used by Module 3) ─────────────────────────────────
  async validateMembershipForCoo(orgId: string, tenantId: string): Promise<{ valid: boolean; membershipId?: string; tierId?: string }> {
    const m = await prisma.membership.findFirst({
      where: { orgId, tenantId, status: 'ACTIVE', endDate: { gte: new Date() } },
      include: { tier: true },
    });

    if (!m) throw Object.assign(new Error('Active membership required to apply for COO'), { statusCode: 403, code: 'MEMBERSHIP_REQUIRED' });

    if (m.tier.maxCooPerMonth !== null) {
      const now2 = new Date();
      const startOfMonth = new Date(now2.getFullYear(), now2.getMonth(), 1);
      const endOfMonth   = new Date(now2.getFullYear(), now2.getMonth() + 1, 1);
      const used = await prisma.cooApplication.count({
        where: { orgId, createdAt: { gte: startOfMonth, lt: endOfMonth } },
      }).catch(() => 0);
      if (used >= m.tier.maxCooPerMonth) {
        throw Object.assign(new Error(`Monthly COO limit of ${m.tier.maxCooPerMonth} reached`), { statusCode: 429, code: 'COO_LIMIT_EXCEEDED' });
      }
    }

    return { valid: true, membershipId: m.id, tierId: m.tierId };
  }

  // ─── COO usage stats ──────────────────────────────────────────────────────
  async getCooUsage(id: string, tenantId: string) {
    const m = await this.getById(id, tenantId);
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth   = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const used = await prisma.cooApplication.count({
      where: { orgId: m.orgId, createdAt: { gte: startOfMonth, lt: endOfMonth } },
    }).catch(() => 0);

    return {
      memberNo: m.memberNo,
      cooIssuedThisMonth: used,
      cooLimitPerMonth: m.tier.maxCooPerMonth,
      isUnlimited: m.tier.maxCooPerMonth === null,
      remaining: m.tier.maxCooPerMonth === null ? null : Math.max(0, m.tier.maxCooPerMonth - used),
    };
  }

  // ─── Upgrade Tier ─────────────────────────────────────────────── [Gap 5]
  async upgrade(id: string, dto: UpgradeMembershipDto, actorId: string, tenantId: string) {
    const m = await this.ensureExists(id, tenantId);
    if (m.status !== 'ACTIVE') {
      throw Object.assign(new Error('Only ACTIVE memberships can be upgraded'), { statusCode: 422, code: 'INVALID_STATUS' });
    }

    const [currentTier, newTier] = await Promise.all([
      prisma.membershipTier.findUnique({ where: { id: m.tierId } }),
      prisma.membershipTier.findFirst({ where: { id: dto.newTierId, tenantId, isActive: true } }),
    ]);
    if (!newTier) throw Object.assign(new Error('New tier not found or inactive'), { statusCode: 404, code: 'TIER_NOT_FOUND' });
    if (newTier.level <= (currentTier?.level ?? 0)) {
      throw Object.assign(new Error('Upgrade must be to a higher tier level'), { statusCode: 422, code: 'INVALID_UPGRADE' });
    }

    // Pro-rate fee: (days remaining / validity days) × fee difference
    const now = new Date();
    const endDate = m.endDate ? new Date(m.endDate) : now;
    const totalDays   = (currentTier?.validityMonths ?? 12) * 30;
    const daysLeft    = Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / 86400000));
    const feeOld      = Number(currentTier?.annualFee ?? 0);
    const feeNew      = Number(newTier.annualFee);
    const proRateFee  = Math.max(0, Math.round(((feeNew - feeOld) * (daysLeft / totalDays)) * 100) / 100);

    // Update tier
    const updated = await prisma.membership.update({
      where: { id },
      data: { tierId: dto.newTierId, updatedAt: new Date() },
      include: { tier: true },
    });

    // Create upgrade invoice (pro-rated)
    const upgradeTierLike = { annualFee: proRateFee as any, currency: newTier.currency };
    const payment = await paymentService.createInvoice(id, upgradeTierLike, 'UPGRADE', tenantId);

    // Revoke old certificate + issue new one with new tier's validity
    await certificateService.revokeAll(id, 'Tier upgraded', actorId);
    const newEndDate = new Date(now);
    newEndDate.setMonth(newEndDate.getMonth() + newTier.validityMonths);
    await prisma.membership.update({ where: { id }, data: { endDate: newEndDate } });
    const cert = await certificateService.issue(id, now, newEndDate, tenantId);

    orgEventBus.publish({ type: 'membership.upgraded', payload: { membershipId: id, orgId: m.orgId, tenantId, newTierId: dto.newTierId } } as any);
    auditLog({ tenantId, userId: actorId, action: 'MEMBERSHIP_UPGRADE', resource: 'Membership', resourceId: id, metadata: { oldTierId: m.tierId, newTierId: dto.newTierId, proRateFee } });
    logger.info('Membership upgraded', { membershipId: id, oldTier: currentTier?.name, newTier: newTier.name, proRateFee });

    return {
      id: updated.id, memberNo: m.memberNo, status: updated.status,
      tier:    { id: newTier.id, name: newTier.name, level: newTier.level },
      proRateFee, currency: newTier.currency,
      invoice: { invoiceNo: payment.invoiceNo, amount: Number(payment.amount), tax: Number(payment.tax), totalAmount: Number(payment.totalAmount), paymentUrl: payment.paymentUrl },
      certificate: { certificateNo: cert.certificateNo, validFrom: cert.validFrom, validTo: cert.validTo, qrCode: cert.qrCode },
    };
  }

  // ─── Helper ───────────────────────────────────────────────────────────────
  async ensureExists(id: string, tenantId: string) {
    const m = await prisma.membership.findFirst({ where: { id, tenantId } });
    if (!m) throw Object.assign(new Error('Membership not found'), { statusCode: 404, code: 'MEMBERSHIP_NOT_FOUND' });
    return m;
  }
}

export const membershipService = new MembershipService();
