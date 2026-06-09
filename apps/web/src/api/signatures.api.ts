import { apiClient as api } from './auth.api';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
// ============================================================
// Module 8 — Digital Signature Types & API Client
// ============================================================

export type CertType = 'PERSONAL_SIGNING' | 'ORG_SIGNING' | 'ESEAL' | 'SERVER';

export interface DigitalSignature {
  id:                 string;
  tenantId:           string;
  entityType:         string;
  entityId:           string;
  signerUserId:       string | null;
  signerOrgId:        string | null;
  signerName:         string;
  signerDn:           string;
  certificateSerial:  string;
  issuerDn:           string;
  algorithm:          string;
  signatureHash:      string;
  timestamp:          string;
  timestampToken:     string | null;
  timestampSource:    string | null;
  pdfSignedKey:       string | null;
  isValid:            boolean;
  verifiedAt:         string | null;
  verificationResult: VerificationResult | null;
  revokedAt:          string | null;
  revokeReason:       string | null;
  createdAt:          string;
  // computed
  downloadSignedUrl?: string;
}

export interface SigningCertificate {
  id:           string;
  tenantId:     string;
  type:         CertType;
  subjectDn:    string;
  issuerDn:     string;
  serialNumber: string;
  algorithm:    string;
  thumbprint:   string;
  validFrom:    string;
  validTo:      string;
  isRevoked:    boolean;
  issuedBy:     string;
  isDefault:    boolean;
  createdAt:    string;
}

export interface VerificationResult {
  isValid:          boolean;
  signatureValid:   boolean;
  timestampValid:   boolean;
  signerDn:         string;
  signerName:       string;
  algorithm:        string;
  signedAt:         string;
  timestampSource:  string | null;
  failureReason?:   string;
}

// ============================================================
// API Client
// ============================================================

export const signaturesApi = {

  // ── Signing key management ──────────────────────────────────────

  listKeys: () =>
    api.get<{ status: string; data: SigningCertificate[] }>('/signatures/keys'),

  generateKey: (issuerName: string) =>
    api.post<{ status: string; data: SigningCertificate }>('/signatures/keys/generate', { issuerName }),

  importKey: (dto: {
    publicKeyPem:  string;
    privateKeyPem: string;
    isDefault?:    boolean;
    type?:         CertType;
    ocspUrl?:      string;
    crlUrl?:       string;
  }) =>
    api.post<{ status: string; data: SigningCertificate }>('/signatures/keys/import', dto),

  // ── Certificate signing ─────────────────────────────────────────

  sign: (certId: string) =>
    api.post<{ status: string; data: DigitalSignature }>(`/signatures/sign/${certId}`),

  getSignature: (certId: string) =>
    api.get<{ status: string; data: DigitalSignature | null }>(`/signatures/${certId}`),

  verify: (certId: string) =>
    api.post<{ status: string; data: VerificationResult }>(`/signatures/verify/${certId}`),

  getSignedDownloadUrl: (certId: string) =>
    `${API_BASE}/signatures/download-signed/${certId}`,
};
