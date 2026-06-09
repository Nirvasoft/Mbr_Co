import { prisma } from '../../common/prisma/prisma.service';

// ============================================================
// Module 13 — Reporting & Analytics Service
// All queries are read-only aggregations over existing tables.
// ============================================================

// ─── Common filter ────────────────────────────────────────────

export interface ReportFilter {
  tenantId: string;
  from?: string;
  to?: string;
  cooType?: string;
  stepType?: string;   // GAP-4 fix
  groupBy?: 'day' | 'week' | 'month' | 'year';
  format?: 'json' | 'csv';
}

function dateRange(filter: ReportFilter) {
  const from = filter.from ? new Date(filter.from) : new Date(Date.now() - 365 * 86400000);
  const to   = filter.to   ? new Date(filter.to)   : new Date();
  return { from, to };
}

/** Bucket a Date into a YYYY-MM string (for month grouping). */
function toMonth(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Static ISO country name map (top trade partners)
const COUNTRY_NAMES: Record<string, string> = {
  MY: 'Malaysia', TH: 'Thailand', ID: 'Indonesia', VN: 'Vietnam', PH: 'Philippines',
  SG: 'Singapore', CN: 'China', JP: 'Japan', KR: 'South Korea', US: 'United States',
  EU: 'European Union', AU: 'Australia', IN: 'India', HK: 'Hong Kong', TW: 'Taiwan',
  BD: 'Bangladesh', LK: 'Sri Lanka', MM: 'Myanmar', KH: 'Cambodia', LA: 'Laos',
};

// ─── 1. COO Issuance Summary ──────────────────────────────────

export async function cooIssuanceSummary(filter: ReportFilter) {
  const { from, to } = dateRange(filter);
  const base: any = { tenantId: filter.tenantId, createdAt: { gte: from, lte: to } };
  if (filter.cooType) base.cooType = filter.cooType;

  const [apps, certs, invoiceRev] = await Promise.all([
    // All apps in range
    prisma.cooApplication.findMany({
      where: base,
      select: { id: true, status: true, cooType: true, createdAt: true, updatedAt: true, submittedAt: true, formData: true },
    }),
    // All certs in range (including revoked)
    prisma.cooCertificate.findMany({
      where: { tenantId: filter.tenantId, issuedAt: { gte: from, lte: to } },
      select: { id: true, issuedAt: true, isRevoked: true },
    }),
    // Revenue from paid invoices
    prisma.invoice.aggregate({
      where: { tenantId: filter.tenantId, status: 'PAID', paidAt: { gte: from, lte: to } },
      _sum: { totalAmount: true },
    }),
  ]);

  // HS code trends — extracted from formData JSON (no CooApplicationItem model)
  const hsData = await hsCodeTrends(filter);

  const totalApplications = apps.length;
  const totalIssued   = apps.filter(a => a.status === 'ISSUED').length;
  const totalRejected = apps.filter(a => a.status === 'REJECTED').length;
  const totalRevoked  = certs.filter(c => c.isRevoked).length;
  const approvalRate  = totalApplications > 0
    ? Math.round((totalIssued / totalApplications) * 1000) / 10 : 0;

  // Avg processing hours (submitted → status changed to ISSUED, use updatedAt as proxy)
  const processed = apps.filter(a => a.status === 'ISSUED' && a.submittedAt);
  const avgProcessingHours = processed.length > 0
    ? Math.round(processed.reduce((s, a) => s + (new Date(a.updatedAt).getTime() - new Date(a.submittedAt!).getTime()) / 3600000, 0) / processed.length * 10) / 10
    : 0;

  // Group by month (also tally revenue per month via join below)
  const monthMap: Record<string, { submitted: number; issued: number; rejected: number; revenue: number }> = {};
  for (const a of apps) {
    const key = toMonth(new Date(a.createdAt));
    if (!monthMap[key]) monthMap[key] = { submitted: 0, issued: 0, rejected: 0, revenue: 0 };
    monthMap[key].submitted++;
    if (a.status === 'ISSUED')   monthMap[key].issued++;
    if (a.status === 'REJECTED') monthMap[key].rejected++;
  }
  const byMonth = Object.entries(monthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, ...v }));

  // Group by COO type
  const typeMap: Record<string, number> = {};
  for (const a of apps) {
    typeMap[a.cooType as string] = (typeMap[a.cooType as string] ?? 0) + 1;
  }
  const byCooType = Object.entries(typeMap)
    .map(([cooType, count]) => ({ cooType, count, percent: Math.round((count / totalApplications) * 1000) / 10 || 0 }))
    .sort((a, b) => b.count - a.count);

  // GAP-1 fix: byDestination — extract from formData JSON
  const destMap: Record<string, number> = {};
  for (const a of apps) {
    const fd = a.formData as any;
    const country: string = fd?.destinationCountry ?? fd?.destination_country ?? fd?.importCountry ?? fd?.consigneeCountry ?? '';
    if (country) {
      destMap[country.toUpperCase()] = (destMap[country.toUpperCase()] ?? 0) + 1;
    }
  }
  const byDestination = Object.entries(destMap)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 20)
    .map(([country, count]) => ({
      country,
      countryName: COUNTRY_NAMES[country] ?? country,
      count,
    }));

  return {
    period: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
    summary: { totalApplications, totalIssued, totalRejected, totalRevoked, approvalRate, avgProcessingHours },
    byMonth,
    byCooType,
    byDestination,                               // GAP-1 fix
    topHsCodes: hsData.topHsCodes.slice(0, 5),   // GAP-2 fix: inline top-5 HS codes
    totalRevenue: Number(invoiceRev._sum?.totalAmount ?? 0),
  };
}

