import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import { formValidatorService } from './form-validator.service';
import { conditionalLogicService } from './conditional-logic.service';
import { orgEventBus } from '../../../common/events/org-event.bus';
import {
  CreateApplicationDto, UpdateApplicationDto,
  SubmitApplicationDto, ApplicationFilterDto,
} from '../dto/application.dto';

// ============================================================
// COO Application Service — create / update / submit / list
// ============================================================

class ApplicationService {

  // ── List ──────────────────────────────────────────────────────
  async list(filters: ApplicationFilterDto, tenantId: string) {
    const where: any = { tenantId };
    if (filters.orgId)   where.orgId   = filters.orgId;
    if (filters.cooType) where.cooType = filters.cooType;
    if (filters.status)  where.status  = filters.status;
    if (filters.search) {
      where.applicationNo = { contains: filters.search, mode: 'insensitive' };
    }

    const [data, total] = await Promise.all([
      prisma.cooApplication.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
        include: {
          organization: { select: { id: true, legalName: true, uen: true } },
          template:     { select: { id: true, code: true, name: true, cooType: true } },
          _count:       { select: { documents: true } },
        },
      }),
      prisma.cooApplication.count({ where }),
    ]);

    return {
      data,
      meta: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) },
    };
  }

  // ── Get by ID ─────────────────────────────────────────────────
  async getById(id: string, tenantId: string) {
    const app = await prisma.cooApplication.findFirst({
      where: { id, tenantId },
      include: {
        organization: true,
        membership:   { select: { id: true, memberNo: true, status: true, tier: { select: { id: true, name: true, code: true } } } },
        template: { include: { fields: { orderBy: { sortOrder: 'asc' } } } },
        documents:    true,
        workflowSteps: { orderBy: { createdAt: 'asc' } },
        fees:          true,
        certificates:  true,  // schema uses plural: CooCertificate[]
      },
    });
    if (!app) throw Object.assign(new Error('Application not found'), { statusCode: 404, code: 'APPLICATION_NOT_FOUND' });
    // Map 'certificates' array → 'certificate' (most recent) for frontend compatibility
    const { certificates, ...rest } = app as any;
    return { ...rest, certificate: certificates?.[certificates.length - 1] ?? null };
  }

  // ── Create (draft or submit) ───────────────────────────────────
  async create(dto: CreateApplicationDto, actorId: string, tenantId: string, ipAddress?: string) {
    // 1. Validate membership gate
    const membership = await this.getMembershipGate(dto.orgId, tenantId);

    // 2. Load template
    const template = await prisma.formTemplate.findFirst({
      where: { id: dto.templateId, tenantId, status: 'PUBLISHED' },
    });
    if (!template) throw Object.assign(new Error('Form template not found or not published'), { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });

    // 3. Generate applicationNo  (P1-4: includes org country code)
    const applicationNo = await this.generateApplicationNo(tenantId, dto.orgId);

    // 4. Validate form data
    const validationResult = formValidatorService.validate(
      dto.formData, template.schema, template.validationRules as any[],
      dto.action === 'SUBMIT' ? 'SUBMIT' : 'DRAFT',
    );

    if (dto.action === 'SUBMIT' && !validationResult.isValid) {
      throw Object.assign(
        new Error('Form validation failed'),
        { statusCode: 422, code: 'VALIDATION_FAILED', errors: validationResult.errors },
      );
    }

    // 5. Create application
    const app = await prisma.cooApplication.create({
      data: {
        tenantId,
        orgId:        dto.orgId,
        membershipId: membership.id,
        templateId:   dto.templateId,
        applicationNo,
        cooType:      dto.cooType,
        status:       dto.action === 'SUBMIT' ? 'SUBMITTED' : 'DRAFT',
        formData:     dto.formData,
        draftData:    dto.action === 'SAVE_DRAFT' ? dto.formData : undefined,
        draftSavedAt: dto.action === 'SAVE_DRAFT' ? new Date() : undefined,
        submittedAt:  dto.action === 'SUBMIT' ? new Date() : undefined,
        submittedBy:  dto.action === 'SUBMIT' ? actorId : undefined,
        signatoryId:  dto.action === 'SUBMIT' ? (dto as any).signatoryId ?? null : undefined, // P1-3
        priority:     dto.priority,
        ipAddress,
      },
      include: {
        organization: { select: { id: true, legalName: true } },
        template:     { select: { id: true, code: true, name: true } },
      },
    });

    auditLog({ tenantId, userId: actorId, action: `APPLICATION_${dto.action}`, resource: 'CooApplication', resourceId: app.id, metadata: { applicationNo, cooType: dto.cooType } });
    logger.info(`COO application ${dto.action === 'SUBMIT' ? 'submitted' : 'created as draft'}`, { applicationNo, orgId: dto.orgId });

    // Module 4: emit event so workflow engine can auto-start
    if (dto.action === 'SUBMIT') {
      orgEventBus.publish({ type: 'application.submitted', payload: { applicationId: app.id, tenantId } } as any);
    }

    return { id: app.id, applicationNo: app.applicationNo, status: app.status, draftSavedAt: app.draftSavedAt, validationResult };
  }

  // ── Update draft ──────────────────────────────────────────────
  async update(id: string, dto: UpdateApplicationDto, actorId: string, tenantId: string) {
    const app = await prisma.cooApplication.findFirst({ where: { id, tenantId } });
    if (!app) throw Object.assign(new Error('Application not found'), { statusCode: 404, code: 'APPLICATION_NOT_FOUND' });
    if (!['DRAFT', 'REWORK_REQUIRED'].includes(app.status)) {
      throw Object.assign(new Error(`Cannot edit application in ${app.status} status`), { statusCode: 422, code: 'INVALID_STATUS' });
    }

    const template = await prisma.formTemplate.findUnique({ where: { id: app.templateId } });
    const validationResult = formValidatorService.validate(
      dto.formData, template?.schema ?? {}, (template?.validationRules ?? []) as any[],
      dto.action === 'SUBMIT' ? 'SUBMIT' : 'DRAFT',
    );

    if (dto.action === 'SUBMIT' && !validationResult.isValid) {
      throw Object.assign(new Error('Form validation failed'), { statusCode: 422, code: 'VALIDATION_FAILED', errors: validationResult.errors });
    }

    const updated = await prisma.cooApplication.update({
      where: { id },
      data: {
        formData:  dto.formData,
        draftData: dto.action === 'SAVE_DRAFT' ? dto.formData : app.draftData,
        draftSavedAt: dto.action === 'SAVE_DRAFT' ? new Date() : app.draftSavedAt,
        status:    dto.action === 'SUBMIT' ? 'SUBMITTED' : app.status,
        submittedAt: dto.action === 'SUBMIT' ? new Date() : app.submittedAt,
        submittedBy: dto.action === 'SUBMIT' ? actorId : app.submittedBy,
        priority:  dto.priority ?? app.priority,
        updatedAt: new Date(),
      },
    });

    return { id: updated.id, applicationNo: updated.applicationNo, status: updated.status, draftSavedAt: updated.draftSavedAt, validationResult };
  }

  // ── Submit (explicit submit endpoint) ─────────────────────────
  async submit(id: string, dto: SubmitApplicationDto, actorId: string, tenantId: string) {
    const app = await prisma.cooApplication.findFirst({
      where: { id, tenantId },
      include: { template: true },
    });
    if (!app) throw Object.assign(new Error('Application not found'), { statusCode: 404, code: 'APPLICATION_NOT_FOUND' });
    if (!['DRAFT', 'REWORK_REQUIRED'].includes(app.status)) {
      throw Object.assign(new Error(`Application in ${app.status} status cannot be submitted`), { statusCode: 422, code: 'INVALID_STATUS' });
    }

    const validationResult = formValidatorService.validate(
      dto.formData, app.template?.schema ?? {}, (app.template?.validationRules ?? []) as any[],
      'SUBMIT',
    );
    if (!validationResult.isValid) {
      throw Object.assign(new Error('Form validation failed'), { statusCode: 422, code: 'VALIDATION_FAILED', errors: validationResult.errors });
    }

    // Attach documents if any
    if (dto.documents?.length) {
      await prisma.applicationDocument.createMany({
        data: dto.documents.map(doc => ({
          applicationId: id,
          docType:    doc.type,
          fileKey:    doc.fileKey,
          fileName:   doc.fileKey.split('/').pop() ?? doc.fileKey,
          uploadedBy: actorId,
        })),
      });
    }

    const updated = await prisma.cooApplication.update({
      where: { id },
      data: {
        formData:            dto.formData,
        status:              'SUBMITTED',
        submittedAt:         new Date(),
        submittedBy:         actorId,
        signatoryId:         dto.signatoryId ?? null,   // P1-3: persist signatory
        declarationAccepted: dto.declarationAccepted,
        priority:            dto.priority,
      },
    });

    auditLog({ tenantId, userId: actorId, action: 'APPLICATION_SUBMITTED', resource: 'CooApplication', resourceId: id, metadata: { signatoryId: dto.signatoryId } });
    logger.info('COO application submitted', { applicationNo: app.applicationNo });

    // Module 4: emit event so workflow engine can auto-start
    orgEventBus.publish({ type: 'application.submitted', payload: { applicationId: id, tenantId } } as any);

    return { id: updated.id, applicationNo: updated.applicationNo, status: updated.status, submittedAt: updated.submittedAt };
  }

  // ── Save draft ────────────────────────────────────────────────
  async saveDraft(id: string, draftData: Record<string, any>, tenantId: string) {
    const app = await prisma.cooApplication.findFirst({ where: { id, tenantId } });
    if (!app) throw Object.assign(new Error('Application not found'), { statusCode: 404, code: 'APPLICATION_NOT_FOUND' });
    if (!['DRAFT', 'REWORK_REQUIRED'].includes(app.status)) {
      throw Object.assign(new Error('Cannot auto-save in current status'), { statusCode: 422, code: 'INVALID_STATUS' });
    }
    const updated = await prisma.cooApplication.update({
      where: { id },
      data: { draftData, draftSavedAt: new Date() },
    });
    return { draftSavedAt: updated.draftSavedAt };
  }

  // ── Cancel ────────────────────────────────────────────────────
  async cancel(id: string, reason: string, actorId: string, tenantId: string) {
    const app = await prisma.cooApplication.findFirst({ where: { id, tenantId } });
    if (!app) throw Object.assign(new Error('Application not found'), { statusCode: 404, code: 'APPLICATION_NOT_FOUND' });
    if (['ISSUED', 'CANCELLED'].includes(app.status)) {
      throw Object.assign(new Error(`Cannot cancel application in ${app.status} status`), { statusCode: 422, code: 'INVALID_STATUS' });
    }
    const updated = await prisma.cooApplication.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
    auditLog({ tenantId, userId: actorId, action: 'APPLICATION_CANCELLED', resource: 'CooApplication', resourceId: id, metadata: { reason } });
    return updated;
  }

  // ── Validate form data (preview) ──────────────────────────────
  async validateFormData(templateId: string, formData: Record<string, any>, tenantId: string) {
    const template = await prisma.formTemplate.findFirst({ where: { id: templateId, tenantId } });
    if (!template) throw Object.assign(new Error('Template not found'), { statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });

    const validationResult = formValidatorService.validate(
      formData, template.schema, template.validationRules as any[], 'SUBMIT',
    );

    const logicResult = conditionalLogicService.evaluate(template.schema, formData);

    return {
      ...validationResult,
      visibleFields:  Array.from(logicResult.visibleFields),
      requiredFields: Array.from(logicResult.requiredFields),
    };
  }

  // ── Private: membership gate ──────────────────────────────────
  private async getMembershipGate(orgId: string, tenantId: string) {
    const membership = await prisma.membership.findFirst({
      where: { orgId, tenantId, status: 'ACTIVE' },
      include: { tier: true },
    });
    if (!membership) throw Object.assign(new Error('Active membership required to file a COO application'), { statusCode: 403, code: 'MEMBERSHIP_REQUIRED' });

    // Check COO monthly limit
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth   = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    if (membership.tier.maxCooPerMonth !== null) {
      const usedThisMonth = await prisma.cooApplication.count({
        where: { orgId, tenantId, createdAt: { gte: startOfMonth, lt: endOfMonth }, status: { notIn: ['CANCELLED', 'DRAFT'] } },
      });
      if (usedThisMonth >= membership.tier.maxCooPerMonth) {
        throw Object.assign(
          new Error(`COO limit of ${membership.tier.maxCooPerMonth}/month reached`),
          { statusCode: 429, code: 'COO_LIMIT_EXCEEDED' },
        );
      }
    }
    return membership;
  }

  // ── Private: applicationNo generator — P1-4: APP-YYYY-{CC}-XXXXXX ─
  private async generateApplicationNo(tenantId: string, orgId?: string): Promise<string> {
    const year = new Date().getFullYear();

    // Look up the org's countryCode for the number prefix
    let cc = 'XX';
    if (orgId) {
      const org = await prisma.organization.findFirst({
        where: { id: orgId },
        select: { countryCode: true },
      });
      if (org?.countryCode) cc = org.countryCode.toUpperCase().slice(0, 2);
    }

    const prefix = `APP-${year}-${cc}-`;
    const count  = await prisma.cooApplication.count({
      where: { tenantId, applicationNo: { startsWith: `APP-${year}-${cc}-` } },
    });
    return `${prefix}${String(count + 1).padStart(6, '0')}`;
  }
}

export const applicationService = new ApplicationService();
