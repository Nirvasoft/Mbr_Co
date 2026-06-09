import { prisma } from '../../common/prisma/prisma.service';
import {
  VerifyMethod,
  VerifyResult,
  FraudAlertType,
  AlertSeverity,
  AlertStatus,
} from '@prisma/client';

// ============================================================
// Types
// ============================================================

export interface VerifyResponse {
  result: VerifyResult;
  certificate?: CertificateSummary;
  revokedAt?: string;
  revokeReason?: string;
  replacedBy?: string;
  verificationId: string;
  timestamp: string;
  warningMessages: string[];
}

interface CertificateSummary {
  certificateNo: string;
  cooType: string;
  status: string;
  issuedBy?: string;
  issuedDate?: string;
  exporter?: { name: string; country: string; uen?: string };
  consignee?: { name: string; country: string };
  goods?: GoodsItem[];
  shipmentDate?: string;
  transport?: string;
  invoiceNo?: string;
}

interface GoodsItem {
  itemNo: number;
  hsCode?: string;
  description?: string;
  quantity?: string;
  originCriterion?: string;
}

export interface FraudReportBody {
  certificateNo?: string;
  reporterEmail?: string;
  reportType: string;
  description: string;
  evidenceFiles?: string[];
}

export interface FraudAlertFilter {
  status?: AlertStatus;
  severity?: AlertSeverity;
  alertType?: FraudAlertType;
  page?: number;
  limit?: number;
}

// ============================================================
// High-frequency scan threshold
// ============================================================
const SCAN_WINDOW_HOURS = 1;
const SCAN_THRESHOLD = 20;

// ============================================================
// Helpers
// ============================================================

function cooTypeLabel(cooType: string): string {
  const labels: Record<string, string> = {
    FORM_D: 'Form D – ASEAN Preferential',
    FORM_E: 'Form E – ASEAN-China',
    FORM_AK: 'Form AK – ASEAN-Korea',
    RCEP_COO: 'RCEP Certificate of Origin',
    NON_PREFERENTIAL: 'Non-Preferential COO',
    CHAMBER_CERT: 'Chamber of Commerce Certificate',
    BACK_TO_BACK: 'Back-to-Back COO',
    MOVEMENT_CERT: 'Movement Certificate',
  };
  return labels[cooType] ?? cooType;
}

// ============================================================
// Core verify logic (shared by cert-no and QR endpoints)
// ============================================================

