import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';

// ============================================================
// Certificate Template Service
// CRUD for CertificateTemplate + default template seeding
// ============================================================

const DEFAULT_QR_CONFIG  = { x: 460, y: 60, size: 80 };
const DEFAULT_PAGE_CONFIG = { format: 'A4', orientation: 'portrait', margins: { top: 15, bottom: 15, left: 15, right: 15 } };
const DEFAULT_SIGNATORY  = { position: 'bottom-left', title: 'Issuing Officer', showDate: true };

class TemplateService {

  // ── Create template ────────────────────────────────────────────
  async create(tenantId: string, dto: {
    cooType:         string;
    name:            string;
    description?:    string;
    htmlTemplate?:   string;
    cssStyles?:      string;
    pageConfig?:     object;
    qrConfig?:       object;
    signatoryConfig?: object;
    isDefault?:      boolean;
    languages?:      string[];
  }) {
    // If marking as default — unset others first
    if (dto.isDefault) {
      await prisma.certificateTemplate.updateMany({
        where: { tenantId, cooType: dto.cooType as any, isDefault: true },
        data:  { isDefault: false },
      });
    }

    const template = await prisma.certificateTemplate.create({
      data: {
        tenantId,
        cooType:         dto.cooType as any,
        name:            dto.name,
        description:     dto.description ?? null,
        htmlTemplate:    dto.htmlTemplate ?? '',
        cssStyles:       dto.cssStyles    ?? '',
        pageConfig:      dto.pageConfig     ?? DEFAULT_PAGE_CONFIG,
        qrConfig:        dto.qrConfig       ?? DEFAULT_QR_CONFIG,
        signatoryConfig: dto.signatoryConfig ?? DEFAULT_SIGNATORY,
        isDefault:       dto.isDefault ?? false,
        languages:       dto.languages ?? ['en'],
      },
    });

    logger.info('Certificate template created', { id: template.id, cooType: dto.cooType });
    return template;
  }

  // ── List templates ─────────────────────────────────────────────
  async list(tenantId: string, cooType?: string) {
    return prisma.certificateTemplate.findMany({
      where: {
        tenantId,
        ...(cooType ? { cooType: cooType as any } : {}),
        status: { not: 'DEPRECATED' },
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  // ── Get by ID ──────────────────────────────────────────────────
  async getById(id: string, tenantId: string) {
    const t = await prisma.certificateTemplate.findFirst({ where: { id, tenantId } });
    if (!t) throw Object.assign(new Error('Template not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return t;
  }

  // ── Update template ────────────────────────────────────────────
  async update(id: string, tenantId: string, dto: Partial<{
    name: string; description: string; htmlTemplate: string; cssStyles: string;
    pageConfig: object; qrConfig: object; signatoryConfig: object;
    isDefault: boolean; languages: string[];
  }>) {
    const existing = await this.getById(id, tenantId);

    if (dto.isDefault && !existing.isDefault) {
      await prisma.certificateTemplate.updateMany({
        where: { tenantId, cooType: existing.cooType, isDefault: true },
        data:  { isDefault: false },
      });
    }

    return prisma.certificateTemplate.update({
      where: { id },
      data:  { ...dto, version: { increment: 1 } } as any,
    });
  }

  // ── Publish template ───────────────────────────────────────────
  async publish(id: string, tenantId: string) {
    await this.getById(id, tenantId);
    return prisma.certificateTemplate.update({
      where: { id },
      data:  { status: 'PUBLISHED', publishedAt: new Date() },
    });
  }

  // ── Deprecate template ─────────────────────────────────────────
  async deprecate(id: string, tenantId: string) {
    await this.getById(id, tenantId);
    return prisma.certificateTemplate.update({
      where: { id },
      data:  { status: 'DEPRECATED', isDefault: false },
    });
  }

  // ── Get or create default template for cooType ─────────────────
  async getOrCreateDefault(tenantId: string, cooType: string, issuerName: string): Promise<any> {
    let template = await prisma.certificateTemplate.findFirst({
      where: { tenantId, cooType: cooType as any, isDefault: true, status: { not: 'DEPRECATED' } },
    });

    if (!template) {
      logger.info('No default template found — creating system default', { tenantId, cooType });
      template = await this.create(tenantId, {
        cooType,
        name:            `Default ${cooType} Template`,
        description:     `Auto-generated default template for ${cooType}`,
        isDefault:       true,
        signatoryConfig: { ...DEFAULT_SIGNATORY, name: issuerName },
      });
      // Auto-publish the default
      await this.publish(template.id, tenantId);
      template = await this.getById(template.id, tenantId);
    }

    return template;
  }
}

export const templateService = new TemplateService();
