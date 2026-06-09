import { Router, Request, Response } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import { publicVerifyService, FraudAlertFilter } from './public-verify.service';
import { AlertStatus, AlertSeverity, FraudAlertType } from '@prisma/client';

// ============================================================
// Shared error handler
// ============================================================

function handleError(err: any, res: Response) {
  const status = err.statusCode ?? 500;
  const code = err.code ?? 'INTERNAL_ERROR';
  const message = err.message ?? 'Internal server error';
  if (status >= 500) console.error('[PublicVerify]', err);
  res.status(status).json({ status: 'error', code, message });
}

// ============================================================
// PUBLIC ROUTER — no auth required
// Mounted at: /api/public/v1
// ============================================================

export const publicVerifyRouter = Router();

// GET /api/public/v1/verify/:certificateNo
publicVerifyRouter.get('/verify/:certificateNo', async (req: Request, res: Response) => {
  try {
    const { certificateNo } = req.params;
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ?? req.ip ?? 'unknown';
    const ua = req.headers['user-agent'] as string | undefined;
    const data = await publicVerifyService.verifyByCertNo(certificateNo, ip, ua);
    res.json({ ...data });
  } catch (err) {
    handleError(err, res);
  }
});

// POST /api/public/v1/verify/qr-scan
publicVerifyRouter.post('/verify/qr-scan', async (req: Request, res: Response) => {
  try {
    const { qrPayload } = req.body;
    if (!qrPayload) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAM', message: 'qrPayload is required' });
      return;
    }
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ?? req.ip ?? 'unknown';
    const ua = req.headers['user-agent'] as string | undefined;
    const data = await publicVerifyService.verifyByQrPayload(qrPayload, ip, ua);
    res.json({ ...data });
  } catch (err) {
    handleError(err, res);
  }
});

// POST /api/public/v1/fraud-report
publicVerifyRouter.post('/fraud-report', async (req: Request, res: Response) => {
  try {
    const { reportType, description } = req.body;
    if (!reportType || !description) {
      res.status(400).json({
        status: 'error',
        code: 'MISSING_PARAM',
        message: 'reportType and description are required',
      });
      return;
    }
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ?? req.ip ?? 'unknown';
    const data = await publicVerifyService.submitFraudReport(req.body, ip);
    res.status(201).json({ status: 'success', data });
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// ADMIN FRAUD ALERTS ROUTER — JWT required
// Mounted at: /api/v1/fraud-alerts
// ============================================================

export const fraudAlertAdminRouter = Router();

// GET /api/v1/fraud-alerts
fraudAlertAdminRouter.get('/', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const filters: FraudAlertFilter = {
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      status: req.query.status as AlertStatus | undefined,
      severity: req.query.severity as AlertSeverity | undefined,
      alertType: req.query.alertType as FraudAlertType | undefined,
    };
    const data = await publicVerifyService.listFraudAlerts(req.user!.tenantId, filters);
    res.json({ status: 'success', data });
  } catch (err) {
    handleError(err, res);
  }
});

// GET /api/v1/fraud-alerts/stats
fraudAlertAdminRouter.get('/stats', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await publicVerifyService.getVerificationStats(req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) {
    handleError(err, res);
  }
});

// GET /api/v1/fraud-alerts/:id
fraudAlertAdminRouter.get('/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await publicVerifyService.getFraudAlertById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) {
    handleError(err, res);
  }
});

// PATCH /api/v1/fraud-alerts/:id
fraudAlertAdminRouter.patch('/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { status, resolution } = req.body;
    const VALID_STATUSES = ['OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED'];
    if (status && !VALID_STATUSES.includes(status)) {
      res.status(400).json({
        status: 'error',
        code: 'INVALID_STATUS',
        message: `status must be one of: ${VALID_STATUSES.join(', ')}`,
      });
      return;
    }
    const data = await publicVerifyService.updateFraudAlert(
      req.params.id,
      req.user!.tenantId,
      req.user!.id,
      { status, resolution },
    );
    res.json({ status: 'success', data });
  } catch (err) {
    handleError(err, res);
  }
});
