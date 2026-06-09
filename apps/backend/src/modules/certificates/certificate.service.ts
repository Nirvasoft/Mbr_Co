import crypto from 'crypto';
import QRCode from 'qrcode';
import { prisma } from '../../common/prisma/prisma.service';
import { logger } from '../../common/utils/logger';
import { auditLog } from '../../common/audit/audit.logger';
import { storageService } from '../dms/services/storage.service';
import { serialNumberService } from './services/serial-number.service';
import { pdfGeneratorService, PdfGeneratorService, WatermarkConfig } from './services/pdf-generator.service';
import { templateService } from './services/template.service';

// ============================================================
// Certificate Service — COO Generation Pipeline
// ============================================================

function buildQrPayload(certNo: string, app: any): string {
  const fd = app.formData ?? {};
  const hash = crypto
    .createHash('sha256')
    .update(certNo + app.id)
    .digest('hex')
    .slice(0, 12);

  return JSON.stringify({
    v:  1,
    c:  certNo,
    t:  app.cooType,
    o:  fd.origin_country      ?? fd.country_of_origin  ?? '',
    d:  fd.destination_country ?? fd.destination        ?? '',
    dt: fd.shipment_date       ?? fd.date_of_shipment   ?? '',
    h:  hash,
  });
}

// G3: public verify portal URL — configurable via env
function verifyUrl(certNo: string): string {
  const base = process.env.VERIFY_BASE_URL ?? '/api/v1/certificates/verify';
  return `${base}/${certNo}`;
}

async function getTenantName(tenantId: string): Promise<string> {
  const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
  return t?.name ?? 'Issuing Authority';
}

async function getTenantCode(tenantId: string): Promise<string> {
  const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { code: true } });
  return (t?.code ?? 'default').toLowerCase();
}

class CertificateService {

