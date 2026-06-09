import crypto from 'crypto';
import { prisma } from '../../common/prisma/prisma.service';
import { logger } from '../../common/utils/logger';
import { auditLog } from '../../common/audit/audit.logger';
import { storageService } from '../dms/services/storage.service';
import { signingKeyService } from './signing-key.service';
import { pdfSignerService } from './pdf-signer.service';
import { timestampService } from './timestamp.service';

// ============================================================
// Digital Signature Service — Module 8 orchestrator
// sign() → verify() → list/revoke keys
// ============================================================

class DigitalSignatureService {

  // ── SIGN a COO certificate PDF ───────────────────────────────────
  async signCertificate(certId: string, tenantId: string, userId: string): Promise<any> {
    // 1. Load certificate record
    const cert = await prisma.cooCertificate.findFirst({
      where:   { id: certId, tenantId },
      include: { application: { include: { organization: { select: { legalName: true } } } } },
    });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (cert.isRevoked) throw Object.assign(new Error('Cannot sign a revoked certificate'), { statusCode: 422, code: 'REVOKED' });
    if (cert.digitalSignatureId) throw Object.assign(new Error('Certificate already signed'), { statusCode: 409, code: 'ALREADY_SIGNED' });

    // 2. Get tenant signing key (auto-create self-signed if missing)
    const issuerName = cert.application?.organization?.legalName ?? 'Issuing Authority';
    const signingKey = await signingKeyService.getOrCreateDefault(tenantId, issuerName);

    // 3. Load unsigned PDF from storage
    const pdfStream  = storageService.getStream(cert.fileKey);
    const pdfBuffer  = await streamToBuffer(pdfStream);

    // 4. Sign the PDF
    const { signedPdfBuffer, signatureValue, signatureHash, algorithm } =
      await pdfSignerService.sign(pdfBuffer, signingKey);

    // 5. Get RFC 3161 timestamp token
    const tsResult = await timestampService.getToken(signatureHash);

    // 6. Store signed PDF
    const signedKey = cert.fileKey.replace('.pdf', '-signed.pdf');
    await storageService.upload(signedPdfBuffer, signedKey, 'application/pdf');

    // 7. Record DigitalSignature
    const tenantName    = issuerName;
    const entityType    = 'COO_CERTIFICATE';
    const sigRecord = await prisma.digitalSignature.create({
      data: {
        tenantId,
        entityType,
        entityId:           certId,
        signerUserId:       userId,
        signerName:         signingKey.subjectDn.split(',')[0].replace('CN=', '').trim(),
        signerDn:           signingKey.subjectDn,
        certificateSerial:  signingKey.serialNumber,
        issuerDn:           signingKey.issuerDn,
        algorithm,
        signatureValue,
        signatureHash,
        timestamp:          tsResult.time,
        timestampToken:     tsResult.token,
        timestampSource:    tsResult.source,
        pdfSignedKey:       signedKey,
        isValid:            true,
      },
    });

    // 8. Update CooCertificate with signed PDF key and signature ID
    await prisma.cooCertificate.update({
      where: { id: certId },
      data:  {
        fileKeyStamped:     signedKey,
        digitalSignatureId: sigRecord.id,
      },
    });

    auditLog({
      tenantId, userId,
      action:     'CERTIFICATE_SIGNED',
      resource:   'CooCertificate',
      resourceId: certId,
      metadata:   {
        signatureId:   sigRecord.id,
        algorithm,
        thumbprint:    signingKey.thumbprint,
        tsaSource:     tsResult.source,
      },
    });

    logger.info('Certificate PDF signed', { certId, sigId: sigRecord.id });
    return {
      ...sigRecord,
      downloadSignedUrl: `/api/v1/signatures/download-signed/${certId}`,
    };
  }

  // ── GET signature record for a certificate ───────────────────────
  async getForCertificate(certId: string, tenantId: string) {
    const cert = await prisma.cooCertificate.findFirst({ where: { id: certId, tenantId }, select: { id: true, digitalSignatureId: true } });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (!cert.digitalSignatureId) return null;

    return prisma.digitalSignature.findUnique({ where: { id: cert.digitalSignatureId } });
  }

