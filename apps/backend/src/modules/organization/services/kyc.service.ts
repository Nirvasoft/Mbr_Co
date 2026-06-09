import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { riskScoringService } from './risk-scoring.service';
import { orgEventBus } from '../../../common/events/org-event.bus';
import { documentVerifyService } from './document-verify.service';
import { sanctionsScreeningService } from './sanctions-screening.service';
import { KycSubmitDto, KycReviewDto } from '../dto/organization.dto';
import { OrgDocType } from '@prisma/client';
import { auditLog } from '../../../common/audit/audit.logger'; // §17.1

// ---- Myanmar + Standard KYC requirements matrix ----
interface DocRequirement {
  docType:     OrgDocType;
  required:    boolean;
  description: string;
}

const REQUIREMENTS_BY_COUNTRY: Record<string, DocRequirement[]> = {
  MM: [ // Myanmar
    { docType: 'DICA',         required: true,  description: 'DICA Company Registration Certificate' },
    { docType: 'MYCO',         required: true,  description: 'MyCO Online Registration Printout' },
    { docType: 'MOA',          required: true,  description: 'Memorandum of Association' },
    { docType: 'AOA',          required: false, description: 'Articles of Association' },
    { docType: 'PASSPORT_IC',  required: true,  description: 'Director/Authorized Signatory ID (NRC or Passport)' },
    { docType: 'BANKSTATEMENT',required: false, description: 'Bank Statement (last 3 months)' },
    { docType: 'TAX_COMPLIANCE',required: false, description: 'Tax Compliance Certificate (IRD)' },
    { docType: 'EXPORTLICENCE',required: false, description: 'Export License (if applicable)' },
  ],
  SG: [ // Singapore
    { docType: 'BIZREG',       required: true,  description: 'ACRA Business Registration / BizFile+' },
    { docType: 'MOA',          required: true,  description: 'Memorandum of Association' },
    { docType: 'AOA',          required: false, description: 'Articles of Association' },
    { docType: 'PASSPORT_IC',  required: true,  description: 'Director/Authorized Signatory NRIC or Passport' },
    { docType: 'BANKSTATEMENT',required: false, description: 'Bank Statement (last 3 months)' },
    { docType: 'EXPORTLICENCE',required: false, description: 'Export License (if applicable)' },
  ],
  DEFAULT: [
    { docType: 'BIZREG',       required: true,  description: 'Business Registration Certificate' },
    { docType: 'MOA',          required: true,  description: 'Memorandum of Association' },
    { docType: 'AOA',          required: false, description: 'Articles of Association' },
    { docType: 'PASSPORT_IC',  required: true,  description: 'Director/Authorized Signatory ID' },
    { docType: 'BANKSTATEMENT',required: false, description: 'Bank Statement (last 3 months)' },
    { docType: 'EXPORTLICENCE',required: false, description: 'Export License (if applicable)' },
  ],
};

export class KycService {

  getDocumentRequirements(countryCode: string, _orgType?: string): DocRequirement[] {
    return REQUIREMENTS_BY_COUNTRY[countryCode.toUpperCase()] || REQUIREMENTS_BY_COUNTRY.DEFAULT;
  }