async function performVerification(
  certificateNo: string,
  ipAddress: string,
  userAgent: string | undefined,
  method: VerifyMethod,
): Promise<VerifyResponse> {
  const timestamp = new Date().toISOString();

  // 1. Look up the certificate (include application for cooType + org data)
  const cert = await prisma.cooCertificate.findFirst({
    where: { certificateNo },
    include: {
      application: {
        include: {
          organization: true,
        },
      },
    },
  });

  let result: VerifyResult;
  let verifyResult: VerifyResponse;
  const fraudFlags: string[] = [];
  let isSuspicious = false;

  if (!cert) {
    result = VerifyResult.NOT_FOUND;
    verifyResult = {
      result,
      verificationId: '',
      timestamp,
      warningMessages: ['Certificate not found in registry.'],
    };
  } else if (cert.isRevoked || cert.revokedAt) {
    result = VerifyResult.REVOKED;
    fraudFlags.push('REVOKED_IN_USE');

    // GAP-2 fix: resolve amendmentOf (UUID) → replacedBy (certificate number)
    let replacedByCertNo: string | undefined;
    if (cert.amendmentOf) {
      const replacingCert = await prisma.cooCertificate.findUnique({
        where: { id: cert.amendmentOf },
        select: { certificateNo: true },
      });
      replacedByCertNo = replacingCert?.certificateNo;
    }

    verifyResult = {
      result,
      // GAP-1 fix: cooType lives on application, not certificate
      certificate: { certificateNo: cert.certificateNo, cooType: cooTypeLabel(cert.application?.cooType ?? ''), status: 'REVOKED' },
      revokedAt: cert.revokedAt?.toISOString(),
      revokeReason: cert.revokeReason ?? undefined,
      replacedBy: replacedByCertNo,
      verificationId: '',
      timestamp,
      warningMessages: ['This certificate has been revoked.'],
    };
  } else {
    result = VerifyResult.VALID;
    const app = cert.application;
    const org = app?.organization;

    // Build goods array from application formData
    const goods: GoodsItem[] = [];
    if (app?.formData) {
      const fd = app.formData as Record<string, any>;
      const rawGoods = fd.goods ?? fd.goodsItems ?? fd.items ?? [];
      (Array.isArray(rawGoods) ? rawGoods : []).forEach((g: any, idx: number) => {
        goods.push({
          itemNo: idx + 1,
          hsCode: g.hsCode ?? g.hs_code,
          description: g.description,
          quantity: g.quantity ? `${g.quantity} ${g.unit ?? ''}`.trim() : undefined,
          originCriterion: g.originCriterion ?? g.origin_criterion,
        });
      });
    }

    verifyResult = {
      result,
      certificate: {
        certificateNo: cert.certificateNo,
        // GAP-1 fix: cooType lives on CooApplication, not CooCertificate
        cooType: cooTypeLabel(cert.application?.cooType ?? ''),
        status: cert.status ?? 'ISSUED',
        issuedBy: cert.issuedBy ?? org?.legalName ?? undefined,
        issuedDate: cert.issuedAt?.toISOString().split('T')[0],
        exporter: org
          ? { name: org.legalName, country: org.countryCode, uen: org.uen ?? undefined }
          : undefined,
        consignee: app?.formData
          ? (() => {
              const fd = app.formData as Record<string, any>;
              const c = fd.consignee ?? fd.importerInfo ?? {};
              return c.name ? { name: c.name, country: c.country ?? c.countryCode ?? '' } : undefined;
            })()
          : undefined,
        goods,
        shipmentDate: (() => {
          const fd = (app?.formData ?? {}) as Record<string, any>;
          return fd.shipmentDate ?? fd.etd ?? undefined;
        })(),
        transport: (() => {
          const fd = (app?.formData ?? {}) as Record<string, any>;
          return fd.transportMode ?? fd.transport ?? undefined;
        })(),
        invoiceNo: (() => {
          const fd = (app?.formData ?? {}) as Record<string, any>;
          return fd.invoiceNo ?? fd.commercialInvoiceNo ?? undefined;
        })(),
      },
      verificationId: '',
      timestamp,
      warningMessages: [],
    };
  }

  // 2. High-frequency scan detection
  const windowStart = new Date(Date.now() - SCAN_WINDOW_HOURS * 60 * 60 * 1000);
  const recentCount = await prisma.publicVerificationLog.count({
    where: {
      ipAddress,
      verifiedAt: { gte: windowStart },
    },
  });
  if (recentCount >= SCAN_THRESHOLD) {
    isSuspicious = true;
    fraudFlags.push('HIGH_FREQUENCY_SCAN');
    verifyResult.warningMessages.push('Unusual verification frequency detected from this source.');
  }

  // 3. Write PublicVerificationLog
  const log = await prisma.publicVerificationLog.create({
    data: {
      certificateNo,
      certificateId: cert?.id ?? null,
      ipAddress,
      userAgent: userAgent ?? null,
      method,
      result,
      isSuspicious,
      fraudFlags,
    },
  });

  verifyResult.verificationId = log.id;

  // GAP-3 fix: also write to CertVerification (existing model) and increment verificationCount
  // so that the admin Certificate Detail page shows public verification history correctly.
  if (cert) {
    await Promise.all([
      prisma.cooCertificate.update({
        where: { id: cert.id },
        data: { verificationCount: { increment: 1 } },
      }),
      prisma.certVerification.create({
        data: {
          certificateId: cert.id,
          certificateNo,
          verifierIp: ipAddress,
          verifierAgent: userAgent ?? null,
          method,
          result,
          resultDetail: { isSuspicious, fraudFlags, verificationLogId: log.id },
          isPublic: true,
        },
      }),
    ]);
  }

  // 4. Auto-create FraudAlert for high-frequency scans (first hit only, not every request)
  if (isSuspicious && recentCount === SCAN_THRESHOLD) {
    // Only create alert on the threshold-hitting request
    // Determine tenantId from cert or use 'SYSTEM'
    const tenantId = cert?.tenantId ?? 'SYSTEM';
    await prisma.fraudAlert.create({
      data: {
        tenantId,
        certificateNo: certificateNo || null,
        alertType: FraudAlertType.HIGH_FREQUENCY_SCAN,
        severity: AlertSeverity.MEDIUM,
        description: `High-frequency scan detected: IP ${ipAddress} has made ${recentCount + 1} verification requests in the last ${SCAN_WINDOW_HOURS}h.`,
        evidenceData: { ipAddress, recentCount: recentCount + 1, certificateNo },
        status: AlertStatus.OPEN,
      },
    });
  }

  return verifyResult;
}

// ============================================================
// Public Verify Service
// ============================================================