  // ── GENERATE ──────────────────────────────────────────────────
  async generate(applicationId: string, tenantId: string, userId: string) {
    // 1. Fetch application with org
    const app = await prisma.cooApplication.findFirst({
      where:   { id: applicationId, tenantId },
      include: { organization: { select: { legalName: true } } },
    });
    if (!app) throw Object.assign(new Error('Application not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (app.status !== 'APPROVED' && app.status !== 'ISSUED') {
      throw Object.assign(new Error('Application must be APPROVED to generate a certificate'), { statusCode: 422, code: 'INVALID_STATUS' });
    }

    // Check for existing active certificate (isLatest=true and not revoked)
    const existing = await prisma.cooCertificate.findFirst({
      where: { applicationId, isLatest: true, isRevoked: false },
    });
    if (existing) {
      throw Object.assign(new Error('Certificate already exists for this application'), { statusCode: 409, code: 'ALREADY_EXISTS' });
    }

    const issuerName = await getTenantName(tenantId);
    const tenantCode = await getTenantCode(tenantId);

    // 2. Get or create default template
    const template = await templateService.getOrCreateDefault(tenantId, app.cooType, issuerName);

    // 3. Generate serial numbers
    const { certificateNo, serialNo } = await serialNumberService.generate(app.cooType, tenantId);

    // 4. Build QR payload
    const qrPayload = buildQrPayload(certificateNo, app);
    const qrBuffer  = await QRCode.toBuffer(qrPayload, {
      width: 120, errorCorrectionLevel: 'H', margin: 1,
    });

    // 5. Build field data and generate PDF
    const qrConfig = (template.qrConfig as any) ?? undefined;
    const fieldData = PdfGeneratorService.mapFormData(
      { ...app, organization: app.organization },
      certificateNo,
      serialNo,
      issuerName,
      qrConfig,
    );
    fieldData.qrCodeData = qrPayload;  // full payload in QR

    const pdfBuffer = await pdfGeneratorService.generate(fieldData);

    // 6a. Apply watermark if configured in template (G1)
    const watermarkCfg = (template.watermarkConfig as WatermarkConfig | null);
    const finalPdf = watermarkCfg
      ? await PdfGeneratorService.addWatermark(pdfBuffer, watermarkCfg)
      : pdfBuffer;

    // 7. Store PDF and QR image
    const fileKey    = `${tenantCode}/certs/${new Date().getFullYear()}/${certificateNo}.pdf`;
    const qrKey      = `${tenantCode}/certs/qr/${certificateNo}.png`;

    await storageService.upload(finalPdf, fileKey, 'application/pdf');   // G1: finalPdf = watermarked if configured
    await storageService.upload(qrBuffer,  qrKey,   'image/png');


    // 7. Create certificate record
    const cert = await prisma.cooCertificate.create({
      data: {
        tenantId,
        applicationId,
        templateId:   template.id,
        certificateNo,
        serialNo,
        status:       'ISSUED',
        issuedBy:     userId,
        validFrom:    new Date(),
        fileKey,
        qrCodeData:   qrPayload,
        qrCodeKey:    qrKey,
        isLatest:     true,
      },
    });

    // 8. Update application status to ISSUED
    await prisma.cooApplication.update({
      where: { id: applicationId },
      data:  { status: 'ISSUED' },
    });

    auditLog({
      tenantId, userId,
      action:     'CERTIFICATE_GENERATED',
      resource:   'CooCertificate',
      resourceId: cert.id,
      metadata:   { certificateNo, serialNo, cooType: app.cooType },
    });

    // §17.1 G4 — COO_ISSUED is the spec's business-level event (distinct from CERTIFICATE_GENERATED)
    auditLog({
      tenantId, userId,
      action:     'COO_ISSUED',
      resource:   'CooApplication',
      resourceId: applicationId,
      metadata:   { certificateId: cert.id, certificateNo, cooType: app.cooType },
    });

    logger.info('Certificate generated', { id: cert.id, certificateNo, applicationId });

    return {
      ...cert,
      downloadUrl: `/api/v1/certificates/${cert.id}/download`,
      qrCodeUrl:   `/api/v1/certificates/${cert.id}/qr`,
      verifyUrl:   verifyUrl(certificateNo),   // G3: env-configurable URL
    };
  }

  // ── LIST ──────────────────────────────────────────────────────
  async list(tenantId: string, params: { page?: number; limit?: number; status?: string }) {
    const page  = params.page  ?? 1;
    const limit = Math.min(params.limit ?? 20, 100);
    const skip  = (page - 1) * limit;

    const where: any = { tenantId, ...(params.status ? { status: params.status } : {}) };

    const [total, items] = await Promise.all([
      prisma.cooCertificate.count({ where }),
      prisma.cooCertificate.findMany({
        where,
        orderBy: { issuedAt: 'desc' },
        skip, take: limit,
        include: { application: { select: { applicationNo: true, cooType: true, orgId: true } } },
      }),
    ]);

    return { total, page, limit, totalPages: Math.ceil(total / limit), items };
  }

  // ── GET BY ID ─────────────────────────────────────────────────
  async getById(id: string, tenantId: string) {
    const cert = await prisma.cooCertificate.findFirst({
      where: { id, tenantId },
      include: {
        application: { select: { applicationNo: true, cooType: true, formData: true } },
        template:    { select: { id: true, name: true, cooType: true } },
      },
    });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return {
      ...cert,
      downloadUrl: `/api/v1/certificates/${cert.id}/download`,
      qrCodeUrl:   `/api/v1/certificates/${cert.id}/qr`,
      verifyUrl:   verifyUrl(cert.certificateNo),   // G3
    };
  }

  // ── DOWNLOAD (stream PDF) ─────────────────────────────────────
  async download(id: string, tenantId: string, userId: string) {
    const cert = await prisma.cooCertificate.findFirst({
      where: { id, tenantId },
      select: { fileKey: true, certificateNo: true },
    });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });

    await prisma.cooCertificate.update({
      where: { id },
      data:  { downloadCount: { increment: 1 } },
    });

    auditLog({ tenantId, userId, action: 'CERTIFICATE_DOWNLOAD', resource: 'CooCertificate', resourceId: id, metadata: { certificateNo: cert.certificateNo } });

