import { Router, Response, Request } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import { certificateService } from './certificate.service';
import { templateService } from './services/template.service';

// ============================================================
// Certificate Controller — 14 REST endpoints
// ============================================================

export const certificatesRouter = Router();

function handleError(err: any, res: Response) {
  const status  = err.statusCode ?? 500;
  const code    = err.code       ?? 'INTERNAL_ERROR';
  const message = err.message    ?? 'Internal server error';
  if (status >= 500) console.error('[Certs]', err);
  res.status(status).json({ status: 'error', code, message });
}

// ============================================================
// TEMPLATES — must be registered BEFORE /:id routes
// ============================================================

// GET /api/v1/certificates/templates
certificatesRouter.get('/templates', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await templateService.list(req.user!.tenantId, req.query.cooType as string | undefined);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/certificates/templates
certificatesRouter.post('/templates', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await templateService.create(req.user!.tenantId, req.body);
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// PATCH /api/v1/certificates/templates/:id
certificatesRouter.patch('/templates/:id', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await templateService.update(req.params.id, req.user!.tenantId, req.body);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/certificates/templates/:id/publish
certificatesRouter.post('/templates/:id/publish', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await templateService.publish(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/certificates/templates/:id/deprecate
certificatesRouter.post('/templates/:id/deprecate', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await templateService.deprecate(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// PUBLIC VERIFICATION — no auth required
// ============================================================

// GET /api/v1/certificates/verify/:certNo
certificatesRouter.get('/verify/:certNo', async (req: Request, res: Response) => {
  try {
    const method = (req.query.method as string) || 'CERT_NO_LOOKUP'; // G4: QR_SCAN | CERT_NO_LOOKUP | API
    const data = await certificateService.verify(
      req.params.certNo,
      req.ip ?? 'unknown',
      req.headers['user-agent'] as string | undefined,
      method,
    );
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// GENERATE
// ============================================================

// POST /api/v1/certificates/generate
certificatesRouter.post('/generate', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const { applicationId } = req.body;
    if (!applicationId) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAM', message: 'applicationId is required' });
      return;
    }
    const data = await certificateService.generate(applicationId, req.user!.tenantId, req.user!.id);
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// LIST
// ============================================================

// GET /api/v1/certificates
certificatesRouter.get('/', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await certificateService.list(req.user!.tenantId, {
      page:   req.query.page   ? Number(req.query.page)  : 1,
      limit:  req.query.limit  ? Number(req.query.limit) : 20,
      status: req.query.status as string | undefined,
    });
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// SINGLE CERTIFICATE OPERATIONS
// ============================================================

// GET /api/v1/certificates/:id
certificatesRouter.get('/:id', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await certificateService.getById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/certificates/:id/download
certificatesRouter.get('/:id/download', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { stream, fileName } = await certificateService.download(req.params.id, req.user!.tenantId, req.user!.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
    stream.pipe(res);
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/certificates/:id/qr
certificatesRouter.get('/:id/qr', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { stream, fileName } = await certificateService.getQrCode(req.params.id, req.user!.tenantId);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(fileName)}"`);
    stream.pipe(res);
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/certificates/:id/revoke
certificatesRouter.post('/:id/revoke', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const { reason } = req.body;
    if (!reason) {
      res.status(400).json({ status: 'error', code: 'MISSING_REASON', message: 'reason is required' });
      return;
    }
    const data = await certificateService.revoke(req.params.id, req.user!.tenantId, req.user!.id, reason);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/certificates/:id/amend
certificatesRouter.post('/:id/amend', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const { reason } = req.body;
    if (!reason) {
      res.status(400).json({ status: 'error', code: 'MISSING_REASON', message: 'reason is required' });
      return;
    }
    const data = await certificateService.amend(req.params.id, req.user!.tenantId, req.user!.id, reason);
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/certificates/:id/print-jobs
certificatesRouter.post('/:id/print-jobs', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await certificateService.createPrintJob(req.params.id, req.user!.tenantId, req.user!.id, req.body);
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/certificates/:id/print-jobs
certificatesRouter.get('/:id/print-jobs', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await certificateService.listPrintJobs(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// PATCH /api/v1/certificates/print-jobs/:jobId   — G5: update print job status
certificatesRouter.patch('/print-jobs/:jobId', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const { status } = req.body;
    const VALID = ['QUEUED', 'PRINTING', 'DONE', 'FAILED'];
    if (!status || !VALID.includes(status)) {
      res.status(400).json({ status: 'error', code: 'INVALID_STATUS', message: `status must be one of: ${VALID.join(', ')}` });
      return;
    }
    const data = await certificateService.updatePrintJobStatus(
      req.params.jobId,
      req.user!.tenantId,
      status as 'QUEUED' | 'PRINTING' | 'DONE' | 'FAILED',
    );
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/certificates/:id/verifications
certificatesRouter.get('/:id/verifications', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await certificateService.getVerifications(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});
