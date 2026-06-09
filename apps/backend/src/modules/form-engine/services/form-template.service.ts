import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import {
  CreateFormTemplateDto, UpdateFormTemplateDto,
  PublishTemplateDto, TemplateFilterDto,
} from '../dto/form-template.dto';

// ============================================================
// Form Template Service — CRUD + publish + version snapshotting
// ============================================================

class FormTemplateService {

  /** List templates (optionally filtered by cooType / status) */
  async list(filters: TemplateFilterDto, tenantId: string) {
    const where: any = { tenantId };
    if (filters.cooType) where.cooType = filters.cooType;
    if (filters.status)  where.status  = filters.status;

    const [data, total] = await Promise.all([
      prisma.formTemplate.findMany({
        where,
        orderBy: [{ cooType: 'asc' }, { version: 'desc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
        include: {
          _count: { select: { applications: true, fields: true } },
        },
      }),
      prisma.formTemplate.count({ where }),
    ]);

    return {
      data: data.map(t => this.formatSummary(t, filters.language)),
      meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) },
    };
  }

  /** Get single template with full schema */
  async getById(id: string, tenantId: string, lang = 'en') {
    const t = await prisma.formTemplate.findFirst({
      where: { id, tenantId },
      include: { fields: { orderBy: { sortOrder: 'asc' } }, _count: { select: { applications: true } } },
    });
    if (!t) throw Object.assign(new Error('Form template not found'), { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });
    return { ...t, schema: this.localizeSchema(t.schema, lang) };
  }

  /** Create a new template (DRAFT) */
  async create(dto: CreateFormTemplateDto, actorId: string, tenantId: string) {
    // Check unique [tenantId, code, version]
    const existing = await prisma.formTemplate.findFirst({ where: { tenantId, code: dto.code, version: 1 } });
    if (existing) throw Object.assign(new Error(`Template code "${dto.code}" already exists`), { statusCode: 409, code: 'TEMPLATE_CODE_EXISTS' });

    const template = await prisma.formTemplate.create({
      data: {
        tenantId, ...dto,
        schema: dto.schema as any,
        uiSchema: dto.uiSchema as any,
        validationRules: dto.validationRules as any,
        defaultValues: dto.defaultValues as any,
      },
    });

    auditLog({ tenantId, userId: actorId, action: 'FORM_TEMPLATE_CREATED', resource: 'FormTemplate', resourceId: template.id, metadata: { code: dto.code, cooType: dto.cooType } });
    logger.info('Form template created', { templateId: template.id, code: dto.code, actorId });
    return template;
  }

  /** Update an existing DRAFT template */
  async update(id: string, dto: UpdateFormTemplateDto, actorId: string, tenantId: string) {
    const t = await prisma.formTemplate.findFirst({ where: { id, tenantId } });
    if (!t) throw Object.assign(new Error('Form template not found'), { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });
    if (t.status === 'PUBLISHED') throw Object.assign(new Error('Published templates cannot be edited. Create a new version.'), { statusCode: 422, code: 'TEMPLATE_IMMUTABLE' });

    const updated = await prisma.formTemplate.update({
      where: { id },
      data: {
        ...dto,
        schema: dto.schema as any,
        uiSchema: dto.uiSchema as any,
        validationRules: dto.validationRules as any,
      },
    });

    auditLog({ tenantId, userId: actorId, action: 'FORM_TEMPLATE_UPDATED', resource: 'FormTemplate', resourceId: id });
    return updated;
  }