// ─── 2. SLA Performance ───────────────────────────────────────

export async function slaPerformance(filter: ReportFilter) {
  const { from, to } = dateRange(filter);
  const where: any = {
    instance: { tenantId: filter.tenantId },
    createdAt: { gte: from, lte: to },
  };
  // GAP-4 fix: stepType filter
  if (filter.stepType) where.stepType = filter.stepType;

  const tasks = await prisma.workflowTask.findMany({
    where,
    select: {
      stepKey: true, stepName: true, stepType: true,
      isSlaBreached: true, startedAt: true, completedAt: true, dueAt: true,
      // GAP-3 fix: join through instance → definition → steps to get slaHours
      instance: {
        select: {
          definition: {
            select: { steps: { select: { stepKey: true, slaHours: true } } },
          },
        },
      },
    },
  });

  // Build stepKey → slaHours lookup once
  const slaHoursMap: Record<string, number> = {};
  for (const t of tasks) {
    const steps = (t.instance as any)?.definition?.steps ?? [];
    for (const s of steps) {
      if (s.stepKey && s.slaHours != null) slaHoursMap[s.stepKey] = s.slaHours;
    }
  }

  const stepMap: Record<string, { total: number; breached: number; durationsMs: number[]; slaHours: number }> = {};
  for (const t of tasks) {
    const key = `${t.stepName}||${t.stepType}`;
    const sla = slaHoursMap[t.stepKey] ?? 0;
    if (!stepMap[key]) stepMap[key] = { total: 0, breached: 0, durationsMs: [], slaHours: sla };
    // keep the highest known slaHours (all tasks for same step share the same value)
    if (sla > stepMap[key].slaHours) stepMap[key].slaHours = sla;
    stepMap[key].total++;
    if (t.isSlaBreached) stepMap[key].breached++;
    if (t.startedAt && t.completedAt) {
      stepMap[key].durationsMs.push(new Date(t.completedAt).getTime() - new Date(t.startedAt).getTime());
    }
  }

  const steps = Object.entries(stepMap).map(([key, v]) => {
    const [stepName, stepType] = key.split('||');
    const withinSla = v.total - v.breached;
    const slaComplianceRate = v.total > 0 ? Math.round((withinSla / v.total) * 1000) / 10 : 100;
    const avgDurationHours = v.durationsMs.length > 0
      ? Math.round(v.durationsMs.reduce((s, d) => s + d, 0) / v.durationsMs.length / 3600000 * 10) / 10 : 0;
    return {
      stepName, stepType,
      slaHours: v.slaHours,    // GAP-3 fix: now populated
      totalTasks: v.total, withinSla, breached: v.breached,
      slaComplianceRate, avgDurationHours,
    };
  }).sort((a, b) => a.slaComplianceRate - b.slaComplianceRate);

  return { steps };
}

