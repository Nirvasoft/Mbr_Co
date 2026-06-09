import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../auth/guards/auth.guard';
import { prisma } from '../../../common/prisma/prisma.service';

// ============================================================
// OrgRole Permission Guard  (Gap P2 #7)
//
// Allows ORG_ADMIN / ORG_OWNER of an organization to perform
// management actions on their own org without needing ADMIN role.
//
// Usage:
//   orgRouter.patch('/:id', jwtAuthGuard, orgRoleGuard('ORG_ADMIN', 'ORG_OWNER'), ...)
//   orgRouter.post('/:id/kyc/submit', jwtAuthGuard, orgRoleGuard('ORG_MEMBER'), ...)
// ============================================================

export function orgRoleGuard(...allowedOrgRoles: string[]) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ status: 'error', code: 'UNAUTHORIZED', message: 'Not authenticated.' });
      return;
    }

    const orgId = req.params.id;
    if (!orgId) {
      next(); // No orgId param — route doesn't apply, pass through
      return;
    }

    // System admins bypass org-role checks
    const adminRoles = ['ADMIN', 'SUPER_ADMIN', 'OFFICER'];
    if (adminRoles.some((r) => req.user!.roles.includes(r))) {
      next();
      return;
    }

    // Check membership in org
    const membership = await prisma.organizationUser.findUnique({
      where: { userId_orgId: { userId: req.user.id, orgId } },
    });

    if (!membership) {
      res.status(403).json({
        status: 'error',
        code: 'FORBIDDEN',
        message: 'You are not a member of this organization.',
      });
      return;
    }

    if (!allowedOrgRoles.includes(membership.orgRole)) {
      res.status(403).json({
        status: 'error',
        code: 'FORBIDDEN',
        message: `Requires org role: ${allowedOrgRoles.join(' or ')}. Your role: ${membership.orgRole}`,
      });
      return;
    }

    // Attach org membership to request for downstream use
    (req as any).orgMembership = membership;
    next();
  };
}