  // ── VERIFY embedded signature ────────────────────────────────────
  async verifySignature(certId: string, tenantId: string, userId: string) {
    const cert = await prisma.cooCertificate.findFirst({
      where:   { id: certId, tenantId },
      select:  { id: true, fileKey: true, fileKeyStamped: true, digitalSignatureId: true },
    });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (!cert.digitalSignatureId || !cert.fileKeyStamped) {
      throw Object.assign(new Error('Certificate has not been signed'), { statusCode: 422, code: 'NOT_SIGNED' });
    }

    // Load the signature record
    const sigRecord = await prisma.digitalSignature.findUnique({ where: { id: cert.digitalSignatureId } });
    if (!sigRecord) throw Object.assign(new Error('Signature record not found'), { statusCode: 404, code: 'NOT_FOUND' });

    // Load original unsigned PDF + signing cert's public key
    const pdfStream = storageService.getStream(cert.fileKey);
    const pdfBuffer = await streamToBuffer(pdfStream);

    // Get the signing certificate's public key
    const signingCert = await prisma.signingCertificate.findFirst({
      where:  { serialNumber: sigRecord.certificateSerial, tenantId },
      select: { publicKeyPem: true },
    });

    // Verify
    const verifyResult = signingCert
      ? await pdfSignerService.verify(pdfBuffer, sigRecord.signatureValue, signingCert.publicKeyPem)
      : { isValid: false, failureReason: 'Signing certificate not found in tenant keystore' };

    // Verify timestamp token (if local)
    let tsValid = true;
    if (sigRecord.timestampSource === 'LOCAL' && sigRecord.timestampToken) {
      tsValid = timestampService.verifyLocalToken(sigRecord.timestampToken, sigRecord.signatureHash);
    }

    const result = {
      isValid:            verifyResult.isValid && tsValid,
      signatureValid:     verifyResult.isValid,
      timestampValid:     tsValid,
      signerDn:           sigRecord.signerDn,
      signerName:         sigRecord.signerName,
      algorithm:          sigRecord.algorithm,
      signedAt:           sigRecord.timestamp,
      timestampSource:    sigRecord.timestampSource,
      failureReason:      verifyResult.failureReason ?? (tsValid ? undefined : 'Timestamp token invalid'),
    };

    // Persist verification result
    await prisma.digitalSignature.update({
      where: { id: sigRecord.id },
      data:  {
        verifiedAt:         new Date(),
        verificationResult: result as any,
        isValid:            result.isValid,
      },
    });

    auditLog({ tenantId, userId, action: 'SIGNATURE_VERIFIED', resource: 'DigitalSignature', resourceId: sigRecord.id, metadata: result });
    return result;
  }

  // ── DOWNLOAD signed PDF ──────────────────────────────────────────
  async downloadSigned(certId: string, tenantId: string) {
    const cert = await prisma.cooCertificate.findFirst({
      where:  { id: certId, tenantId },
      select: { fileKeyStamped: true, certificateNo: true },
    });
    if (!cert) throw Object.assign(new Error('Certificate not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (!cert.fileKeyStamped) throw Object.assign(new Error('Signed PDF not available'), { statusCode: 422, code: 'NOT_SIGNED' });

    return {
      stream:   storageService.getStream(cert.fileKeyStamped),
      fileName: `${cert.certificateNo}-signed.pdf`,
    };
  }

  // ── GENERATE a new self-signed key for tenant ────────────────────
  async generateKey(tenantId: string, issuerName: string, userId: string) {
    const result = await signingKeyService.generateSelfSigned(tenantId, issuerName);
    auditLog({ tenantId, userId, action: 'SIGNING_KEY_GENERATED', resource: 'SigningCertificate', resourceId: result.signingCertId, metadata: { thumbprint: result.thumbprint } });
    // Return safe view (no private key)
    return prisma.signingCertificate.findUnique({
      where:  { id: result.signingCertId },
      select: {
        id: true, tenantId: true, type: true, subjectDn: true, issuerDn: true,
        serialNumber: true, algorithm: true, thumbprint: true,
        validFrom: true, validTo: true, isRevoked: true, issuedBy: true,
        isDefault: true, createdAt: true,
      },
    });
  }

  // ── IMPORT PEM signing key ───────────────────────────────────────
  async importKey(tenantId: string, userId: string, dto: {
    publicKeyPem:  string;
    privateKeyPem: string;
    isDefault?:    boolean;
    type?:         string;
    ocspUrl?:      string;
    crlUrl?:       string;
  }) {
    const result = await signingKeyService.importPem(tenantId, dto);
    auditLog({ tenantId, userId, action: 'SIGNING_KEY_IMPORTED', resource: 'SigningCertificate', resourceId: result.signingCertId, metadata: { thumbprint: result.thumbprint } });
    return prisma.signingCertificate.findUnique({
      where:  { id: result.signingCertId },
      select: {
        id: true, tenantId: true, type: true, subjectDn: true, issuerDn: true,
        serialNumber: true, algorithm: true, thumbprint: true,
        validFrom: true, validTo: true, isRevoked: true, issuedBy: true,
        isDefault: true, createdAt: true,
      },
    });
  }

  // ── LIST keys ────────────────────────────────────────────────────
  async listKeys(tenantId: string) {
    return signingKeyService.list(tenantId);
  }
}

// ── Utility: convert readable stream to Buffer ──────────────────────
async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on('data',  c => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    stream.on('error', reject);
    stream.on('end',   () => resolve(Buffer.concat(chunks)));
  });
}

export const digitalSignatureService = new DigitalSignatureService();
