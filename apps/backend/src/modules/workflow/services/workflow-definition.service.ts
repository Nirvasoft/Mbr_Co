import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import {
  CreateWorkflowDefinitionDto,
  UpdateWorkflowDefinitionDto,
  PublishWorkflowDto,
} from '../dto/workflow.dto';

// ============================================================
// Workflow Definition Service — CRUD + publish/deprecate
// ============================================================

class WorkflowDefinitionService {

  // ── List ──────────────────────────────────────────────────────
  async list(tenantId: string, filters: { status?: string; cooType?: string } = {}) {
    const where: any = { tenantId };
    if (filters.status)  where.status  = filters.status;
    if (filters.cooType) where.cooType = filters.cooType;

    return prisma.workflowDefinition.findMany({
      where,
      orderBy: [{ isDefault: 'desc' }, { version: 'desc' }],
      include: {
        _count: { select: { steps: true, instances: true } },
      },
    });
  }

  // ── Get by ID ─────────────────────────────────────────────────
  async getById(id: string, tenantId: string) {
    const def = await prisma.workflowDefinition.findFirst({
      where: { id, tenantId },
      include: {
        steps:    { orderBy: { sortOrder: 'asc' } },
        versions: { orderBy: { version: 'desc' }, take: 10 },
      },
    });
    if (!def) throw Object.assign(new Error('Workflow definition not found'), { statusCode: 404, code: 'WF_DEF_NOT_FOUND' });
    return def;
  }

  // ── Create ────────────────────────────────────────────────────
  async create(dto: CreateWorkflowDefinitionDto, actorId: string, tenantId: string) {
    // Ensure code unique within tenant
    const existing = await prisma.workflowDefinition.findFirst({
      where: { tenantId, code: dto.code, version: 1 },
    });
    if (existing) throw Object.assign(new Error(`Workflow code '${dto.code}' already exists`), { statusCode: 409, code: 'WF_CODE_DUPLICATE' });

    const { steps, ...defData } = dto;

    const def = await prisma.workflowDefinition.create({
      data: {
        ...defData,
        tenantId,
        version: 1,
        steps: {
          create: steps.map(s => ({
            stepKey:         s.stepKey,
            stepType:        s.stepType as any,
            name:            s.name,
            description:     s.description,
            roleIds:         s.roleIds,
            isParallel:      s.isParallel,
            isOptional:      s.isOptional,
            slaHours:        s.slaHours,
            escalationHours: s.escalationHours,
            escalateToRoles: s.escalateToRoles,
            allowDelegation: s.allowDelegation,
            sortOrder:       s.sortOrder,
            nextStepKey:     s.nextStepKey,
            conditionalNext: s.conditionalNext,
          })),
        },
      },
      include: { steps: { orderBy: { sortOrder: 'asc' } } },
    });

    auditLog({ tenantId, userId: actorId, action: 'WF_DEFINITION_CREATED', resource: 'WorkflowDefinition', resourceId: def.id, metadata: { code: def.code } });
    logger.info('Workflow definition created', { code: dto.code, tenantId });
    return def;
  }

  // ── Update (DRAFT only) ───────────────────────────────────────
  async update(id: string, dto: UpdateWorkflowDefinitionDto, actorId: string, tenantId: string) {
    const def = await prisma.workflowDefinition.findFirst({ where: { id, tenantId } });
    if (!def) throw Object.assign(new Error('Workflow definition not found'), { statusCode: 404, code: 'WF_DEF_NOT_FOUND' });
    if (def.status === 'PUBLISHED') {
      throw Object.assign(new Error('Published workflow cannot be edited. Create a new version.'), { statusCode: 422, code: 'WF_PUBLISHED' });
    }

    const { steps, ...defData } = dto;

    // Replace steps if provided
    if (steps) {
      await prisma.workflowStep.deleteMany({ where: { definitionId: id } });
      await prisma.workflowStep.createMany({
        data: steps.map(s => ({
          definitionId:    id,
          stepKey:         s.stepKey,
          stepType:        s.stepType as any,
          name:            s.name,
          description:     s.description,
          roleIds:         s.roleIds ?? [],
          isParallel:      s.isParallel ?? false,
          isOptional:      s.isOptional ?? false,
          slaHours:        s.slaHours,
          escalationHours: s.escalationHours,
          escalateToRoles: s.escalateToRoles ?? [],
          allowDelegation: s.allowDelegation ?? true,
          sortOrder:       s.sortOrder,
          nextStepKey:     s.nextStepKey,
          conditionalNext: s.conditionalNext,
        })),
      });
    }

    const updated = await prisma.workflowDefinition.update({
      where: { id },
      data:  { ...defData },
      include: { steps: { orderBy: { sortOrder: 'asc' } } },
    });

    auditLog({ tenantId, userId: actorId, action: 'WF_DEFINITION_UPDATED', resource: 'WorkflowDefinition', resourceId: id, metadata: {} });
    return updated;
  }

