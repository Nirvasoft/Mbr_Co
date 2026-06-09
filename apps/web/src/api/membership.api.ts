import { apiClient as api } from './auth.api';

// Use the shared apiClient (has JWT refresh interceptor + correct token key)
const memberApi: typeof api & Record<string, any> = {
  get:    (url: string, cfg?: any) => api.get(`/memberships${url}`, cfg),
  post:   (url: string, data?: any, cfg?: any) => api.post(`/memberships${url}`, data, cfg),
  patch:  (url: string, data?: any, cfg?: any) => api.patch(`/memberships${url}`, data, cfg),
  delete: (url: string, cfg?: any) => api.delete(`/memberships${url}`, cfg),
} as any;

// ── Types ──────────────────────────────────────────────────────────────────────
export interface MembershipTier {
  id: string; tenantId: string; code: string; name: string; description?: string;
  level: number; annualFee: number; currency: string; validityMonths: number;
  maxCooPerMonth: number | null; autoApproval: boolean; features: string[];
  isActive: boolean; sortOrder: number; createdAt: string;
}

export interface Membership {
  id: string; tenantId: string; orgId: string; tierId: string;
  memberNo: string; status: MemberStatus;
  appliedAt: string; approvedAt?: string; approvedBy?: string;
  startDate?: string; endDate?: string;
  autoRenew: boolean; renewalReminder: number;
  suspendedAt?: string; suspendReason?: string;
  terminatedAt?: string; terminateReason?: string;
  remarks?: string; createdAt: string; updatedAt: string;
  tier: MembershipTier;
  organization: { id: string; legalName: string; uen?: string; countryCode: string; status: string };
  certificates: MemberCertificate[];
  payments: MemberPayment[];
  renewals: MembershipRenewal[];
}

export type MemberStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'TERMINATED';

export interface MembershipStatus {
  memberNo: string; status: MemberStatus; tier: string; tierLevel: number;
  startDate?: string; endDate?: string; daysRemaining?: number;
  isRenewalDue: boolean; cooIssuedThisMonth: number; cooLimitPerMonth: number | null;
  autoRenew: boolean;
  certificate: { certificateNo: string; qrCode: string; validFrom: string; validTo: string; downloadUrl: string } | null;
}

export interface MemberCertificate {
  id: string; membershipId: string; certificateNo: string;
  issuedAt: string; validFrom: string; validTo: string;
  fileKey?: string; qrCode: string;
  isRevoked: boolean; revokedAt?: string; revokedBy?: string; revokeReason?: string;
}

export interface MemberPayment {
  id: string; membershipId: string; invoiceNo: string;
  amount: number; currency: string; tax: number; totalAmount: number;
  purpose: 'NEW_MEMBERSHIP' | 'RENEWAL' | 'UPGRADE';
  status: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'CANCELLED';
  gateway?: string; gatewayRef?: string; paymentUrl?: string;
  paidAt?: string; notes?: string; createdAt: string;
}

export interface MembershipRenewal {
  id: string; membershipId: string; oldTierId?: string; newTierId: string;
  oldEndDate: string; newEndDate: string; feeAmount: number; currency: string;
  paymentId?: string; initiatedBy: string; completedAt?: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'; createdAt: string;
}

export interface CooUsage {
  memberNo: string; cooIssuedThisMonth: number; cooLimitPerMonth: number | null;
  isUnlimited: boolean; remaining: number | null;
}

// ── API Methods ────────────────────────────────────────────────────────────────
export const membershipApi = {
  // Tiers
  listTiers:    ()                          => memberApi.get<{ status: string; data: MembershipTier[] }>('/tiers'),
  getTier:      (id: string)               => memberApi.get<{ status: string; data: MembershipTier }>(`/tiers/${id}`),
  createTier:   (data: any)               => memberApi.post<{ status: string; data: MembershipTier }>('/tiers', data),
  updateTier:   (id: string, data: any)   => memberApi.patch<{ status: string; data: MembershipTier }>(`/tiers/${id}`, data),

  // Memberships
  apply:        (data: any)               => memberApi.post<{ status: string; data: { membership: Membership; payment: MemberPayment } }>('/apply', data),
  list:         (params?: any)            => memberApi.get<{ status: string; data: Membership[]; meta: any }>('/', { params }),
  getById:      (id: string)              => memberApi.get<{ status: string; data: Membership }>(`/${id}`),
  getStatus:    (id: string)              => memberApi.get<{ status: string; data: MembershipStatus }>(`/${id}/status`),
  approve:      (id: string, data?: any)  => memberApi.post(`/${id}/approve`, data ?? {}),
  reject:       (id: string, reason: string) => memberApi.post(`/${id}/reject`, { reason }),
  suspend:      (id: string, reason: string) => memberApi.post(`/${id}/suspend`, { reason }),
  activate:     (id: string)              => memberApi.post(`/${id}/activate`),
  terminate:    (id: string, reason: string) => memberApi.post(`/${id}/terminate`, { reason }),
  renew:        (id: string, data: any)   => memberApi.post(`/${id}/renew`, data),
  upgrade:      (id: string, data: { newTierId: string; paymentMethod?: string; remarks?: string }) =>
    memberApi.post<{ status: string; data: any }>(`/${id}/upgrade`, data),   // Gap 5
  getByOrg:     (orgId: string)           =>
    memberApi.get<{ status: string; data: Membership | null }>(`/by-org/${orgId}`), // Gap 6

  // Payments
  getPayments:     (id: string)                          => memberApi.get<{ status: string; data: MemberPayment[] }>(`/${id}/payments`),
  confirmPayment:  (id: string, pid: string, data?: any) => memberApi.post(`/${id}/payments/${pid}/confirm`, data ?? {}),

  // Certificate
  getCertificate:  (id: string) => memberApi.get<{ status: string; data: MemberCertificate }>(`/${id}/certificate`),
  downloadCert:    (id: string) => memberApi.get(`/${id}/certificate/download`),
  revokeCert:      (id: string, reason: string) => memberApi.post(`/${id}/certificate/revoke`, { reason }),

  // COO usage
  getCooUsage:     (id: string) => memberApi.get<{ status: string; data: CooUsage }>(`/${id}/coo-usage`),
};
