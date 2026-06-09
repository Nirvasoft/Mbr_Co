// lib/modules/compliance/compliance.controller.ts
// §17.3 — Compliance Report API
// Routes mounted at /api/v1/compliance
// ============================================================

import { Router, Response } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import { requirePermission } from '../admin/admin.guard';
import { complianceService } from './compliance.service';
import { RETENTION_POLICIES } from './retention-policy';

export const complianceRouter = Router();

// ── Error handler ─────────────────────────────────────────────

function handleError(err: any, res: Response) {
  const status  = err.statusCode ?? 500;
  const code    = err.code      ?? 'INTERNAL_ERROR';
  const message = err.message   ?? 'Internal server error';
  if (status >= 500) console.error('[Compliance]', err);
  res.status(status).json({ status: 'error', code, message });
}

// ── Routes ────────────────────────────────────────────────────

/**
 * GET /api/v1/compliance/audit-summary
 *
 * Returns an audit-trail summary for a date range.
 * Spec §17.3 response shape.
 *
 * Query params:
 *   from  ISO date string (default: first day of current month)
 *   to    ISO date string (default: now)
 *
 * Requires: audit.read permission
 */
complianceRouter.get(
  '/audit-summary',
  jwtAuthGuard,
  requirePermission('audit.read'),
  async (req: AuthRequest, res: Response) => {
    try {
      const now = new Date();
      const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1); // first of month

      const from = req.query.from ? new Date(req.query.from as string) : defaultFrom;
      const to   = req.query.to   ? new Date(req.query.to   as string) : now;

      if (isNaN(from.getTime()) || isNaN(to.getTime())) {
        return res.status(400).json({ status: 'error', code: 'INVALID_DATE', message: 'Invalid from or to date' });
      }
      if (from > to) {
        return res.status(400).json({ status: 'error', code: 'INVALID_RANGE', message: "'from' must be before 'to'" });
      }

      const data = await complianceService.auditSummary(req.user!.tenantId, from, to);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

/**
 * GET /api/v1/compliance/retention-policies
 *
 * Returns the retention policy definitions for display/documentation.
 * No sensitive data — requires audit.read.
 */
complianceRouter.get(
  '/retention-policies',
  jwtAuthGuard,
  requirePermission('audit.read'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const policies = Object.entries(RETENTION_POLICIES).map(([key, policy]) => ({
        entity:   key,
        duration: policy.years ? `${policy.years} year(s)` : `${policy.days} day(s)`,
        reason:   policy.reason,
      }));
      res.json({ status: 'success', data: policies });
    } catch (err) { handleError(err, res); }
  },
);

/**
 * POST /api/v1/compliance/retention/enforce
 *
 * Manually trigger data retention enforcement.
 * Requires: SUPER_ADMIN (admin.tenants permission)
 */
complianceRouter.post(
  '/retention/enforce',
  jwtAuthGuard,
  requirePermission('admin.tenants'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.query.tenantId as string | undefined;
      const stats = await complianceService.enforceRetention(tenantId);
      res.json({
        status:  'success',
        message: 'Retention enforcement complete',
        data:    stats,
      });
    } catch (err) { handleError(err, res); }
  },
);
