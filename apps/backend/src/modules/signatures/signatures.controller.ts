import { Router, Response } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import { digitalSignatureService } from './digital-signature.service';

// ============================================================
// Signatures Controller — 7 REST endpoints
// ============================================================

export const signaturesRouter = Router();

function handleError(err: any, res: Response) {
  const status  = err.statusCode ?? 500;
  const code    = err.code       ?? 'INTERNAL_ERROR';
  const message = err.message    ?? 'Internal server error';
  if (status >= 500) console.error('[Signatures]', err);
  res.status(status).json({ status: 'error', code, message });
}

// ── Signing key management ──────────────────────────────────────────

// GET /api/v1/signatures/keys
signaturesRouter.get('/keys', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await digitalSignatureService.listKeys(req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/signatures/keys/generate
signaturesRouter.post('/keys/generate', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const { issuerName } = req.body;
    if (!issuerName) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAM', message: 'issuerName is required' });
      return;
    }
    const data = await digitalSignatureService.generateKey(req.user!.tenantId, issuerName, req.user!.id);
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/signatures/keys/import
signaturesRouter.post('/keys/import', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const { publicKeyPem, privateKeyPem, isDefault, type, ocspUrl, crlUrl } = req.body;
    if (!publicKeyPem || !privateKeyPem) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAMS', message: 'publicKeyPem and privateKeyPem are required' });
      return;
    }
    const data = await digitalSignatureService.importKey(req.user!.tenantId, req.user!.id, {
      publicKeyPem, privateKeyPem, isDefault, type, ocspUrl, crlUrl,
    });
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ── Certificate signing operations ──────────────────────────────────

// POST /api/v1/signatures/sign/:certId
signaturesRouter.post('/sign/:certId', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await digitalSignatureService.signCertificate(
      req.params.certId,
      req.user!.tenantId,
      req.user!.id,
    );
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/signatures/:certId
signaturesRouter.get('/:certId', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await digitalSignatureService.getForCertificate(req.params.certId, req.user!.tenantId);
    if (!data) {
      res.json({ status: 'success', data: null, message: 'Certificate has not been signed' });
      return;
    }
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/signatures/verify/:certId
signaturesRouter.post('/verify/:certId', jwtAuthGuard, async (req: AuthRequest, res) => {
  try {
    const data = await digitalSignatureService.verifySignature(
      req.params.certId,
      req.user!.tenantId,
      req.user!.id,
    );
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/signatures/download-signed/:certId
signaturesRouter.get('/download-signed/:certId', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { stream, fileName } = await digitalSignatureService.downloadSigned(
      req.params.certId,
      req.user!.tenantId,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
    stream.pipe(res);
  } catch (err) { handleError(err, res); }
});
