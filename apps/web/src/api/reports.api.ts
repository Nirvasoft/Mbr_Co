// ============================================================
// reports.api.ts — Module 13: Reporting & Analytics
// ============================================================

import { apiFetch } from './api-client';

const API = '/api/v1/reports';

async function reportFetch<T>(url: string): Promise<T> {
  return apiFetch<T>(url);
}

// ─── Types ────────────────────────────────────────────────────

export interface ReportFilter {
  from?: string;
  to?: string;
  cooType?: string;
  stepType?: string;   // GAP-4 fix
  groupBy?: 'day' | 'week' | 'month' | 'year';
}

// COO Issuance Summary
export interface IssuanceSummary {
  period: { from: string; to: string };
  summary: {
    totalApplications: number; totalIssued: number;
    totalRejected: number; totalRevoked: number;
    approvalRate: number; avgProcessingHours: number;
  };
  byMonth: Array<{ month: string; submitted: number; issued: number; rejected: number }>;
  byCooType: Array<{ cooType: string; count: number; percent: number }>;
  byDestination: Array<{ country: string; countryName: string; count: number }>;  // GAP-1 fix
  topHsCodes: Array<{ hsCode: string; description: string; count: number; percent: number }>;  // GAP-2 fix
  totalRevenue: number;
}

// SLA Performance
export interface SlaPerformanceReport {
  steps: Array<{
    stepName: string; stepType: string;
    slaHours: number;          // GAP-3 fix
    totalTasks: number;
    withinSla: number; breached: number;
    slaComplianceRate: number; avgDurationHours: number;
  }>;
}

// Revenue Report
export interface RevenueReport {
  period: { from: string; to: string };
  summary: {
    totalRevenue: number; totalInvoices: number;
    outstandingAmount: number; outstandingCount: number; overdueCount: number;
  };
  byMonth: Array<{ month: string; revenue: number; count: number }>;
  byType: Array<{ type: string; revenue: number }>;
}

// Approval Performance
export interface ApprovalPerformanceReport {
  period: { from: string; to: string };
  summary: { total: number; byStatus: Record<string, number>; overallApprovalRate: number };
  byMonth: Array<{ month: string; submitted: number; approved: number; rejected: number; approvalRate: number }>;
  byCooType: Array<{ cooType: string; total: number; issued: number; approvalRate: number }>;
  topRejectionReasons: Array<{ reason: string; count: number }>;
}

// HS Code Trends
export interface HsCodeTrendsReport {
  totalItems: number;
  topHsCodes: Array<{
    hsCode: string; description: string; count: number;
    percent: number; topOriginCriteria: string;
  }>;
}

// Member Analytics
export interface MemberAnalyticsReport {
  summary: { total: number; active: number; expired: number; suspended: number };
  byStatus: Array<{ status: string; count: number }>;
  byTier: Array<{ tier: string; count: number }>;
  expiryBuckets: { within30Days: number; within60Days: number; within90Days: number; beyond90Days: number };
  newMembersByMonth: Array<{ month: string; count: number }>;
}

// Fraud & Revocation (GAP-5a)
export interface FraudRevocationReport {
  period: { from: string; to: string };
  summary: { total: number };
  byMonth: Array<{ month: string; count: number }>;
  byReason: Array<{ reason: string; count: number }>;
  byCooType: Array<{ cooType: string; count: number }>;
  recentRevocations: Array<{
    id: string; certificateNo: string; cooType: string;
    issuedAt: string; revokedAt: string | null;
    revokeReason: string | null; applicationId: string;
  }>;
  recentAuditEvents: Array<{
    id: string; action: string; entityType: string | null;
    entityId: string | null; createdAt: string; ipAddress: string | null;
    user?: { id: string; email: string };
  }>;
}

// Customs Integration (GAP-5b stub)
export interface CustomsIntegrationReport {
  status: 'coming_soon' | 'available';
  message: string;
  plannedMetrics?: string[];
}

// ─── API functions ────────────────────────────────────────────

function toQuery(filter: ReportFilter): string {
  const q = new URLSearchParams();
  if (filter.from)    q.set('from',    filter.from);
  if (filter.to)      q.set('to',      filter.to);
  if (filter.cooType) q.set('cooType', filter.cooType);
  if (filter.groupBy) q.set('groupBy', filter.groupBy);
  return q.toString() ? `?${q}` : '';
}

export const reportsApi = {
  cooIssuanceSummary: (filter: ReportFilter) =>
    reportFetch<IssuanceSummary>(`${API}/coo-issuance-summary${toQuery(filter)}`),

  slaPerformance: (filter: ReportFilter) =>
    reportFetch<SlaPerformanceReport>(`${API}/sla-performance${toQuery(filter)}`),

  revenue: (filter: ReportFilter) =>
    reportFetch<RevenueReport>(`${API}/revenue${toQuery(filter)}`),

  approvalPerformance: (filter: ReportFilter) =>
    reportFetch<ApprovalPerformanceReport>(`${API}/approval-performance${toQuery(filter)}`),

  hsCodeTrends: (filter: ReportFilter) =>
    reportFetch<HsCodeTrendsReport>(`${API}/hs-code-trends${toQuery(filter)}`),

  memberAnalytics: (filter: ReportFilter) =>
    reportFetch<MemberAnalyticsReport>(`${API}/member-analytics${toQuery(filter)}`),

  fraudRevocation: (filter: ReportFilter) =>
    reportFetch<FraudRevocationReport>(`${API}/fraud-revocation${toQuery(filter)}`),

  customsIntegration: (filter: ReportFilter) =>
    reportFetch<CustomsIntegrationReport>(`${API}/customs-integration${toQuery(filter)}`),

  /** Build CSV export URL */
  csvUrl: (endpoint: string, filter: ReportFilter): string => {
    const q = new URLSearchParams({ format: 'csv' });
    if (filter.from)     q.set('from',    filter.from);
    if (filter.to)       q.set('to',      filter.to);
    if (filter.cooType)  q.set('cooType', filter.cooType);
    if (filter.stepType) q.set('stepType', filter.stepType);
    return `${API}/${endpoint}?${q}`;
  },
};
