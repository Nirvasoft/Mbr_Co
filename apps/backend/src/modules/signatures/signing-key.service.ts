import * as forge from 'node-forge';
import crypto from 'crypto';
import { prisma } from '../../common/prisma/prisma.service';
import { logger } from '../../common/utils/logger';

// ============================================================
// Signing Key Service
// Manages SigningCertificate records for a tenant.
// Generates self-signed RSA-2048 keys if none exist.
// Phase 3 upgrade: swap generateSelfSigned() for HSM-backed key retrieval.
// ============================================================

export interface ResolvedSigningKey {
  privateKey:      forge.pki.rsa.PrivateKey;
  certificate:     forge.pki.Certificate;
  signingCertId:   string;
  subjectDn:       string;
  issuerDn:        string;
  serialNumber:    string;
  thumbprint:      string;
}

function dnToString(dn: { shortName: string; value: string }[]): string {
  return dn.map(attr => `${attr.shortName}=${attr.value}`).join(', ');
}

function certThumbprint(cert: forge.pki.Certificate): string {
  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
  return crypto.createHash('sha256').update(Buffer.from(der, 'binary')).digest('hex');
}

class SigningKeyService {

  // ── Get default signing key for tenant (create if missing) ─────
  async getOrCreateDefault(tenantId: string, issuerName: string): Promise<ResolvedSigningKey> {
    const existing = await prisma.signingCertificate.findFirst({
      where: { tenantId, isDefault: true, isRevoked: false },
    });

    if (existing?.privateKeyPem) {
      return this.resolve(existing);
    }

    logger.info('No default signing key found — generating self-signed RSA-2048', { tenantId });
    return this.generateSelfSigned(tenantId, issuerName);
  }

  // ── Generate a self-signed RSA-2048 certificate ─────────────────
  async generateSelfSigned(tenantId: string, issuerName: string): Promise<ResolvedSigningKey> {
    // 1. Generate RSA-2048 key pair
    const keyPair = await new Promise<forge.pki.rsa.KeyPair>((resolve, reject) =>
      forge.pki.rsa.generateKeyPair({ bits: 2048, workers: -1 }, (err, kp) =>
        err ? reject(err) : resolve(kp),
      ),
    );

    // 2. Create self-signed X.509 certificate
    const cert = forge.pki.createCertificate();
    cert.publicKey = keyPair.publicKey;
    cert.serialNumber = crypto.randomBytes(8).toString('hex').toUpperCase();
    cert.validity.notBefore = new Date();
    cert.validity.notAfter  = new Date();
    cert.validity.notAfter.setFullYear(cert.validity.notAfter.getFullYear() + 3);

    const attrs = [
      { name: 'commonName',         value: issuerName },
      { name: 'organizationName',   value: issuerName },
      { shortName: 'C',             value: 'SG'       },
    ];
    cert.setSubject(attrs);
    cert.setIssuer(attrs);
    cert.setExtensions([
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, nonRepudiation: true, keyCertSign: false },
    ]);
    cert.sign(keyPair.privateKey, forge.md.sha256.create());

    const subjectDn   = dnToString(attrs as any);
    const thumbprint  = certThumbprint(cert);
    const publicPem   = forge.pki.certificateToPem(cert);
    const privatePem  = forge.pki.privateKeyToPem(keyPair.privateKey);

    // Unset any existing defaults first
    await prisma.signingCertificate.updateMany({
      where: { tenantId, isDefault: true },
      data:  { isDefault: false },
    });

    const record = await prisma.signingCertificate.create({
      data: {
        tenantId,
        type:          'ORG_SIGNING',
        subjectDn,
        issuerDn:      subjectDn,
        serialNumber:  cert.serialNumber,
        publicKeyPem:  publicPem,
        privateKeyPem: privatePem,
        thumbprint,
        validFrom:     cert.validity.notBefore,
        validTo:       cert.validity.notAfter,
        issuedBy:      'SELF_SIGNED',
        isDefault:     true,
      },
    });

    logger.info('Self-signed signing certificate created', { id: record.id, tenantId, thumbprint });
    return this.resolve(record);
  }

  // ── Import PEM certificate + private key ────────────────────────
  async importPem(tenantId: string, dto: {
    publicKeyPem:  string;
    privateKeyPem: string;
    isDefault?:    boolean;
    orgId?:        string;
    userId?:       string;
    type?:         string;
    ocspUrl?:      string;
    crlUrl?:       string;
  }): Promise<ResolvedSigningKey> {
    const cert        = forge.pki.certificateFromPem(dto.publicKeyPem);
    const thumbprint  = certThumbprint(cert);
    const subjectDn   = dnToString(cert.subject.attributes as any);
    const issuerDn    = dnToString(cert.issuer.attributes  as any);
    const issuedBy    = issuerDn.includes(subjectDn) ? 'SELF_SIGNED' : issuerDn;

    if (dto.isDefault) {
      await prisma.signingCertificate.updateMany({ where: { tenantId, isDefault: true }, data: { isDefault: false } });
    }

    const record = await prisma.signingCertificate.create({
      data: {
        tenantId,
        orgId:         dto.orgId   ?? null,
        userId:        dto.userId  ?? null,
        type:          (dto.type ?? 'ORG_SIGNING') as any,
        subjectDn,
        issuerDn,
        serialNumber:  cert.serialNumber,
        publicKeyPem:  dto.publicKeyPem,
        privateKeyPem: dto.privateKeyPem,
        thumbprint,
        validFrom:     cert.validity.notBefore,
        validTo:       cert.validity.notAfter,
        issuedBy,
        isDefault:     dto.isDefault ?? false,
        ocspUrl:       dto.ocspUrl ?? null,
        crlUrl:        dto.crlUrl  ?? null,
      },
    });

    logger.info('PEM signing certificate imported', { id: record.id, tenantId, thumbprint });
    return this.resolve(record);
  }

  // ── List signing certificates for tenant ────────────────────────
  async list(tenantId: string) {
    return prisma.signingCertificate.findMany({
      where:    { tenantId, isRevoked: false },
      orderBy:  [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      select:   {
        id: true, tenantId: true, type: true, subjectDn: true, issuerDn: true,
        serialNumber: true, algorithm: true, thumbprint: true,
        validFrom: true, validTo: true, isRevoked: true, issuedBy: true,
        isDefault: true, createdAt: true,
        // Never expose privateKeyPem in list
        publicKeyPem: false, privateKeyPem: false,
      },
    });
  }

  // ── Revoke signing key ───────────────────────────────────────────
  async revoke(id: string, tenantId: string): Promise<void> {
    await prisma.signingCertificate.updateMany({
      where: { id, tenantId },
      data:  { isRevoked: true, isDefault: false },
    });
  }

  // ── Internal: resolve DB record to forge objects ─────────────────
  private resolve(record: any): ResolvedSigningKey {
    const cert       = forge.pki.certificateFromPem(record.publicKeyPem);
    const privateKey = forge.pki.privateKeyFromPem(record.privateKeyPem!);
    return {
      privateKey,
      certificate:   cert,
      signingCertId: record.id,
      subjectDn:     record.subjectDn,
      issuerDn:      record.issuerDn,
      serialNumber:  record.serialNumber,
      thumbprint:    record.thumbprint,
    };
  }
}

export const signingKeyService = new SigningKeyService();