export const publicVerifyService = {
  // --- GET /verify/:certificateNo ---
  async verifyByCertNo(
    certificateNo: string,
    ipAddress: string,
    userAgent: string | undefined,
  ): Promise<VerifyResponse> {
    return performVerification(certificateNo, ipAddress, userAgent, VerifyMethod.CERT_NO_LOOKUP);
  },

  // --- POST /verify/qr-scan ---
  async verifyByQrPayload(
    qrPayload: string,
    ipAddress: string,
    userAgent: string | undefined,
  ): Promise<VerifyResponse> {
    let certificateNo: string;
    try {
      const parsed = JSON.parse(qrPayload);
      // Support spec format: { v: 1, c: "SG-FORM-D-2024-001234", ... }
      certificateNo = parsed.c ?? parsed.certificateNo ?? parsed.cert ?? parsed.certNo;
      if (!certificateNo) throw new Error('Missing cert no in QR payload');
    } catch (e) {
      // Fallback: treat raw string as certificate number
      certificateNo = qrPayload.trim();
    }
    return performVerification(certificateNo, ipAddress, userAgent, VerifyMethod.QR_SCAN);
  },

  // --- POST /fraud-report ---
  async submitFraudReport(
    body: FraudReportBody,
    ipAddress: string,
    tenantIdOverride?: string,
  ): Promise<{ fraudAlertId: string; message: string }> {
    // GAP-9 fix: derive tenantId from the reported certificate so the alert
    // lands in the correct tenant's admin fraud-alert list.
    let tenantId = tenantIdOverride ?? 'PUBLIC';
    if (!tenantIdOverride && body.certificateNo) {
      const certRecord = await prisma.cooCertificate.findFirst({
        where: { certificateNo: body.certificateNo },
        select: { tenantId: true },
      });
      if (certRecord?.tenantId) tenantId = certRecord.tenantId;
    }
    const typeMap: Record<string, FraudAlertType> = {
      SUSPECTED_FORGERY: FraudAlertType.TAMPERED_DATA,
      DUPLICATE_CLAIM: FraudAlertType.DUPLICATE_CLAIM,
      INVALID_QR: FraudAlertType.INVALID_QR,
      REVOKED_IN_USE: FraudAlertType.REVOKED_IN_USE,
      HIGH_FREQUENCY: FraudAlertType.HIGH_FREQUENCY_SCAN,
    };
    const alertType = typeMap[body.reportType] ?? FraudAlertType.TAMPERED_DATA;

    const alert = await prisma.fraudAlert.create({
      data: {
        tenantId,
        certificateNo: body.certificateNo ?? null,
        alertType,
        severity: AlertSeverity.MEDIUM,
        description: body.description,
        evidenceData: {
          reporterEmail: body.reporterEmail ?? null,
          evidenceFiles: body.evidenceFiles ?? [],
          reportType: body.reportType,
          sourceIp: ipAddress,
        },
        status: AlertStatus.OPEN,
      },
    });

    return {
      fraudAlertId: alert.id,
      message: 'Fraud report received. Our team will investigate within 2 business days.',
    };
  },

  // --- GET /fraud-alerts (admin) ---
  async listFraudAlerts(
    tenantId: string,
    filters: FraudAlertFilter = {},
  ) {
    const { status, severity, alertType, page = 1, limit = 20 } = filters;
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (status) where.status = status;
    if (severity) where.severity = severity;
    if (alertType) where.alertType = alertType;

    const [items, total] = await Promise.all([
      prisma.fraudAlert.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.fraudAlert.count({ where }),
    ]);

    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  },

  // --- GET /fraud-alerts/:id (admin) ---
  async getFraudAlertById(id: string, tenantId: string) {
    const alert = await prisma.fraudAlert.findFirst({ where: { id, tenantId } });
    if (!alert) {
      const err: any = new Error('Fraud alert not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    return alert;
  },

  // --- PATCH /fraud-alerts/:id (admin) ---
  async updateFraudAlert(
    id: string,
    tenantId: string,
    investigatedBy: string,
    body: { status?: AlertStatus; resolution?: string },
  ) {
    await publicVerifyService.getFraudAlertById(id, tenantId);
    const updateData: any = {};
    if (body.status) updateData.status = body.status;
    if (body.resolution) updateData.resolution = body.resolution;
    if (body.status === AlertStatus.RESOLVED || body.status === AlertStatus.DISMISSED) {
      updateData.resolvedAt = new Date();
    }
    updateData.investigatedBy = investigatedBy;

    return prisma.fraudAlert.update({ where: { id }, data: updateData });
  },

  // --- Verification stats for admin dashboard widget ---
  async getVerificationStats(tenantId: string) {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [total24h, suspicious24h, openAlerts, alertsByType] = await Promise.all([
      prisma.publicVerificationLog.count({ where: { verifiedAt: { gte: since24h } } }),
      prisma.publicVerificationLog.count({ where: { verifiedAt: { gte: since24h }, isSuspicious: true } }),
      prisma.fraudAlert.count({ where: { tenantId, status: AlertStatus.OPEN } }),
      prisma.fraudAlert.groupBy({
        by: ['alertType'],
        where: { tenantId, createdAt: { gte: since7d } },
        _count: true,
      }),
    ]);

    return {
      verifications24h: total24h,
      suspicious24h,
      openFraudAlerts: openAlerts,
      alertsByType: alertsByType.map((a) => ({ type: a.alertType, count: a._count })),
    };
  },
};