  async getKycStatus(orgId: string) {
    const org = await prisma.organization.findUnique({
      where: { id: orgId },
      include: {
        kycRecords: { orderBy: { createdAt: 'desc' }, take: 1 },
        documents:  { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!org) throw new Error('Organization not found');

    const requirements = this.getDocumentRequirements(org.countryCode);
    const uploadedTypes = new Set(org.documents.map((d) => d.type));

    const checklist = requirements.map((req) => {
      const uploadedDoc = org.documents.find((d) => d.type === req.docType);
      return {
        ...req,
        status:     uploadedDoc ? (uploadedDoc.isVerified ? 'VERIFIED' : 'UPLOADED') : 'MISSING',
        document:   uploadedDoc || null,
      };
    });

    const requiredComplete = requirements
      .filter((r) => r.required)
      .every((r) => uploadedTypes.has(r.docType));

    return {
      kycRecord:        org.kycRecords[0] || null,
      checklist,
      requiredComplete,
      totalDocs:        org.documents.length,
      verifiedDocs:     org.documents.filter((d) => d.isVerified).length,
    };
  }

  async submitDocuments(orgId: string, dto: KycSubmitDto, uploadedBy: string) {
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) throw new Error('Organization not found');

    await prisma.$transaction(async (tx) => {
      for (const doc of dto.documents) {
        // Validate document before accepting
        const validation = await documentVerifyService.validateDocument({
          docType:   doc.docType as OrgDocType,
          mimeType:  doc.mimeType,
          sizeBytes: doc.sizeBytes,
          checksum:  doc.checksum,
          expiryDate: doc.expiryDate ? new Date(doc.expiryDate) : null,
        });

        if (!validation.isValid) {
          throw new Error(`Document validation failed for ${doc.docType}: ${validation.errors.join('; ')}`);
        }

        // Kick off async OCR extraction (don't block submit)
        documentVerifyService.extractOcrData({ fileKey: doc.fileKey, docType: doc.docType as OrgDocType, mimeType: doc.mimeType })
          .then(async (ocr) => {
            if (ocr.success && ocr.structuredData) {
              const latest = await prisma.orgDocument.findFirst({ where: { orgId, type: doc.docType as OrgDocType }, orderBy: { version: 'desc' } });
              if (latest) await prisma.orgDocument.update({ where: { id: latest.id }, data: { ocrData: ocr.structuredData as any } });
            }
          })
          .catch((e) => logger.error('OCR extraction failed', { orgId, docType: doc.docType, error: e?.message }));

        // Upsert: replace existing doc of same type
        const existing = await tx.orgDocument.findFirst({
          where: { orgId, type: doc.docType as OrgDocType },
          orderBy: { version: 'desc' },
        });

        await tx.orgDocument.create({
          data: {
            orgId,
            type:        doc.docType as OrgDocType,
            name:        doc.name,
            fileKey:     doc.fileKey,
            mimeType:    doc.mimeType,
            sizeBytes:   doc.sizeBytes,
            checksum:    doc.checksum,
            expiryDate:  doc.expiryDate,
            uploadedBy,
            version:     existing ? existing.version + 1 : 1,
          },
        });
      }

      // Move KYC to IN_REVIEW
      await tx.kycRecord.updateMany({
        where: { orgId, status: 'PENDING' },
        data:  { status: 'IN_REVIEW', updatedAt: new Date() },
      });

      // If no pending record, create new IN_REVIEW record
      const currentKyc = await tx.kycRecord.findFirst({
        where: { orgId },
        orderBy: { createdAt: 'desc' },
      });
      if (!currentKyc) {
        await tx.kycRecord.create({ data: { orgId, status: 'IN_REVIEW' } });
      }
    });

    // Run sanctions screening async (don't block submit)
    sanctionsScreeningService.screen({
      legalName:          org.legalName,
      tradeName:          org.tradeName ?? undefined,
      countryCode:        org.countryCode,
      registrationNumber: org.registrationNumber ?? undefined,
      uen:                org.uen ?? undefined,
    }).then(async (result) => {
      // Persist screening result to latest KYC record
      const latestKyc = await prisma.kycRecord.findFirst({ where: { orgId }, orderBy: { createdAt: 'desc' } });
      if (latestKyc) {
        await prisma.kycRecord.update({
          where: { id: latestKyc.id },
          data: { screeningResult: result as any },
        });
      }
      // If sanctions match found → emit warning event
      if (result.isMatch) {
        const topMatch = result.matches[0];
        orgEventBus.publish({
          type: 'watchlist.match',
          payload: { orgId, entryType: 'SANCTIONS', reason: topMatch.matchedName },
        });
      }
    }).catch((e) => logger.error('Sanctions screening failed', { orgId, error: e?.message }));

    orgEventBus.publish({
      type: 'kyc.submitted',
      payload: { orgId, tenantId: org.tenantId, docCount: dto.documents.length },
    });
    logger.info('KYC documents submitted', { orgId, docCount: dto.documents.length });
    return this.getKycStatus(orgId);
  }

  async approveKyc(orgId: string, actorId: string, dto: KycReviewDto) {
    const latestKyc = await prisma.kycRecord.findFirst({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
    });
    if (!latestKyc) throw new Error('No KYC record found');
    if (!['PENDING','IN_REVIEW'].includes(latestKyc.status)) {
      throw new Error(`KYC cannot be approved from status: ${latestKyc.status}`);
    }

    const org = await prisma.organization.findUnique({ where: { id: orgId } });

    await prisma.$transaction([
      prisma.kycRecord.update({
        where: { id: latestKyc.id },
        data: {
          status:      'APPROVED',
          reviewedBy:  actorId,
          reviewedAt:  new Date(),
          notes:       dto.notes,
          nextReviewAt: dto.nextReviewAt || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        },
      }),
      // Activate org
      prisma.organization.update({
        where: { id: orgId },
        data: { status: 'ACTIVE' },
      }),
      // Mark all docs as verified
      prisma.orgDocument.updateMany({
        where: { orgId, isVerified: false },
        data: { isVerified: true, verifiedAt: new Date(), verifiedBy: actorId },
      }),
    ]);

    // Recalculate risk after KYC approval
    riskScoringService.calculateAndPersist(orgId).catch(() => {});

    // §17.1 — audit KYC status change
    auditLog({ tenantId: org?.tenantId ?? '', userId: actorId, action: 'ORG_KYC_STATUS_CHANGE',
      entityType: 'Organization', entityId: orgId, metadata: { newStatus: 'APPROVED', notes: dto.notes } });

    orgEventBus.publish({
      type: 'kyc.approved',
      payload: { orgId, tenantId: org?.tenantId ?? '', actorId },
    });
    logger.info('KYC approved', { orgId, actorId });
    return this.getKycStatus(orgId);
  }

  async rejectKyc(orgId: string, actorId: string, reason: string) {
    const latestKyc = await prisma.kycRecord.findFirst({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
    });
    if (!latestKyc) throw new Error('No KYC record found');

    const org = await prisma.organization.findUnique({ where: { id: orgId } });

    await prisma.kycRecord.update({
      where: { id: latestKyc.id },
      data: {
        status:     'REJECTED',
        reviewedBy: actorId,
        reviewedAt: new Date(),
        notes:      reason,
      },
    });

    // §17.1 — audit KYC status change
    auditLog({ tenantId: org?.tenantId ?? '', userId: actorId, action: 'ORG_KYC_STATUS_CHANGE',
      entityType: 'Organization', entityId: orgId, metadata: { newStatus: 'REJECTED', reason } });

    orgEventBus.publish({
      type: 'kyc.rejected',
      payload: { orgId, tenantId: org?.tenantId ?? '', actorId, reason },
    });
    logger.info('KYC rejected', { orgId, actorId, reason });
    return this.getKycStatus(orgId);
  }

  /** Generate pre-signed upload URL (mocked for dev) */
  async generateUploadUrl(orgId: string, docType: string): Promise<{ uploadUrl: string; fileKey: string }> {
    const fileKey = `orgs/${orgId}/kyc/${docType}/${Date.now()}-${Math.random().toString(36).slice(2)}`;

    if (process.env.NODE_ENV === 'development') {
      return {
        uploadUrl: `http://localhost:9000/dev-bucket/${fileKey}?mock=true`,
        fileKey,
      };
    }

    // TODO: replace with real S3/MinIO pre-signed URL generation
    // const url = await s3.getSignedUrlPromise('putObject', { Bucket: process.env.S3_BUCKET, Key: fileKey, Expires: 300 });
    throw new Error('S3 not configured');
  }

  async listDocuments(orgId: string) {
    return prisma.orgDocument.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const kycService = new KycService();
