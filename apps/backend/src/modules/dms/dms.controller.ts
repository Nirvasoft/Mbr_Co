import { Router, Response } from 'express';
import multer from 'multer';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import { dmsService } from './dms.service';
import { storageService } from './services/storage.service';
import { retentionService } from './services/retention.service';

// ============================================================
// DMS Controller — Document Management REST endpoints
// ============================================================

export const dmsRouter = Router();

// ── Multer: memory storage (max 50MB) ─────────────────────────
const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 50 * 1024 * 1024 }, // 50 MB
  fileFilter: (_req, file, cb) => {
    // Allow common document MIME types
    const allowed = [
      'application/pdf',
      'image/jpeg', 'image/png', 'image/tiff', 'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain', 'text/csv',
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(Object.assign(new Error(`Unsupported file type: ${file.mimetype}`), { statusCode: 415 }) as any, false);
    }
  },
});

// ── Error helper ───────────────────────────────────────────────
function handleError(err: any, res: Response) {
  const status  = err.statusCode ?? 500;
  const code    = err.code       ?? 'INTERNAL_ERROR';
  const message = err.message    ?? 'Internal server error';
  if (status >= 500) console.error('[DMS]', err);
  res.status(status).json({ status: 'error', code, message });
}

// ============================================================
// POST /api/v1/documents/upload   — Upload a new document
// ============================================================
dmsRouter.post(
  '/upload',
  jwtAuthGuard,
  upload.single('file'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ status: 'error', code: 'NO_FILE', message: 'No file uploaded' });
        return;
      }
      if (!req.body.type) {
        res.status(400).json({ status: 'error', code: 'MISSING_TYPE', message: 'Document type is required' });
        return;
      }

      const data = await dmsService.upload(
        req.file,
        {
          type:          req.body.type,
          subType:       req.body.subType,
          name:          req.body.name,
          description:   req.body.description,
          applicationId: req.body.applicationId,
          orgId:         req.body.orgId,
          tags:          req.body.tags ? JSON.parse(req.body.tags) : undefined,
        },
        req.user!.tenantId,
        req.user!.id,
        req.ip,
        req.headers['user-agent'] as string | undefined,   // G4
      );

      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/documents   — List documents
// ============================================================
dmsRouter.get(
  '/',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await dmsService.list(req.user!.tenantId, {
        applicationId: req.query.applicationId as string | undefined,
        orgId:         req.query.orgId         as string | undefined,
        type:          req.query.type           as string | undefined,
        status:        req.query.status         as string | undefined,
        page:          req.query.page  ? Number(req.query.page)  : 1,
        limit:         req.query.limit ? Number(req.query.limit) : 20,
      });
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/documents/:id   — Get document metadata
// ============================================================
dmsRouter.get(
  '/:id',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await dmsService.getById(
        req.params.id, req.user!.tenantId, req.user!.id,
        req.ip, req.headers['user-agent'] as string | undefined,   // G4
      );
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/documents/:id/download   — Stream file
// ============================================================
dmsRouter.get(
  '/:id/download',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const { stream, mimeType, originalName } = await dmsService.getStream(
        req.params.id, req.user!.tenantId, req.user!.id,
        req.ip, req.headers['user-agent'] as string | undefined,   // G4
      );
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(originalName)}"`);
      stream.pipe(res);
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/documents/:id/ocr-result   — OCR result
// ============================================================
dmsRouter.get(
  '/:id/ocr-result',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await dmsService.getOcrResult(req.params.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/documents/:id/versions   — Version history
// ============================================================
dmsRouter.get(
  '/:id/versions',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await dmsService.getVersions(req.params.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/documents/:id/access-log   — Access audit trail
// ============================================================
dmsRouter.get(
  '/:id/access-log',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await dmsService.getAccessLog(req.params.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// POST /api/v1/documents/:id/replace   — Replace with new version
// ============================================================
dmsRouter.post(
  '/:id/replace',
  jwtAuthGuard,
  upload.single('file'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ status: 'error', code: 'NO_FILE', message: 'No file uploaded' });
        return;
      }
      const data = await dmsService.replace(
        req.params.id, req.file,
        { changeNote: req.body.changeNote },
        req.user!.tenantId, req.user!.id,
        req.ip, req.headers['user-agent'] as string | undefined,   // G4
      );
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// DELETE /api/v1/documents/:id   — Soft delete
// ============================================================
dmsRouter.delete(
  '/:id',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      await dmsService.delete(req.params.id, req.user!.tenantId, req.user!.id);
      res.json({ status: 'success', data: { deleted: true } });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// PATCH /api/v1/documents/:id   — Update metadata (G6)
// Updates name, description, tags, retentionPolicy, retainUntil
// ============================================================
dmsRouter.patch(
  '/:id',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const { name, description, tags, retentionPolicy, retainUntil } = req.body;
      const data = await dmsService.updateMetadata(
        req.params.id,
        req.user!.tenantId,
        req.user!.id,
        { name, description, tags, retentionPolicy, retainUntil },
      );
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/documents/:id/retention-preview   — Upcoming retention actions (G5)
// ============================================================
dmsRouter.get(
  '/retention-preview',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const days = req.query.days ? Number(req.query.days) : 30;
      const data = await retentionService.preview(req.user!.tenantId, days);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// POST /api/v1/documents/retention/enforce   — Trigger enforcement manually (Admin)
// ============================================================
dmsRouter.post(
  '/retention/enforce',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const stats = await retentionService.enforce(req.user!.tenantId);
      res.json({ status: 'success', data: stats });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/documents/file/:key   — Serve raw file by key (internal)
// Used by storageService.getSignedUrl() for local dev
// ============================================================
dmsRouter.get(
  '/file/:key(*)',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const key    = req.params.key;
      const stream = storageService.getStream(key);
      stream.pipe(res);
    } catch (err) { handleError(err, res); }
  },
);
