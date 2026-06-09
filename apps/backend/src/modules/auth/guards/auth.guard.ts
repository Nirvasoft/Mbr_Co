import { Request, Response, NextFunction } from 'express';
import { tokenService } from '../services/token.service';
import { sessionService } from '../services/session.service';
import { prisma } from '../../../common/prisma/prisma.service';
import { SESSION_POLICY } from '../../../common/config/password-policy';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    tenantId: string;
    roles: string[];
    sessionId: string;
  };
  tenant?: { id: string; code: string; name: string };
}

/**
 * JWT authentication guard.
 * Validates Bearer token, checks session is active, enforces idle + absolute timeouts.
 */
export async function jwtAuthGuard(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ status: 'error', code: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice(7);

  try {
    const payload = tokenService.verifyAccessToken(token);

    const tokenHash = tokenService.hashToken(token);
    const session = await prisma.userSession.findFirst({
      where: { id: payload.sid, isActive: true, tokenHash },
    });

    if (!session) {
      res.status(401).json({ status: 'error', code: 'SESSION_REVOKED', message: 'Session is invalid or has been revoked.' });
      return;
    }

    const now = Date.now();

    // ---- Idle timeout check (30 min since last activity) ----
    const idleMs = now - session.lastActivityAt.getTime();
    if (idleMs > SESSION_POLICY.idleTimeoutSeconds * 1000) {
      await sessionService.revokeSession(session.id, 'IDLE_TIMEOUT');
      res.status(401).json({
        status: 'error',
        code: 'SESSION_IDLE_TIMEOUT',
        message: 'Session expired due to inactivity. Please log in again.',
      });
      return;
    }

    // ---- Absolute session timeout (8 hrs since session created) ----
    const absoluteMs = now - session.createdAt.getTime();
    if (absoluteMs > SESSION_POLICY.absoluteTimeoutSeconds * 1000) {
      await sessionService.revokeSession(session.id, 'ABSOLUTE_TIMEOUT');
      res.status(401).json({
        status: 'error',
        code: 'SESSION_ABSOLUTE_TIMEOUT',
        message: 'Session has reached its maximum duration. Please log in again.',
      });
      return;
    }

    // Update last activity
    await sessionService.updateActivity(session.id);

    req.user = {
      id: payload.sub,
      tenantId: payload.tid,
      roles: payload.roles,
      sessionId: payload.sid,
    };

    next();
  } catch (err: any) {
    if (err.name === 'TokenExpiredError') {
      res.status(401).json({ status: 'error', code: 'TOKEN_EXPIRED', message: 'Access token expired.' });
      return;
    }
    res.status(401).json({ status: 'error', code: 'INVALID_TOKEN', message: 'Invalid access token.' });
  }
}


/**
 * Role-based access guard factory.
 * Usage: rolesGuard('ADMIN', 'SUPER_ADMIN')
 */
export function rolesGuard(...requiredRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ status: 'error', code: 'UNAUTHORIZED', message: 'Not authenticated.' });
      return;
    }

    const hasRole = requiredRoles.some((role) => req.user!.roles.includes(role));
    if (!hasRole) {
      res.status(403).json({
        status: 'error',
        code: 'FORBIDDEN',
        message: `Requires one of: ${requiredRoles.join(', ')}`,
      });
      return;
    }

    next();
  };
}

/**
 * Tenant guard — ensures req.tenant is set.
 */
export function tenantGuard(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.tenant) {
    res.status(400).json({
      status: 'error',
      code: 'TENANT_REQUIRED',
      message: 'Tenant could not be resolved. Provide x-tenant-id or x-tenant-code header.',
    });
    return;
  }
  next();
}

/**
 * Decorator helper: extracts current user from request.
 */
export function currentUser(req: AuthRequest) {
  return req.user;
}
