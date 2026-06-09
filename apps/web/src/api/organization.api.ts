import { apiClient as api } from './auth.api';

// Use the shared apiClient (has JWT refresh interceptor + correct token key)
const orgApi: typeof api & Record<string, any> = {
  get:    (url: string, cfg?: any) => api.get(`/organizations${url}`, cfg),
  post:   (url: string, data?: any, cfg?: any) => api.post(`/organizations${url}`, data, cfg),
  patch:  (url: string, data?: any, cfg?: any) => api.patch(`/organizations${url}`, data, cfg),
  delete: (url: string, cfg?: any) => api.delete(`/organizations${url}`, cfg),
} as any;

// ---- Types ----
export interface Organization {
  id: string;
  tenantId: string;
  parentId?: string;
  type: 'COMPANY' | 'BRANCH' | 'SUBSIDIARY' | 'INDIVIDUAL';
  legalName: string;
  tradeName?: string;
  uen?: string;
  taxId?: string;
  registrationNumber?: string;
  countryCode: string;
  incorporationDate?: string;
  businessType?: string;
  industryCode?: string;
  status: 'PENDING_KYC' | 'ACTIVE' | 'SUSPENDED' | 'BLACKLISTED' | 'DISSOLVED';
  riskScore?: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  isBlacklisted: boolean;
  exportLicenseNo?: string;
  exportLicenseExpiry?: string;
  createdAt: string;
  addresses?: OrgAddress[];
  contactPersons?: ContactPerson[];
  signatories?: Signatory[];
  documents?: OrgDocument[];
  kycRecords?: KycRecord[];
  branches?: Organization[];
  parent?: Pick<Organization, 'id' | 'legalName'>;
  users?: OrgMember[];
}

export interface OrgAddress {
  id: string; orgId: string; type: string; line1: string; line2?: string;
  city: string; state?: string; postalCode: string; countryCode: string; isPrimary: boolean;
}

export interface ContactPerson {
  id: string; orgId: string; firstName: string; lastName: string;
  designation?: string; email: string; phone?: string; mobile?: string;
  isPrimary: boolean; isActive: boolean;
}

export interface Signatory {
  id: string; orgId: string; firstName: string; lastName: string;
  designation: string; email: string; nric?: string; passportNo?: string;
  signatureUrl?: string; isActive: boolean; authorizedFrom?: string; authorizedTo?: string;
}

export interface OrgDocument {
  id: string; orgId: string; type: string; name: string; fileKey: string;
  mimeType: string; sizeBytes: number; isVerified: boolean; verifiedAt?: string;
  expiryDate?: string; version: number; createdAt: string;
}

export interface KycRecord {
  id: string; orgId: string; status: 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
  level: number; reviewedBy?: string; reviewedAt?: string; notes?: string;
  nextReviewAt?: string; createdAt: string;
}


export interface KycStatus {
  kycRecord: KycRecord | null;
  checklist: Array<{ docType: string; required: boolean; description: string; status: string; document: OrgDocument | null }>;
  requiredComplete: boolean;
  totalDocs: number;
  verifiedDocs: number;
}

export interface RiskScoreResult {
  orgId: string; riskScore: number; riskLevel: string;
  factors: Array<{ factor: string; score: number; weight: number; detail: string; contribution: number }>;
  lastUpdated: string; nextReviewDate: string;
}

export type OrgDocType = 'BIZREG' | 'ACRA' | 'MOA' | 'AOA' | 'PASSPORT_IC' | 'BANKSTATEMENT'
  | 'FINANCIALS' | 'EXPORTLICENCE' | 'DICA' | 'MYCO' | 'TAX_COMPLIANCE' | 'OTHER';

export interface OrgMember {
  id: string; userId: string; orgId: string; orgRole: string; isOwner: boolean; joinedAt: string;
  user: { id: string; email: string; firstName: string; lastName: string; avatarUrl?: string };
}

export interface PaginatedResponse<T> { data: T[]; meta: { total: number; page: number; limit: number; totalPages: number } }

