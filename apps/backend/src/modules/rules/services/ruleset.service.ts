import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import { CreateRuleSetDto, UpdateRuleSetDto } from '../dto/rules.dto';

// ============================================================
// RuleSet CRUD Service — admin management of rule sets
// ============================================================

class RuleSetService {

  async list(tenantId: string, params: { type?: string; status?: string }) {
    return prisma.ruleSet.findMany({
      where: {
        tenantId,
        ...(params.type   ? { type:   params.type   as any } : {}),
        ...(params.status ? { status: params.status as any } : {}),
      },
      include: { _count: { select: { ruleEntries: true } } },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getById(id: string, tenantId: string) {
    const rs = await prisma.ruleSet.findFirst({
      where:   { id, tenantId },
      include: { ruleEntries: { orderBy: { priority: 'asc' } } },
    });
    if (!rs) throw Object.assign(new Error('Rule set not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return rs;
  }

  async create(dto: CreateRuleSetDto, actorId: string, tenantId: string) {
    const { rules: ruleEntries, ...rest } = dto;

    const ruleSet = await prisma.ruleSet.create({
      data: {
        tenantId,
        code:        rest.code,
        name:        rest.name,
        description: rest.description,
        type:        rest.type as any,
        dmnXml:      rest.dmnXml ?? null,
        rules:       ruleEntries as any,
        status:      'DRAFT',
        ruleEntries: {
          create: ruleEntries.map(r => ({
            priority:    r.priority,
            name:        r.name,
            description: r.description,
            conditions:  r.conditions,
            actions:     r.actions,
            isActive:    r.isActive,
            metadata:    r.metadata ?? null,
          })),
        },
      },
      include: { ruleEntries: { orderBy: { priority: 'asc' } } },
    });

    auditLog({ tenantId, userId: actorId, action: 'RULESET_CREATED', resource: 'RuleSet', resourceId: ruleSet.id, metadata: { code: dto.code } });
    logger.info('Rule set created', { id: ruleSet.id, code: dto.code });
    return ruleSet;
  }

  async update(id: string, dto: UpdateRuleSetDto, actorId: string, tenantId: string) {
    const rs = await prisma.ruleSet.findFirst({ where: { id, tenantId } });
    if (!rs) throw Object.assign(new Error('Rule set not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (rs.status === 'ACTIVE') {
      throw Object.assign(new Error('Cannot edit an ACTIVE rule set — create a new version'), { statusCode: 409, code: 'RULESET_ACTIVE' });
    }

    const updated = await prisma.$transaction(async tx => {
      if (dto.rules !== undefined) {
        // Replace all entries
        await tx.ruleEntry.deleteMany({ where: { ruleSetId: id } });
        await tx.ruleEntry.createMany({
          data: dto.rules.map(r => ({
            ruleSetId:   id,
            priority:    r.priority,
            name:        r.name,
            description: r.description,
            conditions:  r.conditions,
            actions:     r.actions,
            isActive:    r.isActive,
            metadata:    r.metadata ?? null,
          })),
        });
      }
      return tx.ruleSet.update({
        where: { id },
        data:  {
          ...(dto.name        !== undefined ? { name:        dto.name }         : {}),
          ...(dto.description !== undefined ? { description: dto.description }  : {}),
          ...(dto.dmnXml      !== undefined ? { dmnXml:      dto.dmnXml }       : {}),
          ...(dto.rules       !== undefined ? { rules:       dto.rules as any } : {}),
        },
        include: { ruleEntries: { orderBy: { priority: 'asc' } } },
      });
    });

    auditLog({ tenantId, userId: actorId, action: 'RULESET_UPDATED', resource: 'RuleSet', resourceId: id, metadata: {} });
    return updated;
  }

  async publish(id: string, actorId: string, tenantId: string) {
    const rs = await prisma.ruleSet.findFirst({
      where:   { id, tenantId },
      include: { ruleEntries: { where: { isActive: true } } },
    });
    if (!rs) throw Object.assign(new Error('Rule set not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (rs.status === 'ACTIVE') {
      throw Object.assign(new Error('Rule set is already ACTIVE'), { statusCode: 409, code: 'ALREADY_ACTIVE' });
    }
    if (rs.ruleEntries.length === 0) {
      throw Object.assign(new Error('Cannot publish a rule set with no active entries'), { statusCode: 422, code: 'NO_ENTRIES' });
    }

    // Deprecate any other active rule set with same code
    await prisma.ruleSet.updateMany({
      where: { tenantId, code: rs.code, status: 'ACTIVE' },
      data:  { status: 'DEPRECATED' },
    });

    const published = await prisma.ruleSet.update({
      where: { id },
      data:  { status: 'ACTIVE', publishedAt: new Date() },
      include: { ruleEntries: true },
    });

    auditLog({ tenantId, userId: actorId, action: 'RULESET_PUBLISHED', resource: 'RuleSet', resourceId: id, metadata: { code: rs.code } });
    logger.info('Rule set published', { id, code: rs.code });
    return published;
  }

  async deprecate(id: string, actorId: string, tenantId: string) {
    const rs = await prisma.ruleSet.findFirst({ where: { id, tenantId } });
    if (!rs) throw Object.assign(new Error('Rule set not found'), { statusCode: 404, code: 'NOT_FOUND' });

    const updated = await prisma.ruleSet.update({
      where: { id },
      data:  { status: 'DEPRECATED' },
    });

    auditLog({ tenantId, userId: actorId, action: 'RULESET_DEPRECATED', resource: 'RuleSet', resourceId: id, metadata: { code: rs.code } });
    return updated;
  }
}

export const ruleSetService = new RuleSetService();
