import { Request, Response, NextFunction } from 'express';
import { apiKeyService } from '../services/apikey.service';
import { apiKeyRateLimiter } from '../../../common/middleware/rate-limit.middleware';
import { AuthRequest } from './auth.guard';
import { logger } from '../../../common/utils/logger';

/**
 * API Key authentication middleware.
 * Accepts: Authorization: ApiKey coo_<prefix>_<secret>
 * Applies the apiKeyRateLimiter before validation.
 * On success, populates req.user (same shape as JWT guard).
 */
export function apiKeyGuard(req: AuthRequest, res: Response, next: NextFunction): void {
  // Apply rate limiting first (synchronous wrapper)
  apiKeyRateLimiter(req, res, async () => {
    const authHeader = req.headers.authorization;
    const apiKeyHeader = req.headers['x-api-key'] as string | undefined;

    const rawKey = apiKeyHeader
      || (authHeader?.startsWith('ApiKey ') ? authHeader.slice(7) : undefined);

    if (!rawKey) {
      res.status(401).json({
        status: 'error',
        code: 'API_KEY_REQUIRED',
        message: 'API key required. Provide Authorization: ApiKey <key> or X-Api-Key header.',
      });
      return;
    }

    try {
      const ip = req.ip || '0.0.0.0';
      const result = await apiKeyService.validate(rawKey, ip);

      if (!result.valid || !result.key) {
        res.status(401).json({
          status: 'error',
          code: 'INVALID_API_KEY',
          message: result.error || 'Invalid API key.',
        });
        return;
      }

      const key = result.key;

      // Populate req.user for downstream handlers
      req.user = {
        id: key.userId || 'system',
        tenantId: key.tenantId,
        roles: key.user?.roles?.map((ur: any) => ur.role.code) ?? [],
        sessionId: `apikey:${key.id}`,
      };

      // Expose the key itself for scope checks
      (req as any).apiKey = {
        id: key.id,
        scopes: key.scopes,
        name: key.name,
      };

      // Override tenant from key's tenantId
      if (!req.tenant) {
        const { prisma } = await import('../../../common/prisma/prisma.service');
        const tenant = await prisma.tenant.findUnique({ where: { id: key.tenantId } });
        if (tenant) req.tenant = { id: tenant.id, code: tenant.code, name: tenant.name };
      }

      next();
    } catch (err) {
      logger.error('API key validation error', { error: err });
      res.status(500).json({ status: 'error', code: 'INTERNAL_ERROR', message: 'Internal server error.' });
    }
  });
}

/**
 * Scope check middleware factory.
 * Usage: scopeGuard('read:coo', 'write:coo')
 * Passes if the API key has ANY of the required scopes, or if user is authenticated via JWT.
 */
export function scopeGuard(...requiredScopes: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const apiKey = (req as any).apiKey;
    if (!apiKey) {
      // JWT auth — no scope restriction
      next();
      return;
    }

    const hasScope = requiredScopes.some((s) => apiKey.scopes.includes(s) || apiKey.scopes.includes('*'));
    if (!hasScope) {
      res.status(403).json({
        status: 'error',
        code: 'INSUFFICIENT_SCOPE',
        message: `API key missing required scope. Needs one of: ${requiredScopes.join(', ')}`,
      });
      return;
    }
    next();
  };
}

/**
 * Combined auth middleware: accepts EITHER a Bearer JWT OR an ApiKey.
 * Use this on routes that should support both user sessions and programmatic API access.
 */
export async function jwtOrApiKeyGuard(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  const apiKeyHeader = req.headers['x-api-key'] as string | undefined;

  if (apiKeyHeader || authHeader?.startsWith('ApiKey ')) {
    apiKeyGuard(req, res, next);
  } else {
    // Delegate to JWT guard
    const { jwtAuthGuard } = await import('./auth.guard');
    jwtAuthGuard(req, res, next);
  }
}
