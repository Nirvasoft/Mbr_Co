import { Router, Response } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import { requirePermission } from '../admin/admin.guard';
import { IntegrationType, NotificationEvent } from '@prisma/client';
import {
  listWebhookEndpoints,
  getWebhookEndpoint,
  createWebhookEndpoint,
  updateWebhookEndpoint,
  deleteWebhookEndpoint,
  rotateWebhookSecret,
  sendTestWebhook,
  listDeliveries,
  retryDelivery,
  listIntegrationConfigs,
  getIntegrationConfig,
  upsertIntegrationConfig,
  toggleIntegrationConfig,
  listBatchJobs,
  getBatchJob,
  createBatchJob,
  cancelBatchJob,
  customsCertificateVerification,
} from './integration.service';

// ============================================================
// Module 14 — Integration Routers
// ============================================================

function handleError(err: any, res: Response) {
  const status = err.statusCode ?? 500;
  if (status >= 500) console.error('[Integration]', err);
  res.status(status).json({ status: 'error', code: err.code ?? 'INTERNAL_ERROR', message: err.message });
}

// ─── Customs Integration Router ──────────────────────────────
// Mounted at /api/integration/v1 (API key auth for B2B)
// ─────────────────────────────────────────────────────────────

export const customsIntegrationRouter = Router();

/**
 * API key auth middleware for the customs integration endpoint.
 * Customs authorities pass their API key in the Authorization header.
 */
async function apiKeyAuth(req: AuthRequest, res: Response, next: any) {
  const header = req.headers['authorization'] ?? '';
  const key = header.startsWith('Bearer ') ? header.slice(7) : header;
  if (!key) {
    return res.status(401).json({ status: 'error', code: 'UNAUTHORIZED', message: 'API key required.' });
  }

  try {
    const { prisma } = await import('../../common/db/prisma');
    const crypto = await import('crypto');
    const keyHash = crypto.createHash('sha256').update(key).digest('hex');
    const apiKey = await prisma.apiKey.findFirst({
      where: { keyHash, isActive: true },
    });
    if (!apiKey) {
      return res.status(401).json({ status: 'error', code: 'INVALID_API_KEY', message: 'Invalid or expired API key.' });
    }
    // Record last used
    await prisma.apiKey.update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } });
    (req as any).apiKeyId = apiKey.id;
    (req as any).apiKeyTenantId = apiKey.tenantId;
    next();
  } catch (err) {
    next(err);
  }
}

// POST /api/integration/v1/customs/certificate-verification
customsIntegrationRouter.post('/customs/certificate-verification', apiKeyAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { certificateNo, requestId, requestingAuthority, timestamp } = req.body;
    if (!certificateNo || !requestId) {
      return res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: 'certificateNo and requestId are required.' });
    }
    const result = await customsCertificateVerification({ certificateNo, requestId, requestingAuthority, timestamp });
    res.json(result);
  } catch (err) { handleError(err, res); }
});

// ─── Internal Integration Router ─────────────────────────────
// Mounted at /api/v1/integration (JWT auth)
// ─────────────────────────────────────────────────────────────

export const integrationRouter = Router();

// ── Webhook Endpoints ────────────────────────────────────────

// GET /integration/webhooks
integrationRouter.get('/webhooks', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await listWebhookEndpoints(req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /integration/webhooks
integrationRouter.post('/webhooks', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { url, events, description, headers, retryPolicy } = req.body;
      if (!url || !events?.length) {
        return res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: 'url and events[] are required.' });
      }
      const endpoint = await createWebhookEndpoint(req.user!.tenantId, { url, events, description, headers, retryPolicy });
      res.status(201).json({ status: 'success', data: endpoint });
    } catch (err) { handleError(err, res); }
  },
);

// GET /integration/webhooks/:id
integrationRouter.get('/webhooks/:id', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const ep = await getWebhookEndpoint(req.user!.tenantId, req.params.id);
      res.json({ status: 'success', data: ep });
    } catch (err) { handleError(err, res); }
  },
);

