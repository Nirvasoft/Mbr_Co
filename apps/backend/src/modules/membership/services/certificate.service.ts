import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { RevokeCertificateDto } from '../dto/membership.dto';

// ============================================================
// Certificate Service — issue + revoke membership certificates
// ============================================================

/** Generate sequential certificate number: CERT-YYYY-NNNNNN */
async function generateCertNo(tenantId: string): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `CERT-${year}-`;
  const count  = await prisma.memberCertificate.count({
    where: { membership: { tenantId }, certificateNo: { startsWith: prefix } },
  });
  return `${prefix}${String(count + 1).padStart(6, '0')}`;
}

/**
 * Generate a stub QR code data URL.
 * In Phase 3, this will use a real QR library (e.g., qrcode npm package)
 * to produce a verifiable URL pointing to the public verification portal.
 */
function generateQrCodeStub(certNo: string, tenantId: string): string {
  // Encode the verification URL as a base64 data-URI placeholder
  const verifyUrl = `https://verify.coo-system.io/${tenantId}/cert/${certNo}`;
  const svgQr = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
    <rect width="120" height="120" fill="#fff"/>
    <rect x="10" y="10" width="30" height="30" fill="#000"/>
    <rect x="14" y="14" width="22" height="22" fill="#fff"/>
    <rect x="18" y="18" width="14" height="14" fill="#000"/>
    <rect x="80" y="10" width="30" height="30" fill="#000"/>
    <rect x="84" y="14" width="22" height="22" fill="#fff"/>
    <rect x="88" y="18" width="14" height="14" fill="#000"/>
    <rect x="10" y="80" width="30" height="30" fill="#000"/>
    <rect x="14" y="84" width="22" height="22" fill="#fff"/>
    <rect x="18" y="88" width="14" height="14" fill="#000"/>
    <text x="60" y="65" text-anchor="middle" font-size="6" fill="#333">${certNo}</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svgQr).toString('base64')}`;
}

class CertificateService {
  /** Issue a new membership certificate */
  async issue(membershipId: string, validFrom: Date, validTo: Date, tenantId: string) {
    // Revoke any existing active certificates
    await prisma.memberCertificate.updateMany({
      where: { membershipId, isRevoked: false },
      data: { isRevoked: true, revokedAt: new Date(), revokeReason: 'Superseded by new certificate' },
    });

    const certNo = await generateCertNo(tenantId);
    const qrCode = generateQrCodeStub(certNo, tenantId);

    const cert = await prisma.memberCertificate.create({
      data: {
        membershipId,
        certificateNo: certNo,
        validFrom,
        validTo,
        qrCode,
        // fileKey will be populated when PDF generation is added in Phase 3
      },
    });

    logger.info('Membership certificate issued', { certNo, membershipId, validFrom, validTo });
    return cert;
  }

  /** Get active certificate for a membership */
  async getActive(membershipId: string, tenantId: string) {
    const m = await prisma.membership.findFirst({ where: { id: membershipId, tenantId } });
    if (!m) throw Object.assign(new Error('Membership not found'), { statusCode: 404, code: 'MEMBERSHIP_NOT_FOUND' });

    const cert = await prisma.memberCertificate.findFirst({
      where: { membershipId, isRevoked: false },
      orderBy: { issuedAt: 'desc' },
    });
    if (!cert) throw Object.assign(new Error('No active certificate found'), { statusCode: 404, code: 'CERT_NOT_FOUND' });
    return cert;
  }

  /** Revoke a certificate */
  async revoke(membershipId: string, dto: RevokeCertificateDto, actorId: string, tenantId: string) {
    const m = await prisma.membership.findFirst({ where: { id: membershipId, tenantId } });
    if (!m) throw Object.assign(new Error('Membership not found'), { statusCode: 404, code: 'MEMBERSHIP_NOT_FOUND' });

    const cert = await prisma.memberCertificate.findFirst({
      where: { membershipId, isRevoked: false },
      orderBy: { issuedAt: 'desc' },
    });
    if (!cert) throw Object.assign(new Error('No active certificate to revoke'), { statusCode: 404, code: 'CERT_NOT_FOUND' });

    const updated = await prisma.memberCertificate.update({
      where: { id: cert.id },
      data: { isRevoked: true, revokedAt: new Date(), revokedBy: actorId, revokeReason: dto.reason },
    });

    logger.info('Certificate revoked', { certNo: cert.certificateNo, membershipId, actorId });
    return updated;
  }

  /** Download certificate — returns metadata (PDF stub for Phase 3) */
  async download(membershipId: string, tenantId: string) {
    const cert = await this.getActive(membershipId, tenantId);
    return {
      certificateNo: cert.certificateNo,
      qrCode:        cert.qrCode,
      validFrom:     cert.validFrom,
      validTo:       cert.validTo,
      // In Phase 3: presigned S3 URL for PDF download
      downloadUrl:   cert.fileKey ? `/files/${cert.fileKey}` : null,
      message:       'PDF generation available in Phase 3',
    };
  }
  /** Revoke ALL active certificates for a membership (used on tier upgrade) */
  async revokeAll(membershipId: string, reason: string, actorId: string) {
    const result = await prisma.memberCertificate.updateMany({
      where: { membershipId, isRevoked: false },
      data: { isRevoked: true, revokedAt: new Date(), revokedBy: actorId, revokeReason: reason },
    });
    logger.info(`Revoked ${result.count} certificate(s) for membership`, { membershipId, reason });
    return result;
  }
}

export const certificateService = new CertificateService();