// ---- API Methods ----
export const organizationApi = {
  create:       (data: any) => orgApi.post('/', data),
  list:         (params?: any) => orgApi.get<{status:string; data: Organization[]; meta: any}>('/', { params }),
  getById:      (id: string) => orgApi.get<{status:string; data: Organization}>(`/${id}`),
  update:       (id: string, data: any) => orgApi.patch(`/${id}`, data),
  delete:       (id: string) => orgApi.delete(`/${id}`),

  suspend:      (id: string, reason: string) => orgApi.post(`/${id}/suspend`, { reason }),
  activate:     (id: string) => orgApi.post(`/${id}/activate`),
  blacklist:    (id: string, reason: string) => orgApi.post(`/${id}/blacklist`, { reason }),

  getBranches:  (id: string) => orgApi.get(`/${id}/branches`),
  addBranch:    (id: string, data: any) => orgApi.post(`/${id}/branches`, data),

  getRiskScore: (id: string) => orgApi.get<{status:string; data: RiskScoreResult}>(`/${id}/risk-score`),
  recalcRisk:   (id: string) => orgApi.post(`/${id}/risk-score/recalculate`),
  getRiskHistory: (id: string, limit = 30) => orgApi.get(`/${id}/risk-score/history`, { params: { limit } }),

  getKyc:       (id: string) => orgApi.get<{status:string; data: KycStatus}>(`/${id}/kyc`),
  submitKyc:    (id: string, data: any) => orgApi.post(`/${id}/kyc/submit`, data),
  approveKyc:   (id: string, data?: any) => orgApi.post(`/${id}/kyc/approve`, data),
  rejectKyc:    (id: string, reason: string) => orgApi.post(`/${id}/kyc/reject`, { reason }),
  getUploadUrl: (id: string, docType: string) => orgApi.post(`/${id}/kyc/upload-url`, { docType }),

  getDocuments: (id: string) => orgApi.get(`/${id}/documents`),
  getContacts:  (id: string) => orgApi.get(`/${id}/contacts`),
  addContact:   (id: string, data: any) => orgApi.post(`/${id}/contacts`, data),
  updateContact:(id: string, cid: string, data: any) => orgApi.patch(`/${id}/contacts/${cid}`, data),
  deleteContact:(id: string, cid: string) => orgApi.delete(`/${id}/contacts/${cid}`),

  getSignatories:     (id: string) => orgApi.get(`/${id}/signatories`),
  addSignatory:       (id: string, data: any) => orgApi.post(`/${id}/signatories`, data),
  updateSignatory:    (id: string, sid: string, data: any) => orgApi.patch(`/${id}/signatories/${sid}`, data),
  deleteSignatory:    (id: string, sid: string) => orgApi.delete(`/${id}/signatories/${sid}`),

  getWatchlist:       (id: string) => orgApi.get(`/${id}/watchlist`),
  screenWatchlist:    (id: string) => orgApi.post(`/${id}/watchlist/screen`),
  addWatchlist:       (id: string, data: any) => orgApi.post(`/${id}/watchlist`, data),
  removeWatchlist:    (id: string, wid: string) => orgApi.delete(`/${id}/watchlist/${wid}`),

  getMembers:   (id: string) => orgApi.get(`/${id}/members`),
  addMember:    (id: string, data: any) => orgApi.post(`/${id}/members`, data),
  removeMember: (id: string, uid: string) => orgApi.delete(`/${id}/members/${uid}`),

  // Addresses (Gap P2 #2)
  getAddresses:   (id: string) => orgApi.get(`/${id}/addresses`),
  addAddress:     (id: string, data: any) => orgApi.post(`/${id}/addresses`, data),
  updateAddress:  (id: string, aid: string, data: any) => orgApi.patch(`/${id}/addresses/${aid}`, data),
  deleteAddress:  (id: string, aid: string) => orgApi.delete(`/${id}/addresses/${aid}`),
};
