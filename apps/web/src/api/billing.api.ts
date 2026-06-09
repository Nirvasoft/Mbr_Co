// ============================================================
// billing.api.ts — Module 10: Payment & Billing
// Uses apiClient from auth.api (axios with auto-refresh interceptor)
// ============================================================

import { apiClient } from './auth.api';

const API = '';

// ---- Types ----

export type InvoiceStatus = 'PENDING' | 'PAID' | 'OVERDUE' | 'CANCELLED' | 'VOIDED';
export type InvoiceType = 'MEMBERSHIP' | 'COO_APPLICATION' | 'AMENDMENT' | 'REINSTATEMENT';
export type PaymentMethod = 'CARD' | 'PAYNOW' | 'GIRO' | 'BANK_TRANSFER' | 'CREDIT_ACCOUNT' | 'CHEQUE';
export type PaymentStatus = 'PENDING' | 'COMPLETED' | 'PAID' | 'FAILED' | 'CANCELLED' | 'REFUNDED';
export type RefundStatus = 'PENDING' | 'APPROVED' | 'PROCESSED' | 'REJECTED';
export type CreditTxType = 'DEPOSIT' | 'WITHDRAWAL' | 'ADJUSTMENT' | 'REVERSAL';

export interface LineItem {
  description: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface Invoice {
  id: string;
  tenantId: string;
  orgId: string;
  invoiceNo: string;
  type: InvoiceType;
  referenceId: string;
  referenceType: string;
  lineItems: LineItem[];
  subtotal: string;
  taxAmount: string;
  discountAmount: string;
  totalAmount: string;
  currency: string;
  status: InvoiceStatus;
  dueDate: string;
  paidAt?: string;
  paymentId?: string;
  notes?: string;
  pdfFileKey?: string;
  createdAt: string;
  payments?: Payment[];
  creditNotes?: CreditNote[];
}

export interface Payment {
  id: string;
  tenantId: string;
  orgId: string;
  invoiceId?: string;
  paymentNo: string;
  amount: string;
  currency: string;
  method: PaymentMethod;
  gateway: string;
  gatewayTxnId?: string;
  status: PaymentStatus;
  paidAt?: string;
  failureReason?: string;
  receiptNo?: string;
  createdAt: string;
  invoice?: { invoiceNo: string };
  refunds?: Refund[];
}

export interface Refund {
  id: string;
  paymentId: string;
  refundNo: string;
  amount: string;
  reason: string;
  status: RefundStatus;
  createdAt: string;
}

export interface CreditNote {
  id: string;
  invoiceId: string;
  orgId: string;
  creditNoteNo: string;
  amount: string;
  reason: string;
  issuedAt: string;
  isUsed: boolean;
}

export interface FeeSchedule {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  cooType?: string;
  tierLevel?: number;
  baseAmount: string;
  currency: string;
  taxRate: string;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo?: string;
  rules?: any;
}

export interface FeeCalculation {
  baseAmount: number;
  discountAmount: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  currency: string;
  lineItems: LineItem[];
}

export interface CreditAccount {
  id: string;
  orgId: string;
  balance: string;
  currency: string;
  creditLimit: string;
  transactions?: CreditTransaction[];
}

export interface CreditTransaction {
  id: string;
  type: CreditTxType;
  amount: string;
  balance: string;
  description: string;
  reference?: string;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

function buildQuery(params: Record<string, any>): string {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return q.toString() ? `?${q}` : '';
}

// ---- Invoice API ----

export const invoicesApi = {
  list: (params: { status?: InvoiceStatus; type?: InvoiceType; orgId?: string; from?: string; to?: string; page?: number; limit?: number }): Promise<PaginatedResponse<Invoice>> =>
    apiClient.get<{ data: PaginatedResponse<Invoice> }>(`/invoices${buildQuery(params)}`).then(r => r.data.data),

  getById: (id: string): Promise<Invoice> =>
    apiClient.get<{ data: Invoice }>(`/invoices/${id}`).then(r => r.data.data),

  void: (id: string): Promise<Invoice> =>
    apiClient.post<{ data: Invoice }>(`/invoices/${id}/void`).then(r => r.data.data),

  issueCreditNote: (id: string, body: { orgId: string; amount: number; reason: string }): Promise<CreditNote> =>
    apiClient.post<{ data: CreditNote }>(`/invoices/${id}/credit-note`, body).then(r => r.data.data),
};

// ---- Payment API ----

export const paymentsApi = {
  initiate: (body: { invoiceId: string; paymentMethod: PaymentMethod; gateway: string; returnUrl?: string; cancelUrl?: string; orgId?: string }): Promise<{ paymentId: string; checkoutUrl: string | null; expiresAt: string | null }> =>
    apiClient.post<{ data: { paymentId: string; checkoutUrl: string | null; expiresAt: string | null } }>(`/payments/initiate`, body).then(r => r.data.data),

  getById: (id: string): Promise<Payment> =>
    apiClient.get<{ data: Payment }>(`/payments/${id}`).then(r => r.data.data),

  list: (params: { status?: PaymentStatus; page?: number; limit?: number }): Promise<PaginatedResponse<Payment>> =>
    apiClient.get<{ data: PaginatedResponse<Payment> }>(`/payments${buildQuery(params)}`).then(r => r.data.data),

  requestRefund: (id: string, body: { amount: number; reason: string }): Promise<Refund> =>
    apiClient.post<{ data: Refund }>(`/payments/${id}/refund`, body).then(r => r.data.data),
};

// ---- Fee Schedule API ----

export const feeScheduleApi = {
  list: (): Promise<FeeSchedule[]> =>
    apiClient.get<{ data: FeeSchedule[] }>(`/fee-schedules`).then(r => r.data.data),

  create: (body: Partial<FeeSchedule>): Promise<FeeSchedule> =>
    apiClient.post<{ data: FeeSchedule }>(`/fee-schedules`, body).then(r => r.data.data),

  update: (id: string, body: Partial<FeeSchedule>): Promise<FeeSchedule> =>
    apiClient.patch<{ data: FeeSchedule }>(`/fee-schedules/${id}`, body).then(r => r.data.data),

  preview: (body: { cooType: string; orgId: string; goods?: any[] }): Promise<FeeCalculation> =>
    apiClient.post<{ data: FeeCalculation }>(`/fee-calculator/preview`, body).then(r => r.data.data),
};

// ---- Credit Account API ----

export const creditAccountApi = {
  getMyAccount: (orgId: string): Promise<CreditAccount> =>
    apiClient.get<{ data: CreditAccount }>(`/credit-accounts/me?orgId=${encodeURIComponent(orgId)}`).then(r => r.data.data),

  deposit: (body: { orgId: string; amount: number; description: string; reference?: string }): Promise<CreditAccount> =>
    apiClient.post<{ data: CreditAccount }>(`/credit-accounts/deposit`, body).then(r => r.data.data),
};
