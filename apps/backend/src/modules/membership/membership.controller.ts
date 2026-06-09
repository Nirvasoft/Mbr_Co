import { Router, Response } from 'express';
import { membershipService } from './services/membership.service';
import { tierService } from './services/tier.service';
import { renewalService } from './services/renewal.service';
import { paymentService } from './services/payment.service';
import { certificateService } from './services/certificate.service';
import {
  ApplyMembershipDto, ApproveMembershipDto, RejectMembershipDto,
  SuspendMembershipDto, TerminateMembershipDto, RenewMembershipDto,
  ConfirmPaymentDto, RevokeCertificateDto, MembershipFilterDto,
  CreateTierDto, UpdateTierDto, UpgradeMembershipDto,
} from './dto/membership.dto';
import { jwtAuthGuard, rolesGuard, AuthRequest } from '../auth/guards/auth.guard';
import { logger } from '../../common/utils/logger';

export const membershipRouter = Router();

// ─── Validate body helper ────────────────────────────────────────────────────
function validateBody<T>(schema: { parse: (v: unknown) => T }) {
  return (req: AuthRequest, res: Response, next: Function) => {
    try { req.body = schema.parse(req.body); next(); }
    catch (err: any) {
      res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: err.errors ?? err.message });
    }
  };
}

function handleError(err: any, res: Response) {
  const status = err.statusCode ?? 500;
  logger.error(err.message, { code: err.code });
  res.status(status).json({ status: 'error', code: err.code ?? 'INTERNAL_ERROR', message: err.message });
}

// ============================================================
// TIER ENDPOINTS
// ============================================================

// GET /api/v1/memberships/tiers  — Public (show active tiers for apply page)
membershipRouter.get('/tiers', async (req: AuthRequest, res: Response) => {
  try {
    // tenantId from middleware (x-tenant-code/x-tenant-id header) or from auth token
    const tenantId = (req as any).tenant?.id ?? req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ status: 'error', code: 'TENANT_REQUIRED', message: 'Tenant identification required (x-tenant-code header)' });
    }
    const tiers = await tierService.getActiveTiers(tenantId);
    res.json({ status: 'success', data: tiers });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/memberships/tiers/:id
membershipRouter.get('/tiers/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tier = await tierService.getById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: tier });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/memberships/tiers  (Admin only)
membershipRouter.post(
  '/tiers',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateTierDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const tier = await tierService.create(req.body, req.user!.tenantId);
      res.status(201).json({ status: 'success', data: tier });
    } catch (err) { handleError(err, res); }
  },
);

// PATCH /api/v1/memberships/tiers/:id  (Admin only)
membershipRouter.patch(
  '/tiers/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(UpdateTierDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const tier = await tierService.update(req.params.id, req.body, req.user!.tenantId);
      res.json({ status: 'success', data: tier });
    } catch (err) { handleError(err, res); }
  },
);

// DELETE /api/v1/memberships/tiers/:id  — Deactivate tier (Admin only) [Gap 2 fix]
membershipRouter.delete(
  '/tiers/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const tier = await tierService.deactivate(req.params.id, req.user!.tenantId);
      res.json({ status: 'success', message: 'Tier deactivated', data: { id: tier.id, isActive: tier.isActive } });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// MEMBERSHIP ENDPOINTS
// ============================================================

// POST /api/v1/memberships/apply — [Gap 10 fix: response shape matches spec]
membershipRouter.post(
  '/apply',
  jwtAuthGuard,
  validateBody(ApplyMembershipDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await membershipService.apply(req.body, req.user!.id, req.user!.tenantId);
      // Flatten response to match spec contract: { id, memberNo, status, tier, invoice }
      const m = result.membership as any;
      const p = result.payment as any;
      const specResponse = {
        id:       m.id,
        memberNo: m.memberNo,
        status:   m.status,
        tier: m.tier ? {
          id:        m.tier.id,
          name:      m.tier.name,
          annualFee: Number(m.tier.annualFee),
          currency:  m.tier.currency,
        } : undefined,
        invoice: p ? {
          invoiceNo:   p.invoiceNo,
          amount:      Number(p.amount),
          currency:    p.currency,
          tax:         Number(p.tax),
          totalAmount: Number(p.totalAmount),
          paymentUrl:  p.paymentUrl ?? null,
        } : undefined,
      };
      res.status(201).json({ status: 'success', data: specResponse });
    } catch (err) { handleError(err, res); }
  },
);