// PUT /integration/webhooks/:id
integrationRouter.put('/webhooks/:id', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const ep = await updateWebhookEndpoint(req.user!.tenantId, req.params.id, req.body);
      res.json({ status: 'success', data: ep });
    } catch (err) { handleError(err, res); }
  },
);

// DELETE /integration/webhooks/:id
integrationRouter.delete('/webhooks/:id', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      await deleteWebhookEndpoint(req.user!.tenantId, req.params.id);
      res.json({ status: 'success', data: { message: 'Webhook endpoint deleted.' } });
    } catch (err) { handleError(err, res); }
  },
);

// POST /integration/webhooks/:id/rotate-secret
integrationRouter.post('/webhooks/:id/rotate-secret', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await rotateWebhookSecret(req.user!.tenantId, req.params.id);
      res.json({ status: 'success', data: { secret: result.secret, message: 'Secret rotated. Store it securely — it will not be shown again.' } });
    } catch (err) { handleError(err, res); }
  },
);

// POST /integration/webhooks/:id/test
integrationRouter.post('/webhooks/:id/test', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await sendTestWebhook(req.user!.tenantId, req.params.id);
      res.json({ status: 'success', data: result });
    } catch (err) { handleError(err, res); }
  },
);

// GET /integration/webhooks/:id/deliveries
integrationRouter.get('/webhooks/:id/deliveries', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const limit  = Math.min(parseInt(req.query.limit  as string ?? '50',  10), 100);
      const offset = parseInt(req.query.offset as string ?? '0', 10);
      const data = await listDeliveries(req.user!.tenantId, req.params.id, limit, offset);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /integration/webhooks/:id/deliveries/:deliveryId/retry
integrationRouter.post('/webhooks/:id/deliveries/:deliveryId/retry', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await retryDelivery(req.user!.tenantId, req.params.id, req.params.deliveryId);
      res.json({ status: 'success', data: result });
    } catch (err) { handleError(err, res); }
  },
);

// ── Integration Configs ──────────────────────────────────────

// GET /integration/configs
integrationRouter.get('/configs', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await listIntegrationConfigs(req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// GET /integration/configs/:type
integrationRouter.get('/configs/:type', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await getIntegrationConfig(req.user!.tenantId, req.params.type as IntegrationType);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /integration/configs
integrationRouter.post('/configs', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { type, name, config } = req.body;
      if (!type || !name || !config) {
        return res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: 'type, name, config are required.' });
      }
      const data = await upsertIntegrationConfig(req.user!.tenantId, { type, name, config });
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// PATCH /integration/configs/:type/toggle
integrationRouter.patch('/configs/:type/toggle', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { isActive } = req.body;
      const data = await toggleIntegrationConfig(req.user!.tenantId, req.params.type as IntegrationType, Boolean(isActive));
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ── Batch Jobs ───────────────────────────────────────────────

// GET /integration/batch-jobs
integrationRouter.get('/batch-jobs', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const limit  = Math.min(parseInt(req.query.limit  as string ?? '20', 10), 100);
      const offset = parseInt(req.query.offset as string ?? '0', 10);
      const data = await listBatchJobs(req.user!.tenantId, limit, offset);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// GET /integration/batch-jobs/:id
integrationRouter.get('/batch-jobs/:id', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await getBatchJob(req.user!.tenantId, req.params.id);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /integration/batch-jobs
integrationRouter.post('/batch-jobs', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { type, inputKey } = req.body;
      if (!type) {
        return res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: 'type is required.' });
      }
      const data = await createBatchJob(req.user!.tenantId, {
        type,
        inputKey,
        createdBy: req.user!.userId,
      });
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /integration/batch-jobs/:id/cancel
integrationRouter.post('/batch-jobs/:id/cancel', jwtAuthGuard, requirePermission('admin.dashboard'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await cancelBatchJob(req.user!.tenantId, req.params.id);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);