// ─── 3. Revenue Report ────────────────────────────────────────

export async function revenueReport(filter: ReportFilter) {
  const { from, to } = dateRange(filter);

  const [invoices, outstanding, overdue] = await Promise.all([
    prisma.invoice.findMany({
      where: { tenantId: filter.tenantId, status: 'PAID', paidAt: { gte: from, lte: to } },
      select: { totalAmount: true, paidAt: true, type: true },
    }),
    prisma.invoice.aggregate({
      where: { tenantId: filter.tenantId, status: 'PENDING' },
      _sum: { totalAmount: true }, _count: true,
    }),
    prisma.invoice.count({
      where: { tenantId: filter.tenantId, status: 'PENDING', dueDate: { lt: new Date() } },
    }),
  ]);

  const totalRevenue = invoices.reduce((s, i) => s + Number(i.totalAmount), 0);

  const monthMap: Record<string, { revenue: number; count: number }> = {};
  for (const inv of invoices) {
    if (!inv.paidAt) continue;
    const key = toMonth(new Date(inv.paidAt));
    if (!monthMap[key]) monthMap[key] = { revenue: 0, count: 0 };
    monthMap[key].revenue += Number(inv.totalAmount);
    monthMap[key].count++;
  }
  const byMonth = Object.entries(monthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, revenue: Math.round(v.revenue * 100) / 100, count: v.count }));

  const typeMap: Record<string, number> = {};
  for (const inv of invoices) {
    typeMap[inv.type as string] = (typeMap[inv.type as string] ?? 0) + Number(inv.totalAmount);
  }
  const byType = Object.entries(typeMap).map(([type, revenue]) => ({ type, revenue: Math.round(revenue * 100) / 100 }));

  return {
    period: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
    summary: {
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      totalInvoices: invoices.length,
      outstandingAmount: Number(outstanding._sum?.totalAmount ?? 0),
      outstandingCount: outstanding._count,
      overdueCount: overdue,
    },
    byMonth,
    byType,
  };
}

// ─── 4. Approval Performance ─────────────────────────────────

export async function approvalPerformance(filter: ReportFilter) {
  const { from, to } = dateRange(filter);
  const base: any = { tenantId: filter.tenantId, createdAt: { gte: from, lte: to } };

  const apps = await prisma.cooApplication.findMany({
    where: base,
    select: { status: true, cooType: true, createdAt: true, updatedAt: true, submittedAt: true },
  });

  const total = apps.length;
  const byStatus: Record<string, number> = {};
  for (const a of apps) {
    byStatus[a.status as string] = (byStatus[a.status as string] ?? 0) + 1;
  }

  // Note: CooApplication has no rejectionReason field; use audit log as fallback
  const topRejectionReasons: { reason: string; count: number }[] = [];

  const typeApproval: Record<string, { total: number; issued: number }> = {};
  for (const a of apps) {
    const ct = a.cooType as string;
    if (!typeApproval[ct]) typeApproval[ct] = { total: 0, issued: 0 };
    typeApproval[ct].total++;
    if (a.status === 'ISSUED') typeApproval[ct].issued++;
  }
  const byCooType = Object.entries(typeApproval).map(([cooType, v]) => ({
    cooType, total: v.total, issued: v.issued,
    approvalRate: v.total > 0 ? Math.round((v.issued / v.total) * 1000) / 10 : 0,
  }));

  const monthMap: Record<string, { submitted: number; approved: number; rejected: number }> = {};
  for (const a of apps) {
    const key = toMonth(new Date(a.createdAt));
    if (!monthMap[key]) monthMap[key] = { submitted: 0, approved: 0, rejected: 0 };
    monthMap[key].submitted++;
    if (a.status === 'ISSUED')   monthMap[key].approved++;
    if (a.status === 'REJECTED') monthMap[key].rejected++;
  }
  const byMonth = Object.entries(monthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, ...v, approvalRate: v.submitted > 0 ? Math.round((v.approved / v.submitted) * 1000) / 10 : 0 }));

  return {
    period: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
    summary: { total, byStatus, overallApprovalRate: total > 0 ? Math.round(((byStatus['ISSUED'] ?? 0) / total) * 1000) / 10 : 0 },
    byMonth,
    byCooType,
    topRejectionReasons,
  };
}

