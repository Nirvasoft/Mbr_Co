import { Request, Response, NextFunction } from 'express';
import { prisma } from '../prisma/prisma.service';
import { TenantContext } from '../prisma/tenant-context';
import { logger } from '../utils/logger';

/**
 * Resolves the tenant from the request and binds it to the async context.
 *
 * Resolution order:
 *   1. `x-tenant-id` header  (direct tenant ID)
 *   2. `x-tenant-code` header (tenant code lookup)
 *   3. subdomain matching against Tenant.domain
 *   4. first active tenant (dev fallback)
 *
 * After resolution, binds tenantId into TenantContext (AsyncLocalStorage)
 * so the Prisma $extends middleware auto-filters all queries for this request.
 */
export async function tenantResolveMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    let tenant = null;

    const tenantId   = req.headers['x-tenant-id']   as string | undefined;
    const tenantCode = req.headers['x-tenant-code']  as string | undefined;

    if (tenantId) {
      tenant = await (prisma as any).tenant.findUnique({
        where: { id: tenantId, isActive: true },
      });
    } else if (tenantCode) {
      tenant = await (prisma as any).tenant.findUnique({
        where: { code: tenantCode, isActive: true },
      });
    } else {
      // Try subdomain resolution
      const host = req.hostname;
      if (host) {
        tenant = await (prisma as any).tenant.findFirst({
          where: { domain: host, isActive: true },
        });
      }
    }

    if (!tenant) {
      // Fall back to first active tenant in dev (single-tenant dev mode)
      if (process.env.NODE_ENV === 'development') {
        tenant = await (prisma as any).tenant.findFirst({
          where: { isActive: true },
        });
      }
    }

    if (tenant) {
      (req as any).tenant = tenant;
      // Bind tenantId into AsyncLocalStorage for the full request lifetime.
      // The Prisma $extends middleware reads this to auto-filter all queries.
      TenantContext.run(tenant.id, () => next());
      return;
    }

    next();
  } catch (error) {
    logger.error('Tenant resolution error', { error });
    next();
  }
}
