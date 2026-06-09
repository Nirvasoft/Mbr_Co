import { Router, Request, Response, NextFunction } from 'express';
import { authService } from './auth.service';
import {
  LoginDto, MfaVerifyDto, RefreshTokenDto, LogoutDto,
  ForgotPasswordDto, ResetPasswordDto, ChangePasswordDto,
} from './dto/auth.dto';
import { jwtAuthGuard, rolesGuard, tenantGuard, AuthRequest } from './guards/auth.guard';
import {
  loginRateLimiter,
  otpSendRateLimiter,
  passwordResetRateLimiter,
} from '../../common/middleware/rate-limit.middleware';
import { deviceService } from './services/device.service';
import { apiKeyService } from './services/apikey.service';
import { logger } from '../../common/utils/logger';



export const authRouter = Router();

// ---- Helper: validate Zod DTO ----
function validateBody<T>(schema: { safeParse: (d: unknown) => any }) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        status: 'error',
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        errors: result.error.flatten().fieldErrors,
      });
      return;
    }
    req.body = result.data;
    next();
  };
}

// ---- Error handler ----
function handleError(err: any, res: Response) {
  if (err.name === 'AuthError') {
    res.status(err.statusCode || 401).json({
      status: 'error',
      code: err.code,
      message: err.message,
      data: err.data,
    });
    return;
  }
  logger.error('Auth controller error', { error: err.message, stack: err.stack });
  res.status(500).json({ status: 'error', code: 'INTERNAL_ERROR', message: 'Internal server error.' });
}

// ============================================================
// POST /api/v1/auth/login
// ============================================================
authRouter.post(
  '/login',
  loginRateLimiter,
  validateBody(LoginDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.tenant?.id;
      if (!tenantId) {
        res.status(400).json({ status: 'error', code: 'TENANT_REQUIRED', message: 'Tenant not found.' });
        return;
      }
      const result = await authService.login(
        req.body,
        req.ip || '0.0.0.0',
        req.headers['user-agent'] || '',
        tenantId,
      );
      res.status(200).json(result);
    } catch (err) {
      handleError(err, res);
    }
  },
);

// ============================================================
// POST /api/v1/auth/mfa/verify
// ============================================================
authRouter.post(
  '/mfa/verify',
  validateBody(MfaVerifyDto),
  async (req: Request, res: Response) => {
    try {
      const result = await authService.verifyMfa(
        req.body,
        req.ip || '0.0.0.0',
        req.headers['user-agent'] || '',
      );
      res.status(200).json(result);
    } catch (err) {
      handleError(err, res);
    }
  },
);

// ============================================================
// POST /api/v1/auth/refresh
// ============================================================
authRouter.post(
  '/refresh',
  validateBody(RefreshTokenDto),
  async (req: Request, res: Response) => {
    try {
      const result = await authService.refreshToken(req.body, req.ip || '0.0.0.0');
      res.status(200).json(result);
    } catch (err) {
      handleError(err, res);
    }
  },
);

// ============================================================
// POST /api/v1/auth/logout
// ============================================================
authRouter.post(
  '/logout',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const dto = LogoutDto.parse(req.body);
      const result = await authService.logout(
        req.user!.sessionId,
        req.user!.id,
        dto.allDevices,
        req.ip || '0.0.0.0',
        req.headers['user-agent'] || '',
      );
      res.status(200).json(result);
    } catch (err) {
      handleError(err, res);
    }
  },
);

