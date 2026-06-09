import { apiClient as api } from './auth.api';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
// ============================================================
// Module 6 — Document Management API Types & Client
// ============================================================

export type DocType =
  | 'INVOICE' | 'PACKING_LIST' | 'BL_AWB' | 'CUSTOMS_DECL'
  | 'MANUFACTURING_DECL' | 'SUPPLIER_DECL' | 'IMPORT_PERMIT'
  | 'EXPORT_LICENSE' | 'TEST_REPORT' | 'CERTIFICATE_ANALYSIS'
  | 'BUSINESS_REG' | 'MEMBERSHIP_CERT' | 'COO_CERT' | 'OTHER';

export type DocStatus = 'ACTIVE' | 'ARCHIVED' | 'DELETED' | 'REPLACED';
export type OcrStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
export type DocAction = 'VIEW' | 'DOWNLOAD' | 'UPLOAD' | 'REPLACE' | 'DELETE' | 'SHARE';

export interface Document {
  id:               string;
  tenantId:         string;
  orgId:            string | null;
  applicationId:    string | null;
  type:             DocType;
  subType:          string | null;
  name:             string;
  originalName:     string;
  description:      string | null;
  mimeType:         string;
  sizeBytes:        number;
  checksum:         string;
  version:          number;
  status:           DocStatus;
  isVirusSafe:      boolean | null;
  ocrStatus:        OcrStatus;
  tags:             string[];
  uploadedBy:       string;
  duplicateOf:      string | null;
  viewUrl:          string;
  createdAt:        string;
  updatedAt:        string;
}

export interface DocumentVersion {
  id:          string;
  documentId:  string;
  version:     number;
  fileKey:     string;
  sizeBytes:   number | string;
  checksum:    string;
  uploadedBy:  string;
  changeNote:  string | null;
  createdAt:   string;
}

export interface DocumentAccess {
  id:          string;
  documentId:  string;
  userId:      string;
  action:      DocAction;
  ipAddress:   string | null;
  userAgent:   string | null;   // G4: now populated
  createdAt:   string;
}

export interface OcrResult {
  documentId:      string;
  ocrStatus:       OcrStatus;
  confidence:      number | null;
  extractedFields: Record<string, any> | null;
  rawText:         string | null;
  pages:           number | null;   // G3: spec-required field
  processedAt:     string;
}

export interface DocumentListResponse {
  total:      number;
  page:       number;
  limit:      number;
  totalPages: number;
  items:      Document[];
}

export interface RetentionPreviewItem {
  id:              string;
  name:            string;
  type:            DocType;
  retentionPolicy: string | null;
  retainUntil:     string | null;
  status:          DocStatus;
}

// ── Doc type labels ────────────────────────────────────────────
export const DOC_TYPE_LABELS: Record<DocType, string> = {
  INVOICE:              'Commercial Invoice',
  PACKING_LIST:         'Packing List',
  BL_AWB:               'B/L or AWB',
  CUSTOMS_DECL:         'Customs Declaration',
  MANUFACTURING_DECL:   'Manufacturing Declaration',
  SUPPLIER_DECL:        'Supplier Declaration',
  IMPORT_PERMIT:        'Import Permit',
  EXPORT_LICENSE:       'Export License',
  TEST_REPORT:          'Test Report',
  CERTIFICATE_ANALYSIS: 'Certificate of Analysis',
  BUSINESS_REG:         'Business Registration',
  MEMBERSHIP_CERT:      'Membership Certificate',
  COO_CERT:             'COO Certificate',
  OTHER:                'Other',
};

export const DOC_TYPES: DocType[] = Object.keys(DOC_TYPE_LABELS) as DocType[];

// ============================================================
// API Client
// ============================================================

export const documentsApi = {

  upload: (formData: FormData) =>
    api.post<{ status: string; data: Document }>('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  list: (params?: {
    applicationId?: string; orgId?: string; type?: string;
    status?: string; page?: number; limit?: number;
  }) =>
    api.get<{ status: string; data: DocumentListResponse }>('/documents', { params }),

  getById: (id: string) =>
    api.get<{ status: string; data: Document }>(`/documents/${id}`),

  getDownloadUrl: (id: string) =>
    `${API_BASE}/documents/${id}/download`,

  getOcrResult: (id: string) =>
    api.get<{ status: string; data: OcrResult }>(`/documents/${id}/ocr-result`),

  getVersions: (id: string) =>
    api.get<{ status: string; data: DocumentVersion[] }>(`/documents/${id}/versions`),

  getAccessLog: (id: string) =>
    api.get<{ status: string; data: DocumentAccess[] }>(`/documents/${id}/access-log`),

  replace: (id: string, formData: FormData) =>
    api.post<{ status: string; data: Document }>(`/documents/${id}/replace`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  delete: (id: string) =>
    api.delete<{ status: string; data: { deleted: boolean } }>(`/documents/${id}`),

  // G6: update metadata without replacing file
  updateMetadata: (id: string, dto: {
    name?:            string;
    description?:     string;
    tags?:            string[];
    retentionPolicy?: string;
    retainUntil?:     string;
  }) =>
    api.patch<{ status: string; data: Document }>(`/documents/${id}`, dto),

  // G5: preview documents due for retention action
  retentionPreview: (withinDays = 30) =>
    api.get<{ status: string; data: RetentionPreviewItem[] }>(
      '/documents/retention-preview', { params: { days: withinDays } }
    ),

  // G5: manually trigger retention enforcement (admin)
  retentionEnforce: () =>
    api.post<{ status: string; data: { archived: number; deleted: number } }>(
      '/documents/retention/enforce'
    ),
};
