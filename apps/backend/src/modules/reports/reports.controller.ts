import { Router, Response } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import { requirePermission } from '../admin/admin.guard';
import {
  cooIssuanceSummary,
  slaPerformance,
  revenueReport,
  approvalPerformance,
  hsCodeTrends,
  memberAnalytics,
  fraudRevocationReport,
  customsIntegrationReport,
  toCsvString,
  ReportFilter,
} from './reports.service';

// ============================================================
// Module 13 — Reports Router
// Mounted at /api/v1/reports
// ============================================================

export const reportsRouter = Router();

function buildFilter(req: AuthRequest): ReportFilter {
  return {
    tenantId: req.user!.tenantId,
    from:      req.query.from      as string | undefined,
    to:        req.query.to        as string | undefined,
    cooType:   req.query.cooType   as string | undefined,
    stepType:  req.query.stepType  as string | undefined,  // GAP-4 fix
    groupBy:   (req.query.groupBy  as any) ?? 'month',
    format:    (req.query.format   as any) ?? 'json',
  };
}

function handleError(err: any, res: Response) {
  const status = err.statusCode ?? 500;
  if (status >= 500) console.error('[Reports]', err);
  res.status(status).json({ status: 'error', code: err.code ?? 'INTERNAL_ERROR', message: err.message });
}

// ─── 1. COO Issuance Summary ──────────────────────────────────
// GET /reports/coo-issuance-summary
reportsRouter.get('/coo-issuance-summary', jwtAuthGuard, requirePermission('applications.read'),
  async (req: AuthRequest, res: Response) => {
    try {
      const filter = buildFilter(req);
      const data = await cooIssuanceSummary(filter);

      if (filter.format === 'csv') {
        const csv = toCsvString(data.byMonth, ['month', 'submitted', 'issued', 'rejected', 'revenue']);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="coo-issuance-${Date.now()}.csv"`);
        return res.send(csv);
      }
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ─── 2. SLA Performance ───────────────────────────────────────
// GET /reports/sla-performance
reportsRouter.get('/sla-performance', jwtAuthGuard, requirePermission('audit.read'),
  async (req: AuthRequest, res: Response) => {
    try {
      const filter = buildFilter(req);
      const data = await slaPerformance(filter);

      if (filter.format === 'csv') {
        const csv = toCsvString(data.steps, ['stepName', 'stepType', 'totalTasks', 'withinSla', 'breached', 'slaComplianceRate', 'avgDurationHours']);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="sla-performance-${Date.now()}.csv"`);
        return res.send(csv);
      }
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ─── 3. Revenue Report ────────────────────────────────────────
// GET /reports/revenue
reportsRouter.get('/revenue', jwtAuthGuard, requirePermission('billing.read'),
  async (req: AuthRequest, res: Response) => {
    try {
      const filter = buildFilter(req);
      const data = await revenueReport(filter);

      if (filter.format === 'csv') {
        const csv = toCsvString(data.byMonth, ['month', 'revenue', 'count']);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="revenue-${Date.now()}.csv"`);
        return res.send(csv);
      }
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ─── 4. Approval Performance ─────────────────────────────────
// GET /reports/approval-performance
reportsRouter.get('/approval-performance', jwtAuthGuard, requirePermission('applications.read'),
  async (req: AuthRequest, res: Response) => {
    try {
      const filter = buildFilter(req);
      const data = await approvalPerformance(filter);

      if (filter.format === 'csv') {
        const csv = toCsvString(data.byMonth, ['month', 'submitted', 'approved', 'rejected', 'approvalRate']);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="approval-performance-${Date.now()}.csv"`);
        return res.send(csv);
      }
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ─── 5. HS Code Trends ────────────────────────────────────────
// GET /reports/hs-code-trends
reportsRouter.get('/hs-code-trends', jwtAuthGuard, requirePermission('applications.read'),
  async (req: AuthRequest, res: Response) => {
    try {
      const filter = buildFilter(req);
      const data = await hsCodeTrends(filter);

      if (filter.format === 'csv') {
        const csv = toCsvString(data.topHsCodes, ['hsCode', 'description', 'count', 'percent', 'topOriginCriteria']);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="hs-code-trends-${Date.now()}.csv"`);
        return res.send(csv);
      }
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ─── 6. Member Analytics ─────────────────────────────────────
// GET /reports/member-analytics
reportsRouter.get('/member-analytics', jwtAuthGuard, requirePermission('members.read'),
  async (req: AuthRequest, res: Response) => {
    try {
      const filter = buildFilter(req);
      const data = await memberAnalytics(filter);

      if (filter.format === 'csv') {
        const csv = toCsvString(data.byTier, ['tier', 'count']);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="member-analytics-${Date.now()}.csv"`);
        return res.send(csv);
      }
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ─── 7. Fraud & Revocation (GAP-5a fix) ──────────────────────
// GET /reports/fraud-revocation
reportsRouter.get('/fraud-revocation', jwtAuthGuard, requirePermission('audit.read'),
  async (req: AuthRequest, res: Response) => {
    try {
      const filter = buildFilter(req);
      const data = await fraudRevocationReport(filter);

      if (filter.format === 'csv') {
        const csv = toCsvString(
          (data.recentRevocations as any[]).map(c => ({
            certificateNo: c.certificateNo, cooType: c.cooType,
            revokedAt: c.revokedAt, revokeReason: c.revokeReason ?? '',
          })),
          ['certificateNo', 'cooType', 'revokedAt', 'revokeReason'],
        );
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="fraud-revocation-${Date.now()}.csv"`);
        return res.send(csv);
      }
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ─── 8. Customs Integration (GAP-5b — stub) ──────────────────
// GET /reports/customs-integration
reportsRouter.get('/customs-integration', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const filter = buildFilter(req);
      const data = await customsIntegrationReport(filter);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);