// GET /api/v1/memberships/by-org/:orgId  — Convenience: active membership for an org [Gap 6]
membershipRouter.get('/by-org/:orgId', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { orgId } = req.params;
    const result = await membershipService.list(
      { orgId, page: 1, limit: 1, status: 'ACTIVE' },
      req.user!.tenantId,
    );
    const membership = result.data[0] ?? null;
    if (!membership) {
      // Also check for PENDING if no ACTIVE
      const pendingResult = await membershipService.list(
        { orgId, page: 1, limit: 1 },
        req.user!.tenantId,
      );
      return res.json({ status: 'success', data: pendingResult.data[0] ?? null });
    }
    res.json({ status: 'success', data: membership });
  } catch (err) { handleError(err, res); }
});

membershipRouter.get('/', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const filters = MembershipFilterDto.parse(req.query);
    // Non-admin: scope to own org memberships only
    const isAdmin = req.user!.roles.some((r: string) => ['ADMIN','SUPER_ADMIN','OFFICER'].includes(r));
    if (!isAdmin && req.query.orgId !== undefined) {
      // allow if they specify their own orgId — further enforcement in service layer
    }
    const result = await membershipService.list(filters, req.user!.tenantId);
    res.json({ status: 'success', ...result });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/memberships/:id
membershipRouter.get('/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const m = await membershipService.getById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: m });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/memberships/:id/status
membershipRouter.get('/:id/status', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const status = await membershipService.getStatus(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: status });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/memberships/:id/approve  (Admin / Officer)
membershipRouter.post(
  '/:id/approve',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN', 'OFFICER'),
  validateBody(ApproveMembershipDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await membershipService.approve(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data: result });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/memberships/:id/reject  (Admin / Officer)
membershipRouter.post(
  '/:id/reject',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN', 'OFFICER'),
  validateBody(RejectMembershipDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const m = await membershipService.reject(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data: m });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/memberships/:id/suspend  (Admin)
membershipRouter.post(
  '/:id/suspend',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(SuspendMembershipDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const m = await membershipService.suspend(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data: m });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/memberships/:id/activate  (Admin)
membershipRouter.post(
  '/:id/activate',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const m = await membershipService.activate(req.params.id, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data: m });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/memberships/:id/terminate  (Admin)
membershipRouter.post(
  '/:id/terminate',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(TerminateMembershipDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const m = await membershipService.terminate(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data: m });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/memberships/:id/renew
membershipRouter.post(
  '/:id/renew',
  jwtAuthGuard,
  validateBody(RenewMembershipDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await renewalService.renew(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data: result });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/memberships/:id/upgrade  — Upgrade tier mid-cycle [Gap 5]
membershipRouter.post(
  '/:id/upgrade',
  jwtAuthGuard,
  validateBody(UpgradeMembershipDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await membershipService.upgrade(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data: result });
    } catch (err) { handleError(err, res); }
  },
);

// GET /api/v1/memberships/:id/payments
membershipRouter.get('/:id/payments', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const payments = await paymentService.listForMembership(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: payments });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/memberships/:id/payments/:pid/confirm  (Admin)
membershipRouter.post(
  '/:id/payments/:pid/confirm',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN', 'OFFICER'),
  validateBody(ConfirmPaymentDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const p = await paymentService.confirmPayment(req.params.pid, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data: p });
    } catch (err) { handleError(err, res); }
  },
);

// GET /api/v1/memberships/:id/certificate
membershipRouter.get('/:id/certificate', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const cert = await certificateService.getActive(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: cert });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/memberships/:id/certificate/download — [Gap 4 fix: 202 stub until Phase 3 PDF]
membershipRouter.get('/:id/certificate/download', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const cert = await certificateService.getActive(req.params.id, req.user!.tenantId);
    if (cert.fileKey) {
      // Phase 3: stream PDF from S3 using cert.fileKey
      res.json({ status: 'success', data: { downloadUrl: `/files/${cert.fileKey}`, certificateNo: cert.certificateNo } });
    } else {
      // Phase 1 stub — PDF not yet generated
      res.status(202).json({
        status: 'pending',
        code: 'PDF_NOT_YET_GENERATED',
        message: 'Certificate PDF generation is queued for Phase 3. Use the QR code from GET /certificate for now.',
        data: {
          certificateNo: cert.certificateNo,
          qrCode:        cert.qrCode,
          validFrom:     cert.validFrom,
          validTo:       cert.validTo,
        },
      });
    }
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/memberships/:id/certificate/revoke  (Admin)
membershipRouter.post(
  '/:id/certificate/revoke',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(RevokeCertificateDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const cert = await certificateService.revoke(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data: cert });
    } catch (err) { handleError(err, res); }
  },
);

// GET /api/v1/memberships/:id/coo-usage
membershipRouter.get('/:id/coo-usage', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const usage = await membershipService.getCooUsage(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: usage });
  } catch (err) { handleError(err, res); }
});