  // ── Publish ───────────────────────────────────────────────────
  async publish(id: string, dto: PublishWorkflowDto, actorId: string, tenantId: string) {
    const def = await prisma.workflowDefinition.findFirst({
      where: { id, tenantId },
      include: { steps: true },
    });
    if (!def) throw Object.assign(new Error('Workflow definition not found'), { statusCode: 404, code: 'WF_DEF_NOT_FOUND' });
    if (def.status === 'PUBLISHED') throw Object.assign(new Error('Already published'), { statusCode: 422, code: 'WF_ALREADY_PUBLISHED' });
    if (def.steps.length < 2) throw Object.assign(new Error('Workflow must have at least 2 steps'), { statusCode: 422, code: 'WF_INSUFFICIENT_STEPS' });

    // If isDefault, remove isDefault from other definitions of same tenant
    if (def.isDefault) {
      await prisma.workflowDefinition.updateMany({
        where: { tenantId, isDefault: true, id: { not: id } },
        data:  { isDefault: false },
      });
    }

    // Create version snapshot
    await prisma.workflowDefinitionVersion.create({
      data: {
        definitionId: id,
        version:      def.version,
        bpmnXml:      def.bpmnXml,
        bpmnJson:     def.bpmnJson,
        steps:        def.steps as any,
        publishedBy:  actorId,
        changeNote:   dto.changeNote,
      },
    });

    const updated = await prisma.workflowDefinition.update({
      where: { id },
      data:  { status: 'PUBLISHED', publishedAt: new Date(), publishedBy: actorId },
    });

    auditLog({ tenantId, userId: actorId, action: 'WF_DEFINITION_PUBLISHED', resource: 'WorkflowDefinition', resourceId: id, metadata: { version: def.version } });
    logger.info('Workflow definition published', { code: def.code, version: def.version });
    return updated;
  }

  // ── Deprecate ─────────────────────────────────────────────────
  async deprecate(id: string, actorId: string, tenantId: string) {
    const def = await prisma.workflowDefinition.findFirst({ where: { id, tenantId } });
    if (!def) throw Object.assign(new Error('Workflow definition not found'), { statusCode: 404, code: 'WF_DEF_NOT_FOUND' });

    const updated = await prisma.workflowDefinition.update({
      where: { id },
      data:  { status: 'DEPRECATED', isDefault: false },
    });

    auditLog({ tenantId, userId: actorId, action: 'WF_DEFINITION_DEPRECATED', resource: 'WorkflowDefinition', resourceId: id, metadata: {} });
    return updated;
  }

  // ── New version ───────────────────────────────────────────────
  async newVersion(id: string, actorId: string, tenantId: string) {
    const source = await prisma.workflowDefinition.findFirst({
      where: { id, tenantId },
      include: { steps: true },
    });
    if (!source) throw Object.assign(new Error('Workflow definition not found'), { statusCode: 404, code: 'WF_DEF_NOT_FOUND' });

    const maxVersion = await prisma.workflowDefinition.aggregate({
      where:   { tenantId, code: source.code },
      _max:    { version: true },
    });
    const nextVersion = (maxVersion._max.version ?? 0) + 1;

    const newDef = await prisma.workflowDefinition.create({
      data: {
        tenantId,
        code:             source.code,
        name:             source.name,
        description:      source.description,
        version:          nextVersion,
        cooType:          source.cooType,
        status:           'DRAFT',
        isDefault:        false,
        slaConfig:        source.slaConfig ?? undefined,
        escalationConfig: source.escalationConfig ?? undefined,
        steps: {
          create: source.steps.map(s => ({
            stepKey:         s.stepKey,
            stepType:        s.stepType,
            name:            s.name,
            description:     s.description,
            roleIds:         s.roleIds,
            isParallel:      s.isParallel,
            isOptional:      s.isOptional,
            slaHours:        s.slaHours,
            escalationHours: s.escalationHours,
            escalateToRoles: s.escalateToRoles,
            allowDelegation: s.allowDelegation,
            sortOrder:       s.sortOrder,
            nextStepKey:     s.nextStepKey,
            conditionalNext: s.conditionalNext,
          })),
        },
      },
      include: { steps: { orderBy: { sortOrder: 'asc' } } },
    });

    auditLog({ tenantId, userId: actorId, action: 'WF_DEFINITION_NEW_VERSION', resource: 'WorkflowDefinition', resourceId: newDef.id, metadata: { sourceId: id, version: nextVersion } });
    return newDef;
  }

  // ── Get default published definition for tenant ───────────────
  async getDefaultForTenant(tenantId: string, cooType?: string): Promise<any> {
    const where: any = { tenantId, status: 'PUBLISHED', isDefault: true };
    if (cooType) {
      // Try cooType-specific first, then fall back to null (generic)
      const specific = await prisma.workflowDefinition.findFirst({
        where: { ...where, cooType: cooType as any },
        include: { steps: { orderBy: { sortOrder: 'asc' } } },
      });
      if (specific) return specific;
    }
    return prisma.workflowDefinition.findFirst({
      where: { ...where, cooType: null },
      include: { steps: { orderBy: { sortOrder: 'asc' } } },
    });
  }
}

export const workflowDefinitionService = new WorkflowDefinitionService();
