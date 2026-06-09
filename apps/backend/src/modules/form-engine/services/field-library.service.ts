import { prisma } from '../../../common/prisma/prisma.service';
import { auditLog } from '../../../common/audit/audit.logger';
import { z } from 'zod';

// ============================================================
// P2-4: Field Library Service — CRUD for reusable FieldTemplates
// ============================================================

export const CreateFieldTemplateDto = z.object({
  name:        z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  fieldType:   z.string(),
  config:      z.record(z.any()),        // Full field config object
  tags:        z.array(z.string()).default([]),
  isGlobal:    z.boolean().default(false),
});
export type CreateFieldTemplateDto = z.infer<typeof CreateFieldTemplateDto>;

export const UpdateFieldTemplateDto = CreateFieldTemplateDto.partial();
export type UpdateFieldTemplateDto = z.infer<typeof UpdateFieldTemplateDto>;

export const FieldLibraryFilterDto = z.object({
  fieldType: z.string().optional(),
  tag:       z.string().optional(),
  search:    z.string().optional(),
  isGlobal:  z.coerce.boolean().optional(),
  page:      z.coerce.number().int().positive().default(1),
  limit:     z.coerce.number().int().min(1).max(100).default(50),
});
export type FieldLibraryFilterDto = z.infer<typeof FieldLibraryFilterDto>;

class FieldLibraryService {

  // ── List ──────────────────────────────────────────────────────
  async list(filters: FieldLibraryFilterDto, tenantId: string) {
    const where: any = {
      OR: [
        { tenantId, isGlobal: false },
        { isGlobal: true },         // Global templates visible to all tenants
      ],
    };

    if (filters.fieldType) where.fieldType = filters.fieldType;
    if (filters.isGlobal !== undefined) {
      where.OR = undefined;
      where.isGlobal = filters.isGlobal;
      if (!filters.isGlobal) where.tenantId = tenantId;
    }
    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    if (filters.tag) {
      where.tags = { has: filters.tag };
    }

    const [data, total] = await Promise.all([
      prisma.fieldTemplate.findMany({
        where,
        orderBy: [{ isGlobal: 'desc' }, { createdAt: 'desc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      prisma.fieldTemplate.count({ where }),
    ]);

    return {
      data,
      meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) },
    };
  }

  // ── Get by ID ─────────────────────────────────────────────────
  async getById(id: string, tenantId: string) {
    const t = await prisma.fieldTemplate.findFirst({
      where: { id, OR: [{ tenantId }, { isGlobal: true }] },
    });
    if (!t) throw Object.assign(new Error('Field template not found'), { statusCode: 404, code: 'FIELD_TEMPLATE_NOT_FOUND' });
    return t;
  }

  // ── Create ────────────────────────────────────────────────────
  async create(dto: CreateFieldTemplateDto, actorId: string, tenantId: string) {
    const t = await prisma.fieldTemplate.create({
      data: {
        tenantId,
        name:        dto.name,
        description: dto.description,
        fieldType:   dto.fieldType as any,
        config:      dto.config,
        tags:        dto.tags,
        isGlobal:    dto.isGlobal,
        createdBy:   actorId,
      },
    });
    auditLog({ tenantId, userId: actorId, action: 'FIELD_TEMPLATE_CREATED', resource: 'FieldTemplate', resourceId: t.id });
    return t;
  }

  // ── Update ────────────────────────────────────────────────────
  async update(id: string, dto: UpdateFieldTemplateDto, actorId: string, tenantId: string) {
    // Only allow editing own-tenant templates (not global ones unless SUPER_ADMIN)
    const existing = await prisma.fieldTemplate.findFirst({ where: { id, tenantId } });
    if (!existing) throw Object.assign(new Error('Field template not found or not editable'), { statusCode: 404, code: 'FIELD_TEMPLATE_NOT_FOUND' });

    const t = await prisma.fieldTemplate.update({
      where: { id },
      data: {
        ...(dto.name        !== undefined ? { name: dto.name }               : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.fieldType   !== undefined ? { fieldType: dto.fieldType as any } : {}),
        ...(dto.config      !== undefined ? { config: dto.config }           : {}),
        ...(dto.tags        !== undefined ? { tags: dto.tags }               : {}),
        ...(dto.isGlobal    !== undefined ? { isGlobal: dto.isGlobal }       : {}),
      },
    });
    auditLog({ tenantId, userId: actorId, action: 'FIELD_TEMPLATE_UPDATED', resource: 'FieldTemplate', resourceId: t.id });
    return t;
  }

  // ── Delete ────────────────────────────────────────────────────
  async delete(id: string, actorId: string, tenantId: string) {
    const existing = await prisma.fieldTemplate.findFirst({ where: { id, tenantId } });
    if (!existing) throw Object.assign(new Error('Field template not found'), { statusCode: 404, code: 'FIELD_TEMPLATE_NOT_FOUND' });
    await prisma.fieldTemplate.delete({ where: { id } });
    auditLog({ tenantId, userId: actorId, action: 'FIELD_TEMPLATE_DELETED', resource: 'FieldTemplate', resourceId: id });
    return { deleted: true };
  }

  // ── Get all unique tags ────────────────────────────────────────
  async getTags(tenantId: string) {
    const templates = await prisma.fieldTemplate.findMany({
      where: { OR: [{ tenantId }, { isGlobal: true }] },
      select: { tags: true },
    });
    const allTags = templates.flatMap(t => t.tags);
    return [...new Set(allTags)].sort();
  }
}

export const fieldLibraryService = new FieldLibraryService();
