import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import { CreateDelegationRuleDto } from '../dto/workflow.dto';

// ============================================================
// Delegation Rule Service — OOO / standing delegation management
// ============================================================

class DelegationRuleService {

  // ── Create a delegation rule ──────────────────────────────────
  async create(dto: CreateDelegationRuleDto, actorId: string, tenantId: string) {
    // Validate dates
    const startAt = new Date(dto.startAt);
    const endAt   = new Date(dto.endAt);
    if (endAt <= startAt) {
      throw Object.assign(new Error('endAt must be after startAt'), { statusCode: 400, code: 'INVALID_DATE_RANGE' });
    }

    // Prevent self-delegation
    if (dto.delegateeId === actorId) {
      throw Object.assign(new Error('Cannot delegate to yourself'), { statusCode: 400, code: 'SELF_DELEGATION' });
    }

    // Ensure delegatee exists in same tenant
    const delegatee = await prisma.user.findFirst({
      where: { id: dto.delegateeId, tenantId, isActive: true },
      select: { id: true, firstName: true, lastName: true, displayName: true },
    });
    if (!delegatee) {
      throw Object.assign(new Error('Delegatee user not found or inactive'), { statusCode: 404, code: 'DELEGATEE_NOT_FOUND' });
    }

    const rule = await prisma.delegationRule.create({
      data: {
        tenantId,
        userId:      actorId,
        delegateeId: dto.delegateeId,
        roleIds:     dto.roleIds,
        startAt,
        endAt,
        reason:      dto.reason,
        isActive:    true,
      },
    });

    auditLog({ tenantId, userId: actorId, action: 'DELEGATION_RULE_CREATED', resource: 'DelegationRule', resourceId: rule.id, metadata: { delegateeId: dto.delegateeId, startAt: dto.startAt, endAt: dto.endAt } });
    logger.info('Delegation rule created', { ruleId: rule.id, from: actorId, to: dto.delegateeId });
    return { ...rule, delegatee: { id: delegatee.id, name: delegatee.displayName ?? `${delegatee.firstName} ${delegatee.lastName}`.trim() } };
  }

  // ── List delegation rules for user ───────────────────────────
  async listForUser(userId: string, tenantId: string, showAll = false) {
    const now = new Date();
    const where: any = { tenantId, userId };
    if (!showAll) {
      // Only active and not-yet-expired rules
      where.isActive = true;
      where.endAt    = { gte: now };
    }

    const rules = await prisma.delegationRule.findMany({
      where,
      orderBy: { startAt: 'desc' },
    });

    // Enrich with delegatee names
    const delegateeIds = [...new Set(rules.map(r => r.delegateeId))];
    const delegatees   = await prisma.user.findMany({
      where:  { id: { in: delegateeIds } },
      select: { id: true, firstName: true, lastName: true, displayName: true, email: true },
    });
    const delegateeMap = new Map(delegatees.map(u => [u.id, u]));

    return rules.map(rule => {
      const delegatee = delegateeMap.get(rule.delegateeId);
      return {
        ...rule,
        isExpired:   rule.endAt < now,
        delegatee:   delegatee ? {
          id:    delegatee.id,
          name:  delegatee.displayName ?? `${delegatee.firstName} ${delegatee.lastName}`.trim(),
          email: delegatee.email,
        } : null,
      };
    });
  }

  // ── List rules where user is the delegatee ───────────────────
  async listReceivedForUser(delegateeId: string, tenantId: string) {
    const now = new Date();
    const rules = await prisma.delegationRule.findMany({
      where: { tenantId, delegateeId, isActive: true, endAt: { gte: now }, startAt: { lte: now } },
      orderBy: { startAt: 'desc' },
    });

    const delegatorIds = [...new Set(rules.map(r => r.userId))];
    const delegators   = await prisma.user.findMany({
      where:  { id: { in: delegatorIds } },
      select: { id: true, firstName: true, lastName: true, displayName: true },
    });
    const delegatorMap = new Map(delegators.map(u => [u.id, u]));

    return rules.map(rule => ({
      ...rule,
      delegator: delegatorMap.get(rule.userId)
        ? { id: rule.userId, name: (delegatorMap.get(rule.userId)!.displayName ?? `${delegatorMap.get(rule.userId)!.firstName} ${delegatorMap.get(rule.userId)!.lastName}`.trim()) }
        : null,
    }));
  }

  // ── Deactivate a delegation rule ──────────────────────────────
  async deactivate(ruleId: string, actorId: string, tenantId: string) {
    const rule = await prisma.delegationRule.findFirst({
      where: { id: ruleId, tenantId },
    });
    if (!rule) throw Object.assign(new Error('Delegation rule not found'), { statusCode: 404, code: 'RULE_NOT_FOUND' });

    // Only the owner or admin can deactivate
    if (rule.userId !== actorId) {
      throw Object.assign(new Error('Not authorized to deactivate this rule'), { statusCode: 403, code: 'RULE_FORBIDDEN' });
    }

    const updated = await prisma.delegationRule.update({
      where: { id: ruleId },
      data:  { isActive: false },
    });

    auditLog({ tenantId, userId: actorId, action: 'DELEGATION_RULE_DEACTIVATED', resource: 'DelegationRule', resourceId: ruleId, metadata: {} });
    logger.info('Delegation rule deactivated', { ruleId });
    return updated;
  }

  // ── Find active delegatee for a user+role combination ────────
  // Called by the workflow engine when creating a new task
  async findActiveDelegatee(userId: string, roleId: string, tenantId: string): Promise<string | null> {
    const now = new Date();
    const rule = await prisma.delegationRule.findFirst({
      where: {
        tenantId,
        userId,
        isActive: true,
        startAt: { lte: now },
        endAt:   { gte: now },
        OR: [
          { roleIds: { isEmpty: true } },   // delegates all roles
          { roleIds: { has: roleId } },      // delegates this specific role
        ],
      },
      orderBy: { startAt: 'desc' },
    });
    return rule?.delegateeId ?? null;
  }
}

export const delegationRuleService = new DelegationRuleService();
