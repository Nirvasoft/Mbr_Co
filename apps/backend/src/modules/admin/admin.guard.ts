import { Response, NextFunction } from 'express';
import { AuthRequest } from '../auth/guards/auth.guard';
import { userRoleService } from './admin.service';
import { logger } from '../../common/utils/logger';

// ============================================================
// GAP-3 Fix: Permission guard middleware
//
// Checks that the authenticated user holds at least one role
// that grants the specified permission code.
// Usage:
//   adminRouter.post('/roles', jwtAuthGuard, requirePermission('admin.roles'), handler)
// ============================================================

export function requirePermission(code: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { id: userId, tenantId } = req.user!;
      const perms = await userRoleService.getPermissions(userId, tenantId);

      if (perms.includes(code)) {
        return next();
      }

      logger.warn('[Admin] Permission denied', { userId, tenantId, required: code });
      res.status(403).json({
        status: 'error',
        code: 'FORBIDDEN',
        message: `You need the '${code}' permission to perform this action`,
      });
    } catch (err: any) {
      logger.error('[Admin] requirePermission check failed', { err: err.message });
      res.status(500).json({ status: 'error', code: 'INTERNAL_ERROR', message: 'Permission check failed' });
    }
  };
}
