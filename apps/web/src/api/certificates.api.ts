import { apiClient as api } from './auth.api';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
// ============================================================
// Module 7 — Certificate Types & API Client
// ============================================================

export type CertStatus     = 'ISSUED' | 'AMENDED' | 'REVOKED' | 'EXPIRED';
export type TemplateStatus = 'DRAFT'  | 'PUBLISHED' | 'DEPRECATED';
export type VerifyResult   = 'VALID'  | 'INVALID' | 'REVOKED' | 'EXPIRED' | 'NOT_FOUND';
export type VerifyMethod   = 'QR_SCAN' | 'CERT_NO_LOOKUP' | 'API';
export type PrintStatus    = 'QUEUED' | 'PRINTING' | 'DONE' | 'FAILED';

export interface CooCertificate {
  id:                string;
  tenantId:          string;
  applicationId:     string;
  templateId:        string;
  certificateNo:     string;
  serialNo:          string;
  status:            CertStatus;
  issuedAt:          string;
  issuedBy:          string;
  validFrom:         string;
  validTo:           string | null;
  fileKey:           string;
  qrCodeData:        string;
  qrCodeKey:         string;
  isLatest:          boolean;        // G2: true = current cert for the application
  isAmended:         boolean;
  amendmentOf:       string | null;
  isRevoked:         boolean;
  revokedAt:         string | null;
  revokeReason:      string | null;
  printCount:        number;
  downloadCount:     number;
  verificationCount: number;
  language:          string;
  createdAt:         string;
  // computed
  downloadUrl?:      string;
  qrCodeUrl?:        string;
  verifyUrl?:        string;
  // joined
  application?: {
    applicationNo: string;
    cooType:       string;
    formData?:     Record<string, any>;
  };
  template?: { id: string; name: string; cooType: string };
}

export interface CertificateTemplate {
  id:              string;
  tenantId:        string;
  cooType:         string;
  name:            string;
  description:     string | null;
  version:         number;
  status:          TemplateStatus;
  isDefault:       boolean;
  publishedAt:     string | null;
  languages:       string[];
  createdAt:       string;
  updatedAt:       string;
}

export interface CertVerification {
  id:            string;
  certificateId: string | null;
  certificateNo: string;
  verifiedAt:    string;
  verifierIp:    string;
  method:        VerifyMethod;
  result:        VerifyResult;
}

export interface PrintJob {
  id:            string;
  certificateId: string;
  requestedBy:   string;
  copies:        number;
  purpose:       string | null;
  status:        PrintStatus;
  printedAt:     string | null;
  createdAt:     string;
}

export interface VerifyResponse {
  certificateNo:      string;
  result:             VerifyResult;
  cooType?:           string;
  issuer?:            string;
  issuedAt?:          string;
  validFrom?:         string;
  validTo?:           string | null;
  exporter?:          string;
  consignee?:         string;
  originCountry?:     string;
  destinationCountry?: string;
  goods?:             { description: string; hsCode?: string; quantity?: string }[];
  verifiedAt:         string;
  resultDetail?:      any;
}

export interface CertListResponse {
  total:      number;
  page:       number;
  limit:      number;
  totalPages: number;
  items:      CooCertificate[];
}

// ============================================================
// API Client
// ============================================================

export const certificatesApi = {

  // ── Certificate operations ─────────────────────────────────────
  generate: (applicationId: string) =>
    api.post<{ status: string; data: CooCertificate }>('/certificates/generate', { applicationId }),

  list: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<{ status: string; data: CertListResponse }>('/certificates', { params }),

  getById: (id: string) =>
    api.get<{ status: string; data: CooCertificate }>(`/certificates/${id}`),

  getDownloadUrl: (id: string) =>
    `${API_BASE}/certificates/${id}/download`,

  getQrUrl: (id: string) =>
    `${API_BASE}/certificates/${id}/qr`,

  revoke: (id: string, reason: string) =>
    api.post<{ status: string; data: CooCertificate }>(`/certificates/${id}/revoke`, { reason }),

  amend: (id: string, reason: string) =>
    api.post<{ status: string; data: CooCertificate }>(`/certificates/${id}/amend`, { reason }),

  // ── Print jobs ─────────────────────────────────────────────────
  createPrintJob: (id: string, dto: { copies?: number; purpose?: string }) =>
    api.post<{ status: string; data: PrintJob }>(`/certificates/${id}/print-jobs`, dto),

  listPrintJobs: (id: string) =>
    api.get<{ status: string; data: PrintJob[] }>(`/certificates/${id}/print-jobs`),

  updatePrintJobStatus: (jobId: string, status: PrintStatus) =>   // G5: transition QUEUED→PRINTING→DONE|FAILED
    api.patch<{ status: string; data: PrintJob }>(`/certificates/print-jobs/${jobId}`, { status }),

  // ── Verification history ───────────────────────────────────────
  getVerifications: (id: string) =>
    api.get<{ status: string; data: CertVerification[] }>(`/certificates/${id}/verifications`),

  // ── Public verify (no auth needed) ────────────────────────────
  verify: (certNo: string, method: VerifyMethod = 'CERT_NO_LOOKUP') =>  // G4: method param
    api.get<{ status: string; data: VerifyResponse }>(`/certificates/verify/${encodeURIComponent(certNo)}`, { params: { method } }),

  // ── Templates ──────────────────────────────────────────────────
  listTemplates: (cooType?: string) =>
    api.get<{ status: string; data: CertificateTemplate[] }>('/certificates/templates', {
      params: cooType ? { cooType } : undefined,
    }),

  createTemplate: (dto: {
    cooType: string; name: string; description?: string;
    isDefault?: boolean; languages?: string[];
  }) =>
    api.post<{ status: string; data: CertificateTemplate }>('/certificates/templates', dto),

  updateTemplate: (id: string, dto: Partial<{ name: string; description: string; isDefault: boolean }>) =>
    api.patch<{ status: string; data: CertificateTemplate }>(`/certificates/templates/${id}`, dto),

  publishTemplate: (id: string) =>
    api.post<{ status: string; data: CertificateTemplate }>(`/certificates/templates/${id}/publish`),

  deprecateTemplate: (id: string) =>
    api.post<{ status: string; data: CertificateTemplate }>(`/certificates/templates/${id}/deprecate`),
};
