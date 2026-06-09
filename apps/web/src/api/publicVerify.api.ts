// ============================================================
// publicVerify.api.ts — Module 9: Public Verification Portal
// ============================================================

const PUBLIC_BASE = '/api/public/v1';
const API_BASE = '/api/v1';

// ---- Types ----

export type VerifyResult = 'VALID' | 'INVALID' | 'REVOKED' | 'NOT_FOUND';

export interface GoodsItem {
  itemNo: number;
  hsCode?: string;
  description?: string;
  quantity?: string;
  originCriterion?: string;
}

export interface CertificateSummary {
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

export type AlertStatus = 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'DISMISSED';
export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type FraudAlertType =
  | 'DUPLICATE_CLAIM'
  | 'HIGH_FREQUENCY_SCAN'
  | 'INVALID_QR'
  | 'REVOKED_IN_USE'
  | 'TAMPERED_DATA';

export interface FraudAlert {
  id: string;
  tenantId: string;
  certificateNo?: string;
  alertType: FraudAlertType;
  severity: AlertSeverity;
  description: string;
  evidenceData: Record<string, any>;
  status: AlertStatus;
  investigatedBy?: string;
  resolution?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface FraudAlertListResponse {
  items: FraudAlert[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface FraudReportBody {
  certificateNo?: string;
  reporterEmail?: string;
  reportType: string;
  description: string;
  evidenceFiles?: string[];
}

// ---- Helpers (public — no auth) ----

import { apiClient } from './auth.api';

async function publicPost<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message ?? 'Request failed');
  return json;
}

async function publicGet<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok) throw new Error(json.message ?? 'Request failed');
  return json;
}

// ---- Public API ----

export const publicVerifyApi = {
  /** Verify a COO certificate by its number (no auth required) */
  verifyByCertNo: (certificateNo: string): Promise<VerifyResponse> =>
    publicGet<VerifyResponse>(`${PUBLIC_BASE}/verify/${encodeURIComponent(certificateNo)}`),

  /** Verify a COO certificate from a decoded QR payload string */
  verifyByQrPayload: (qrPayload: string): Promise<VerifyResponse> =>
    publicPost<VerifyResponse>(`${PUBLIC_BASE}/verify/qr-scan`, { qrPayload }),

  /** Submit a fraud / forgery report */
  submitFraudReport: (body: FraudReportBody): Promise<{ fraudAlertId: string; message: string }> =>
    publicPost<{ data: { fraudAlertId: string; message: string } }>(`${PUBLIC_BASE}/fraud-report`, body).then(
      (r: any) => r.data,
    ),
};

// ---- Admin API (JWT handled automatically by apiClient interceptor) ----

export const fraudAlertApi = {
  /** List fraud alerts for the tenant */
  list: (
    params: { page?: number; limit?: number; status?: AlertStatus; severity?: AlertSeverity; alertType?: FraudAlertType },
  ): Promise<FraudAlertListResponse> => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined) q.set(k, String(v)); });
    return apiClient.get<{ data: FraudAlertListResponse }>(`/fraud-alerts?${q}`).then(r => r.data.data);
  },

  /** Get stats for admin dashboard widget */
  getStats: () =>
    apiClient.get<{ data: any }>(`/fraud-alerts/stats`).then(r => r.data.data),

  /** Get single fraud alert */
  getById: (id: string): Promise<FraudAlert> =>
    apiClient.get<{ data: FraudAlert }>(`/fraud-alerts/${id}`).then(r => r.data.data),

  /** Update fraud alert status / resolution */
  update: (
    id: string,
    body: { status?: AlertStatus; resolution?: string },
  ): Promise<FraudAlert> =>
    apiClient.patch<{ data: FraudAlert }>(`/fraud-alerts/${id}`, body).then(r => r.data.data),
};