// ─── 5. HS Code Trends ────────────────────────────────────────

export async function hsCodeTrends(filter: ReportFilter) {
  // CooApplicationItem model does not exist — extract HS codes from formData JSON
  const { from, to } = dateRange(filter);

  const apps = await prisma.cooApplication.findMany({
    where: { tenantId: filter.tenantId, createdAt: { gte: from, lte: to } },
    select: { formData: true },
  });

  // Extract hsCode arrays from formData.items / formData.goods / etc.
  const items: Array<{ hsCode: string; description: string; originCriteria: string }> = [];
  for (const app of apps) {
    const fd = app.formData as any;
    const goods = fd?.items ?? fd?.goods ?? fd?.lineItems ?? fd?.hsItems ?? [];
    if (Array.isArray(goods)) {
      for (const g of goods) {
        if (g?.hsCode) {
          items.push({
            hsCode: String(g.hsCode),
            description: g.description ?? g.desc ?? '',
            originCriteria: g.originCriteria ?? g.origin_criteria ?? 'N/A',
          });
        }
      }
    }
  }

  const codeMap: Record<string, { count: number; description: string; criteria: Record<string, number> }> = {};
  for (const item of items) {
    const code = item.hsCode;
    if (!codeMap[code]) codeMap[code] = { count: 0, description: item.description ?? '', criteria: {} };
    codeMap[code].count++;
    const crit = (item as any).originCriteria ?? 'UNKNOWN';
    codeMap[code].criteria[crit] = (codeMap[code].criteria[crit] ?? 0) + 1;
  }

  const totalItems = items.length;
  const topHsCodes = Object.entries(codeMap)
    .sort(([, a], [, b]) => b.count - a.count)
    .slice(0, 20)
    .map(([hsCode, v]) => ({
      hsCode,
      description: v.description,
      count: v.count,
      percent: totalItems > 0 ? Math.round((v.count / totalItems) * 1000) / 10 : 0,
      topOriginCriteria: Object.entries(v.criteria).sort(([, a], [, b]) => b - a)[0]?.[0] ?? 'N/A',
    }));

  return { totalItems, topHsCodes };
}

// ─── 6. Member Analytics ─────────────────────────────────────

export async function memberAnalytics(filter: ReportFilter) {
  const { tenantId } = filter;

  const memberships = await prisma.membership.findMany({
    where: { tenantId },
    select: { status: true, tier: true, startDate: true, endDate: true, createdAt: true },
  });

  const total = memberships.length;
  const byStatus: Record<string, number> = {};
  const byTier: Record<string, number> = {};

  for (const m of memberships) {
    byStatus[m.status as string] = (byStatus[m.status as string] ?? 0) + 1;
    byTier[m.tier as string] = (byTier[m.tier as string] ?? 0) + 1;
  }

  const now = new Date();
  const active = memberships.filter(m => m.status === 'ACTIVE' && m.endDate);
  const expiryBuckets = { within30Days: 0, within60Days: 0, within90Days: 0, beyond90Days: 0 };
  for (const m of active) {
    const days = Math.ceil((new Date(m.endDate!).getTime() - now.getTime()) / 86400000);
    if (days <= 30) expiryBuckets.within30Days++;
    else if (days <= 60) expiryBuckets.within60Days++;
    else if (days <= 90) expiryBuckets.within90Days++;
    else expiryBuckets.beyond90Days++;
  }

  const { from, to } = dateRange(filter);
  const newByMonth: Record<string, number> = {};
  for (const m of memberships) {
    if (new Date(m.createdAt) >= from && new Date(m.createdAt) <= to) {
      const key = toMonth(new Date(m.createdAt));
      newByMonth[key] = (newByMonth[key] ?? 0) + 1;
    }
  }
  const newMembersByMonth = Object.entries(newByMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count }));

  return {
    summary: { total, active: byStatus['ACTIVE'] ?? 0, expired: byStatus['EXPIRED'] ?? 0, suspended: byStatus['SUSPENDED'] ?? 0 },
    byStatus: Object.entries(byStatus).map(([status, count]) => ({ status, count })),
    byTier: Object.entries(byTier).map(([tier, count]) => ({ tier, count })),
    expiryBuckets,
    newMembersByMonth,
  };
}