// ============================================================
// GET /api/v1/auth/me
// ============================================================
authRouter.get('/me', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { PrismaClient } = await import('@prisma/client');
    const { prisma } = await import('../../common/prisma/prisma.service');
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { roles: { include: { role: true } } },
    });
    if (!user) {
      res.status(404).json({ status: 'error', code: 'NOT_FOUND', message: 'User not found.' });
      return;
    }
    res.json({
      status: 'success',
      data: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        mfaEnabled: user.mfaEnabled,
        mfaMethod: user.mfaMethod,
        isEmailVerified: user.isEmailVerified,
        roles: user.roles.map((ur) => ur.role.code),
      },
    });
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// GET /api/v1/auth/sso/providers
// ============================================================
authRouter.get('/sso/providers', async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant?.id || '';
    const result = await authService.getSsoProviders(tenantId);
    res.json(result);
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// GET /api/v1/auth/sso/:provider/redirect  (stub)
// ============================================================
authRouter.get('/sso/:provider/redirect', (req: Request, res: Response) => {
  res.status(501).json({
    status: 'error',
    code: 'NOT_IMPLEMENTED',
    message: `SSO with ${req.params.provider} is not yet configured.`,
  });
});

// ============================================================
// POST /api/v1/auth/sso/:provider/callback  (stub)
// ============================================================
authRouter.post('/sso/:provider/callback', (req: Request, res: Response) => {
  res.status(501).json({
    status: 'error',
    code: 'NOT_IMPLEMENTED',
    message: `SSO callback for ${req.params.provider} is not yet configured.`,
  });
});

// ============================================================
// GET /api/v1/auth/sessions  (list active sessions)
// ============================================================
authRouter.get('/sessions', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { sessionService } = await import('./services/session.service');
    const sessions = await sessionService.listUserSessions(req.user!.id);
    res.json({ status: 'success', data: sessions });
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// DELETE /api/v1/auth/sessions/:sessionId  (revoke a session)
// ============================================================
authRouter.delete('/sessions/:sessionId', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { sessionService } = await import('./services/session.service');
    await sessionService.revokeSession(req.params.sessionId, 'USER_REVOKED');
    res.json({ status: 'success', message: 'Session revoked.' });
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// GET /api/v1/auth/devices
// ============================================================
authRouter.get('/devices', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const devices = await deviceService.listUserDevices(req.user!.id);
    res.json({ status: 'success', data: devices });
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// DELETE /api/v1/auth/devices/:deviceId
// ============================================================
authRouter.delete('/devices/:deviceId', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    await deviceService.revokeDevice(req.user!.id, req.params.deviceId);
    res.json({ status: 'success', message: 'Device removed.' });
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// POST /api/v1/auth/password/forgot
// ============================================================
authRouter.post(
  '/password/forgot',
  passwordResetRateLimiter,
  validateBody(ForgotPasswordDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.tenant?.id || '';
      const result = await authService.forgotPassword(req.body, tenantId, req.ip || '0.0.0.0');
      res.json(result);
    } catch (err) {
      handleError(err, res);
    }
  },
);

// ============================================================
// POST /api/v1/auth/password/reset
// ============================================================
authRouter.post(
  '/password/reset',
  validateBody(ResetPasswordDto),
  async (req: Request, res: Response) => {
    try {
      const result = await authService.resetPassword(req.body, req.ip || '0.0.0.0');
      res.json(result);
    } catch (err) {
      handleError(err, res);
    }
  },
);

// ============================================================
// POST /api/v1/auth/password/change  (authenticated)
// ============================================================
authRouter.post(
  '/password/change',
  jwtAuthGuard,
  validateBody(ChangePasswordDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await authService.changePassword(
        req.body,
        req.user!.id,
        req.user!.sessionId,
        req.user!.tenantId,
        req.ip || '0.0.0.0',
        req.headers['user-agent'] || '',
      );
      res.json(result);
    } catch (err) {
      handleError(err, res);
    }
  },
);

// ============================================================
// POST /api/v1/auth/mfa/enroll  — begin TOTP enrollment
// ============================================================
authRouter.post('/mfa/enroll', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const result = await authService.enrollMfaTotp(req.user!.id);
    res.json(result);
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// POST /api/v1/auth/mfa/enroll/confirm  — verify TOTP and activate
// ============================================================
authRouter.post('/mfa/enroll/confirm', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.body;
    if (!code || typeof code !== 'string') {
      res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: '`code` is required.' });
      return;
    }
    const result = await authService.confirmMfaTotp(
      req.user!.id,
      code,
      req.user!.tenantId,
      req.ip || '0.0.0.0',
    );
    res.json(result);
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// DELETE /api/v1/auth/mfa/enroll  — disable MFA
// ============================================================
authRouter.delete('/mfa/enroll', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { password } = req.body;
    if (!password) {
      res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: '`password` is required to disable MFA.' });
      return;
    }
    const result = await authService.disableMfa(
      req.user!.id,
      password,
      req.user!.tenantId,
      req.ip || '0.0.0.0',
    );
    res.json(result);
  } catch (err) {
    handleError(err, res);
  }
});

// ============================================================
// POST /api/v1/auth/mfa/resend  — resend OTP (SMS/Email only)
// ============================================================
authRouter.post(
  '/mfa/resend',
  otpSendRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { mfaToken } = req.body;
      if (!mfaToken) {
        res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: '`mfaToken` is required.' });
        return;
      }
      const result = await authService.resendOtp(mfaToken, req.ip || '0.0.0.0');
      res.json(result);
    } catch (err) {
      handleError(err, res);
    }
  },
);

// ============================================================
// POST /api/v1/auth/api-keys  — create API key
// ============================================================
authRouter.post('/api-keys', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { name, scopes = [], expiresInDays, ipWhitelist } = req.body;
    if (!name) {
      res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: '`name` is required.' });
      return;
    }
    const expiresAt = expiresInDays
      ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
      : undefined;

    const { key, rawKey } = await apiKeyService.create({
      userId: req.user!.id,
      tenantId: req.user!.tenantId,
      name,
      scopes: Array.isArray(scopes) ? scopes : [scopes],
      expiresAt,
      ipWhitelist: Array.isArray(ipWhitelist) ? ipWhitelist : undefined,
    });

    res.status(201).json({
      status: 'success',
      data: {
        id: key.id, name: key.name, keyPrefix: key.keyPrefix,
        key: rawKey, scopes: key.scopes, expiresAt: key.expiresAt,
        createdAt: key.createdAt,
        warning: 'Store this key securely. It will not be shown again.',
      },
    });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// GET /api/v1/auth/api-keys  — list API keys
// ============================================================
authRouter.get('/api-keys', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const keys = await apiKeyService.listForUser(req.user!.id, req.user!.tenantId);
    res.json({ status: 'success', data: keys });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// DELETE /api/v1/auth/api-keys/:keyId  — revoke API key
// ============================================================
authRouter.delete('/api-keys/:keyId', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    await apiKeyService.revoke(req.params.keyId, req.user!.id);
    res.json({ status: 'success', message: 'API key revoked.' });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// POST /api/v1/auth/api-keys/:keyId/rotate  — rotate key
// ============================================================
authRouter.post('/api-keys/:keyId/rotate', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { key, rawKey } = await apiKeyService.rotate(req.params.keyId, req.user!.id, req.user!.tenantId);
    res.json({
      status: 'success',
      data: {
        id: key.id, name: key.name, keyPrefix: key.keyPrefix,
        key: rawKey, scopes: key.scopes, expiresAt: key.expiresAt,
        warning: 'Store this key securely. It will not be shown again.',
      },
    });
  } catch (err) { handleError(err, res); }
});
