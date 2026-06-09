import { Router, Response } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import { requirePermission } from '../admin/admin.guard';
import { tenantService, UpdateTenantConfigDto, CreateFederationDto, AddFederationMemberDto } from './tenant.service';
import { FederationRole } from '@prisma/client';

export const tenantRouter    = Router();
export const federationRouter = Router();

// ── Helper ────────────────────────────────────────────────────────────────

function getTenantId(req: AuthRequest): string {
  const tid = (req as any).tenant?.id ?? (req.user as any)?.tenantId;
  if (!tid) throw new Error('Tenant context missing');
  return tid;
}

// ═════════════════════════════════════════════════════════════════════════
// /api/v1/tenant/config
// ═════════════════════════════════════════════════════════════════════════

/**
 * GET /api/v1/tenant/config
 * Returns the current tenant's configuration. Auto-creates defaults on first call.
 */
tenantRouter.get(
  '/config',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const config   = await tenantService.getTenantConfig(tenantId);
      res.json({ status: 'success', data: config });
    } catch (err: any) {
      res.status(500).json({ status: 'error', message: err.message });
    }
  },
);

/**
 * PUT /api/v1/tenant/config
 * Partial update of tenant config (branding, features, language, billing, etc.)
 * Requires: admin.tenant permission
 */
tenantRouter.put(
  '/config',
  jwtAuthGuard,
  requirePermission('admin.tenants'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const dto      = req.body as UpdateTenantConfigDto;
      const updated  = await tenantService.updateTenantConfig(tenantId, dto);
      res.json({ status: 'success', data: updated });
    } catch (err: any) {
      const status = err.message.includes('not found') ? 404 : 400;
      res.status(status).json({ status: 'error', message: err.message });
    }
  },
);

// ═════════════════════════════════════════════════════════════════════════
// /api/v1/federations
// ═════════════════════════════════════════════════════════════════════════

/**
 * GET /api/v1/federations
 * List all federations the current tenant belongs to.
 */
federationRouter.get(
  '/',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId    = getTenantId(req);
      const federations = await tenantService.listFederations(tenantId);
      res.json({ status: 'success', data: federations });
    } catch (err: any) {
      res.status(500).json({ status: 'error', message: err.message });
    }
  },
);

/**
 * POST /api/v1/federations
 * Create a new federation.
 * Requires: admin.tenant permission
 */
federationRouter.post(
  '/',
  jwtAuthGuard,
  requirePermission('admin.tenants'),
  async (req: AuthRequest, res: Response) => {
    try {
      const dto = req.body as CreateFederationDto;

      // Basic validation
      if (!dto.name || !dto.code || !dto.type) {
        return res.status(400).json({ status: 'error', message: 'name, code and type are required' });
      }

      const federation = await tenantService.createFederation(dto);
      res.status(201).json({ status: 'success', data: federation });
    } catch (err: any) {
      const status = err.code === 'P2002' ? 409 : 400; // unique constraint = conflict
      const message = err.code === 'P2002'
        ? 'A federation with that code already exists'
        : err.message;
      res.status(status).json({ status: 'error', message });
    }
  },
);

/**
 * GET /api/v1/federations/:id
 * Get federation details including all member tenants.
 */
federationRouter.get(
  '/:id',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const federation = await tenantService.getFederation(req.params.id);
      if (!federation) {
        return res.status(404).json({ status: 'error', message: 'Federation not found' });
      }
      res.json({ status: 'success', data: federation });
    } catch (err: any) {
      res.status(500).json({ status: 'error', message: err.message });
    }
  },
);

/**
 * PATCH /api/v1/federations/:id/status
 * Activate or deactivate a federation.
 * Requires: admin.tenant permission
 */
federationRouter.patch(
  '/:id/status',
  jwtAuthGuard,
  requirePermission('admin.tenants'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { isActive } = req.body as { isActive: boolean };
      if (typeof isActive !== 'boolean') {
        return res.status(400).json({ status: 'error', message: 'isActive (boolean) is required' });
      }
      const updated = await tenantService.updateFederationStatus(req.params.id, isActive);
      res.json({ status: 'success', data: updated });
    } catch (err: any) {
      res.status(500).json({ status: 'error', message: err.message });
    }
  },
);

/**
 * GET /api/v1/federations/:id/members
 * List all member tenants of a federation.
 */
federationRouter.get(
  '/:id/members',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const members = await tenantService.listFederationMembers(req.params.id);
      res.json({ status: 'success', data: members });
    } catch (err: any) {
      const status = err.message.includes('not found') ? 404 : 500;
      res.status(status).json({ status: 'error', message: err.message });
    }
  },
);

/**
 * POST /api/v1/federations/:id/members
 * Add a tenant to a federation (or update their role).
 * Requires: admin.tenant permission
 */
federationRouter.post(
  '/:id/members',
  jwtAuthGuard,
  requirePermission('admin.tenants'),
  async (req: AuthRequest, res: Response) => {
    try {
      const dto = req.body as AddFederationMemberDto;
      if (!dto.tenantId) {
        return res.status(400).json({ status: 'error', message: 'tenantId is required' });
      }

      // Validate role if provided
      if (dto.role && !Object.values(FederationRole).includes(dto.role)) {
        return res.status(400).json({
          status: 'error',
          message: `role must be one of: ${Object.values(FederationRole).join(', ')}`,
        });
      }

      const member = await tenantService.addFederationMember(req.params.id, dto);
      res.status(201).json({ status: 'success', data: member });
    } catch (err: any) {
      const status = err.message.includes('not found') ? 404 : 400;
      res.status(status).json({ status: 'error', message: err.message });
    }
  },
);

/**
 * DELETE /api/v1/federations/:id/members/:tenantId
 * Remove a tenant from a federation.
 * Requires: admin.tenant permission
 */
federationRouter.delete(
  '/:id/members/:tenantId',
  jwtAuthGuard,
  requirePermission('admin.tenants'),
  async (req: AuthRequest, res: Response) => {
    try {
      await tenantService.removeFederationMember(req.params.id, req.params.tenantId);
      res.json({ status: 'success', message: 'Member removed from federation' });
    } catch (err: any) {
      const status = err.code === 'P2025' ? 404 : 500;
      const message = err.code === 'P2025' ? 'Member not found in federation' : err.message;
      res.status(status).json({ status: 'error', message });
    }
  },
);