  /** Publish a DRAFT → PUBLISHED. Snapshot version history. */
  async publish(id: string, dto: PublishTemplateDto, actorId: string, tenantId: string) {
    const t = await prisma.formTemplate.findFirst({ where: { id, tenantId } });
    if (!t) throw Object.assign(new Error('Form template not found'), { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });
    if (t.status === 'PUBLISHED') throw Object.assign(new Error('Already published'), { statusCode: 409, code: 'ALREADY_PUBLISHED' });

    const [published] = await prisma.$transaction([
      prisma.formTemplate.update({
        where: { id },
        data: { status: 'PUBLISHED', publishedAt: new Date(), publishedBy: actorId },
      }),
      prisma.formTemplateVersion.create({
        data: {
          templateId: id,
          version: t.version,
          schema: t.schema,
          uiSchema: t.uiSchema,
          changedBy: actorId,
          changeNote: dto.changeNote,
        },
      }),
    ]);

    auditLog({ tenantId, userId: actorId, action: 'FORM_TEMPLATE_PUBLISHED', resource: 'FormTemplate', resourceId: id });
    logger.info('Form template published', { templateId: id, version: t.version });
    return published;
  }

  /** Create a new version of a PUBLISHED template (increments version, sets back to DRAFT) */
  async newVersion(id: string, actorId: string, tenantId: string) {
    const t = await prisma.formTemplate.findFirst({ where: { id, tenantId } });
    if (!t) throw Object.assign(new Error('Form template not found'), { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });

    const newVersion = await prisma.formTemplate.create({
      data: {
        tenantId,
        code: t.code,
        cooType: t.cooType,
        name: t.name,
        description: t.description,
        version: t.version + 1,
        status: 'DRAFT',
        schema: t.schema,
        uiSchema: t.uiSchema,
        defaultValues: t.defaultValues as any,
        validationRules: t.validationRules as any,
        i18nKeys: t.i18nKeys as any,
        previousVersionId: id,
      },
    });

    auditLog({ tenantId, userId: actorId, action: 'FORM_TEMPLATE_NEW_VERSION', resource: 'FormTemplate', resourceId: newVersion.id, metadata: { fromVersion: t.version, toVersion: newVersion.version } });
    return newVersion;
  }

  /** Deprecate a published template */
  async deprecate(id: string, actorId: string, tenantId: string) {
    const t = await prisma.formTemplate.findFirst({ where: { id, tenantId } });
    if (!t) throw Object.assign(new Error('Form template not found'), { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });

    const updated = await prisma.formTemplate.update({
      where: { id },
      data: { status: 'DEPRECATED', deprecatedAt: new Date() },
    });
    auditLog({ tenantId, userId: actorId, action: 'FORM_TEMPLATE_DEPRECATED', resource: 'FormTemplate', resourceId: id });
    return updated;
  }

  /** Get version history for a template */
  async getVersions(id: string, tenantId: string) {
    const t = await prisma.formTemplate.findFirst({ where: { id, tenantId } });
    if (!t) throw Object.assign(new Error('Template not found'), { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });
    return prisma.formTemplateVersion.findMany({
      where: { templateId: id },
      orderBy: { version: 'desc' },
    });
  }

  // ── Private helpers ──────────────────────────────────────────

  private formatSummary(t: any, lang: string) {
    return {
      id: t.id, code: t.code, cooType: t.cooType, name: t.name,
      version: t.version, status: t.status, publishedAt: t.publishedAt,
      isDefault: t.isDefault,
      fieldCount: t._count?.fields ?? 0,
      applicationCount: t._count?.applications ?? 0,
      supportedLanguages: ['en', 'zh', 'ms', 'th'],
    };
  }

  /** Replace all i18n label objects with the requested language string */
  private localizeSchema(schema: any, lang: string): any {
    if (typeof schema !== 'object' || schema === null) return schema;
    if (Array.isArray(schema)) return schema.map(item => this.localizeSchema(item, lang));

    const result: any = {};
    for (const [key, val] of Object.entries(schema)) {
      if (key === 'label' || key === 'placeholder' || key === 'helpText' || key === 'title') {
        if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
          result[key] = (val as any)[lang] ?? (val as any)['en'] ?? Object.values(val as any)[0] ?? '';
          continue;
        }
      }
      result[key] = this.localizeSchema(val, lang);
    }
    return result;
  }
}

export const formTemplateService = new FormTemplateService();