// ─── 7. Fraud & Revocation (GAP-5a fix) ──────────────────────

export async function fraudRevocationReport(filter: ReportFilter) {
  const { from, to } = dateRange(filter);

  const [revokedCerts, revocationAuditLogs] = await Promise.all([
    // Revoked certificates in period
    prisma.cooCertificate.findMany({
      where: {
        tenantId: filter.tenantId,
        isRevoked: true,
        revokedAt: { gte: from, lte: to },
      },
      select: {
        id: true, certificateNo: true,
        issuedAt: true, revokedAt: true, revokedBy: true,
        revokeReason: true, applicationId: true,
        application: { select: { cooType: true } },
      },
      orderBy: { revokedAt: 'desc' },
    }),
    // Audit log entries for revocation/fraud actions
    prisma.auditLog.findMany({
      where: {
        tenantId: filter.tenantId,
        createdAt: { gte: from, lte: to },
        action: { contains: 'REVOK', mode: 'insensitive' },
      },
      select: {
        id: true, action: true, entityType: true, entityId: true,
        createdAt: true, ipAddress: true,
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);

  const total = revokedCerts.length;

  // Group by month
  const monthMap: Record<string, number> = {};
  for (const c of revokedCerts) {
    if (!c.revokedAt) continue;
    const key = toMonth(new Date(c.revokedAt));
    monthMap[key] = (monthMap[key] ?? 0) + 1;
  }
  const byMonth = Object.entries(monthMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count }));

  // Group by revocation reason
  const reasonMap: Record<string, number> = {};
  for (const c of revokedCerts) {
    const r = c.revokeReason ?? 'UNSPECIFIED';
    reasonMap[r] = (reasonMap[r] ?? 0) + 1;
  }
  const byReason = Object.entries(reasonMap)
    .sort(([, a], [, b]) => b - a)
    .map(([reason, count]) => ({ reason, count }));

  // Group by COO type (via joined application)
  const typeMap: Record<string, number> = {};
  for (const c of revokedCerts) {
    const ct = (c as any).application?.cooType ?? 'UNKNOWN';
    typeMap[ct] = (typeMap[ct] ?? 0) + 1;
  }
  const byCooType = Object.entries(typeMap)
    .sort(([, a], [, b]) => b - a)
    .map(([cooType, count]) => ({ cooType, count }));

  return {
    period: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
    summary: { total },
    byMonth,
    byReason,
    byCooType,
    recentRevocations: revokedCerts.slice(0, 20),
    recentAuditEvents: revocationAuditLogs,
  };
}

// ─── 8. Customs Integration (GAP-5b — stub until Module 14) ──

export async function customsIntegrationReport(_filter: ReportFilter) {
  return {
    status: 'coming_soon',
    message: 'Customs Integration reporting will be available after Module 14 (Integration Layer) is implemented.',
    plannedMetrics: ['certificateVerificationRequests', 'apiErrorRate', 'avgResponseTimeMs', 'topRequestingAuthorities'],
  };
}

// ─── CSV helper ───────────────────────────────────────────────

export function toCsvString(rows: Record<string, any>[], columns: string[]): string {
  const header = columns.join(',');
  const lines = rows.map(row =>
    columns.map(c => `"${String(row[c] ?? '').replace(/"/g, '""')}"`).join(','),
  );
  return [header, ...lines].join('\n');
}