    return {
      stream:       storageService.getStream(cert.fileKey),
      fileName:     `${cert.certificateNo}.pdf`,
    };
  }

  // ── GET QR ────────────────────────────────────────────────────
  async getQrCode(id: string, tenantId: string) {
    const cert = await prisma.cooCertificate.findFirst({
      where: { id, tenantId },
      select: { qrCodeKey: true, certificateNo: true },
    });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return {
      stream:   storageService.getStream(cert.qrCodeKey),
      fileName: `${cert.certificateNo}-qr.png`,
    };
  }

  // ── VERIFY (public) — G4: accepts method param ───────────────
  async verify(certNo: string, ip: string, userAgent?: string, method: string = 'CERT_NO_LOOKUP') {
    // Validate method is a known VerifyMethod enum value
    const VALID_METHODS = ['QR_SCAN', 'CERT_NO_LOOKUP', 'API'];
    if (!VALID_METHODS.includes(method)) method = 'CERT_NO_LOOKUP';
    const cert = await prisma.cooCertificate.findUnique({
      where:   { certificateNo: certNo },
      include: { application: { include: { organization: { select: { legalName: true } } } } },
    });

    let result: string;
    let resultDetail: any = null;

    if (!cert) {
      result = 'NOT_FOUND';
    } else if (cert.isRevoked) {
      result = 'REVOKED';
      resultDetail = { revokedAt: cert.revokedAt, reason: cert.revokeReason };
    } else if (cert.validTo && new Date() > cert.validTo) {
      result = 'EXPIRED';
    } else {
      result = 'VALID';
    }

    // Record verification
    await prisma.certVerification.create({
      data: {
        certificateId: cert?.id ?? null,
        certificateNo: certNo,
        verifierIp:    ip,
        verifierAgent: userAgent ?? null,
        method:        method as any,
        result:        result as any,
        resultDetail,
      },
    });

    if (cert) {
      await prisma.cooCertificate.update({
        where: { id: cert.id },
        data:  { verificationCount: { increment: 1 } },
      });
    }

    const fd = cert?.application?.formData as any ?? {};
    return {
      certificateNo: certNo,
      result,
      cooType:       cert?.application?.cooType,
      issuer:        cert?.application?.organization?.legalName,
      issuedAt:      cert?.issuedAt,
      validFrom:     cert?.validFrom,
      validTo:       cert?.validTo,
      exporter:      fd.exporter_name    ?? fd.seller_name,
      consignee:     fd.consignee_name   ?? fd.buyer_name,
      originCountry: fd.origin_country   ?? fd.country_of_origin,
      destinationCountry: fd.destination_country ?? fd.destination,
      goods:         Array.isArray(fd.goods) ? fd.goods : [],
      verifiedAt:    new Date().toISOString(),
      resultDetail,
    };
  }

  // ── REVOKE ────────────────────────────────────────────────────
  async revoke(id: string, tenantId: string, userId: string, reason: string) {
    const cert = await prisma.cooCertificate.findFirst({ where: { id, tenantId } });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (cert.isRevoked) throw Object.assign(new Error('Certificate already revoked'), { statusCode: 409, code: 'ALREADY_REVOKED' });

    const updated = await prisma.cooCertificate.update({
      where: { id },
      data:  { isRevoked: true, revokedAt: new Date(), revokedBy: userId, revokeReason: reason, status: 'REVOKED' },
    });

    auditLog({ tenantId, userId, action: 'CERTIFICATE_REVOKED', resource: 'CooCertificate', resourceId: id, metadata: { reason } });
    logger.info('Certificate revoked', { id, reason });
    return updated;
  }

  // ── AMEND (G2: proper applicationId reuse) ───────────────────
  async amend(id: string, tenantId: string, userId: string, reason: string) {
    const original = await prisma.cooCertificate.findFirst({ where: { id, tenantId } });
    if (!original) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (original.isRevoked) throw Object.assign(new Error('Cannot amend a revoked certificate'), { statusCode: 409, code: 'REVOKED' });

    const issuerName = await getTenantName(tenantId);
    const tenantCode = await getTenantCode(tenantId);

    // Fetch the original application
    const app = await prisma.cooApplication.findFirst({
      where:   { id: original.applicationId },
      include: { organization: { select: { legalName: true } } },
    });
    if (!app) throw Object.assign(new Error('Application not found'), { statusCode: 404, code: 'NOT_FOUND' });

    // Get template (use same template as original)
    const template = await templateService.getOrCreateDefault(tenantId, app.cooType, issuerName);

    // Generate new serial numbers for the amendment
    const { certificateNo, serialNo } = await serialNumberService.generate(app.cooType, tenantId);

    // Build amendment PDF
    const qrPayload = buildQrPayload(certificateNo, app);
    const qrBuffer  = await QRCode.toBuffer(qrPayload, { width: 120, errorCorrectionLevel: 'H' });
    const fieldData = PdfGeneratorService.mapFormData(app, certificateNo, serialNo, issuerName);
    fieldData.qrCodeData = qrPayload;
    const pdfBuffer = await pdfGeneratorService.generate(fieldData);

    const fileKey = `${tenantCode}/certs/${new Date().getFullYear()}/${certificateNo}.pdf`;
    const qrKey   = `${tenantCode}/certs/qr/${certificateNo}.png`;
    await storageService.upload(pdfBuffer, fileKey, 'application/pdf');
    await storageService.upload(qrBuffer,  qrKey,   'image/png');

    // Atomically: mark original as no longer latest + create amended cert
    await prisma.$transaction([
      // Mark original as superseded
      prisma.cooCertificate.update({
        where: { id },
        data:  { isAmended: true, isLatest: false, status: 'AMENDED' },
      }),
      // Create new amendment — same applicationId (no @unique constraint any more)
      prisma.cooCertificate.create({
        data: {
          tenantId,
          applicationId:   original.applicationId,  // real FK — no hack needed
          templateId:      template.id,
          certificateNo,
          serialNo,
          status:          'ISSUED',
          issuedBy:        userId,
          validFrom:       new Date(),
          fileKey,
          qrCodeData:      qrPayload,
          qrCodeKey:       qrKey,
          isLatest:        true,
          isAmended:       false,
          amendmentOf:     original.id,
          amendmentReason: reason,
        },
      }),
    ]);

    const amended = await prisma.cooCertificate.findUnique({ where: { certificateNo } });

    auditLog({ tenantId, userId, action: 'CERTIFICATE_AMENDED', resource: 'CooCertificate', resourceId: amended!.id, metadata: { originalId: id, reason, newCertNo: certificateNo } });
    logger.info('Certificate amended', { originalId: id, newId: amended!.id, certificateNo });
    return amended;
  }

  // ── PRINT JOBS ────────────────────────────────────────────────
  async createPrintJob(certId: string, tenantId: string, userId: string, dto: { copies?: number; purpose?: string }) {
    const cert = await prisma.cooCertificate.findFirst({ where: { id: certId, tenantId } });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });

    const job = await prisma.printJob.create({
      data: {
        certificateId: certId,
        requestedBy:   userId,
        copies:        dto.copies  ?? 1,
        purpose:       dto.purpose ?? null,
      },
    });

    await prisma.cooCertificate.update({ where: { id: certId }, data: { printCount: { increment: dto.copies ?? 1 } } });
    return job;
  }

  // G5: Update print job status ───────────────────────────────────
  async updatePrintJobStatus(
    jobId:    string,
    tenantId: string,
    status:   'QUEUED' | 'PRINTING' | 'DONE' | 'FAILED',
  ) {
    // Verify the job belongs to a cert owned by this tenant
    const job = await prisma.printJob.findFirst({
      where: { id: jobId },
      include: { certificate: { select: { tenantId: true } } },
    });
    if (!job || job.certificate.tenantId !== tenantId) {
      throw Object.assign(new Error('Print job not found'), { statusCode: 404, code: 'NOT_FOUND' });
    }

    return prisma.printJob.update({
      where: { id: jobId },
      data:  {
        status,
        printedAt: status === 'DONE' ? new Date() : undefined,
      },
    });
  }

  async listPrintJobs(certId: string, tenantId: string) {
    const cert = await prisma.cooCertificate.findFirst({ where: { id: certId, tenantId }, select: { id: true } });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });

    return prisma.printJob.findMany({
      where:   { certificateId: certId },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ── VERIFICATION HISTORY ──────────────────────────────────────
  async getVerifications(id: string, tenantId: string) {
    const cert = await prisma.cooCertificate.findFirst({ where: { id, tenantId }, select: { id: true } });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });

    return prisma.certVerification.findMany({
      where:   { certificateId: id },
      orderBy: { verifiedAt: 'desc' },
      take:    50,
    });
  }
}

export const certificateService = new CertificateService();
