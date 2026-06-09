import { Router, Response, NextFunction } from 'express';
import { organizationService } from './services/organization.service';
import { kycService } from './services/kyc.service';
import { riskScoringService } from './services/risk-scoring.service';
import { watchlistService } from './services/watchlist.service';
import { signatoryService } from './services/signatory.service';
import {
  CreateOrganizationDto, UpdateOrganizationDto, OrgFilterDto,
  KycSubmitDto, KycReviewDto,
  AddContactDto, UpdateContactDto,
  AddSignatoryDto, UpdateSignatoryDto,
  AddWatchlistDto, AddOrgMemberDto, StatusChangeDto,
} from './dto/organization.dto';
import { jwtAuthGuard, rolesGuard, AuthRequest } from '../auth/guards/auth.guard';
import { orgRoleGuard } from './guards/org-role.guard';
import { logger } from '../../common/utils/logger';

export const orgRouter = Router();

// ---- Zod validation helper ----
function validateBody<T>(schema: { safeParse: (d: unknown) => any }) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        status: 'error',
        code:   'VALIDATION_ERROR',
        errors: result.error.errors.map((e: any) => ({ field: e.path.join('.'), message: e.message })),
      });
      return;
    }
    req.body = result.data;
    next();
  };
}

function validateQuery<T>(schema: { safeParse: (d: unknown) => any }) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', errors: result.error.errors });
      return;
    }
    req.query = result.data as any;
    next();
  };
}

function handleError(err: unknown, res: Response) {
  if (err instanceof Error && (err as any).code) {
    const e = err as any;
    res.status(e.statusCode || 400).json({ status: 'error', code: e.code, message: e.message });
  } else if (err instanceof Error) {
    logger.error('Organization error', { error: err.message });
    res.status(400).json({ status: 'error', code: 'ORG_ERROR', message: err.message });
  } else {
    res.status(500).json({ status: 'error', code: 'INTERNAL_ERROR', message: 'Internal server error.' });
  }
}

// ============================================================
// POST /api/v1/organizations — Create
// ============================================================
orgRouter.post(
  '/',
  jwtAuthGuard,
  validateBody(CreateOrganizationDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const org = await organizationService.create(req.body, req.user!.tenantId, req.user!.id);
      const kycRequirements = kycService.getDocumentRequirements(req.body.countryCode, req.body.type);
      res.status(201).json({ status: 'success', data: { ...org, kycRequirements } });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/organizations — List (paginated + filtered)
// ============================================================
orgRouter.get(
  '/',
  jwtAuthGuard,
  validateQuery(OrgFilterDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await organizationService.findAll(req.query as any, req.user!.tenantId);
      res.json({ status: 'success', ...result });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/organizations/:id — Full detail
// ============================================================
orgRouter.get('/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const org = await organizationService.findById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: org });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// PATCH /api/v1/organizations/:id — Update
// ============================================================
orgRouter.patch(
  '/:id',
  jwtAuthGuard,
  validateBody(UpdateOrganizationDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const org = await organizationService.update(req.params.id, req.body, req.user!.tenantId, req.user!.id);
      res.json({ status: 'success', data: org });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// DELETE /api/v1/organizations/:id — Soft delete (Admin only)
// ============================================================
orgRouter.delete('/:id', jwtAuthGuard, rolesGuard('ADMIN','SUPER_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    await organizationService.softDelete(req.params.id, req.user!.tenantId, req.user!.id);
    res.json({ status: 'success', message: 'Organization deleted.' });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// POST /api/v1/organizations/:id/suspend  (Admin only)
// ============================================================
orgRouter.post('/:id/suspend', jwtAuthGuard, rolesGuard('ADMIN','SUPER_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = req.body;
    if (!reason) { res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: 'reason is required' }); return; }
    const org = await organizationService.suspend(req.params.id, reason, req.user!.tenantId, req.user!.id);
    res.json({ status: 'success', data: org });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// POST /api/v1/organizations/:id/activate  (Admin only)
// ============================================================
orgRouter.post('/:id/activate', jwtAuthGuard, rolesGuard('ADMIN','SUPER_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const org = await organizationService.activate(req.params.id, req.user!.tenantId, req.user!.id);
    res.json({ status: 'success', data: org });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// POST /api/v1/organizations/:id/blacklist  (Admin only)
// ============================================================
orgRouter.post('/:id/blacklist', jwtAuthGuard, rolesGuard('ADMIN','SUPER_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = req.body;
    if (!reason) { res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: 'reason is required' }); return; }
    const org = await organizationService.blacklist(req.params.id, reason, req.user!.tenantId, req.user!.id);
    res.json({ status: 'success', data: org });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// GET /api/v1/organizations/:id/branches — Branch tree
// ============================================================
orgRouter.get('/:id/branches', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tree = await organizationService.getBranchTree(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: tree });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// POST /api/v1/organizations/:id/branches — Add branch
// ============================================================
orgRouter.post(
  '/:id/branches',
  jwtAuthGuard,
  validateBody(CreateOrganizationDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const branch = await organizationService.create(
        { ...req.body, parentId: req.params.id, type: 'BRANCH' },
        req.user!.tenantId,
        req.user!.id,
      );
      res.status(201).json({ status: 'success', data: branch });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// GET /api/v1/organizations/:id/risk-score
// ============================================================
orgRouter.get('/:id/risk-score', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const result = await riskScoringService.calculateScore(req.params.id);
    res.json({ status: 'success', data: result });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// POST /api/v1/organizations/:id/risk-score/recalculate  (Admin or OrgAdmin)
// ============================================================
orgRouter.post('/:id/risk-score/recalculate', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const result = await riskScoringService.calculateAndPersist(req.params.id, 'MANUAL', req.user!.id);
    res.json({ status: 'success', data: result });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// GET /api/v1/organizations/:id/risk-score/history  (Gap P2 #9)
// ============================================================
orgRouter.get('/:id/risk-score/history', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const history = await riskScoringService.getRiskHistory(req.params.id, limit);
    res.json({ status: 'success', data: history });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// GET /api/v1/organizations/:id/kyc — KYC status + checklist
// ============================================================
orgRouter.get('/:id/kyc', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const status = await kycService.getKycStatus(req.params.id);
    res.json({ status: 'success', data: status });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// POST /api/v1/organizations/:id/kyc/submit  (Org members can submit)
// ============================================================
orgRouter.post(
  '/:id/kyc/submit',
  jwtAuthGuard,
  orgRoleGuard('ORG_OWNER', 'ORG_ADMIN', 'ORG_MEMBER'),
  validateBody(KycSubmitDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await kycService.submitDocuments(req.params.id, req.body, req.user!.id);
      res.json({ status: 'success', data: result });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// POST /api/v1/organizations/:id/kyc/approve (Admin only)
// ============================================================
orgRouter.post(
  '/:id/kyc/approve',
  jwtAuthGuard,
  rolesGuard('ADMIN','SUPER_ADMIN','OFFICER'),
  validateBody(KycReviewDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const result = await kycService.approveKyc(req.params.id, req.user!.id, req.body);
      res.json({ status: 'success', data: result });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// POST /api/v1/organizations/:id/kyc/reject (Admin only)
// ============================================================
orgRouter.post('/:id/kyc/reject', jwtAuthGuard, rolesGuard('ADMIN','SUPER_ADMIN','OFFICER'), async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = req.body;
    if (!reason) { res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: 'reason is required' }); return; }
    const result = await kycService.rejectKyc(req.params.id, req.user!.id, reason);
    res.json({ status: 'success', data: result });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// POST /api/v1/organizations/:id/kyc/upload-url — Pre-signed upload URL
// ============================================================
orgRouter.post('/:id/kyc/upload-url', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { docType } = req.body;
    if (!docType) { res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: 'docType is required' }); return; }
    const url = await kycService.generateUploadUrl(req.params.id, docType);
    res.json({ status: 'success', data: url });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// GET /api/v1/organizations/:id/documents
// ============================================================
orgRouter.get('/:id/documents', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const docs = await kycService.listDocuments(req.params.id);
    res.json({ status: 'success', data: docs });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// ADDRESSES CRUD  (Gap 2 fix)
// ============================================================
orgRouter.get('/:id/addresses', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const addresses = await organizationService.listAddresses(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: addresses });
  } catch (err) { handleError(err, res); }
});

orgRouter.post('/:id/addresses', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const address = await organizationService.addAddress(req.params.id, req.body, req.user!.tenantId);
    res.status(201).json({ status: 'success', data: address });
  } catch (err) { handleError(err, res); }
});

orgRouter.patch('/:id/addresses/:aid', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const address = await organizationService.updateAddress(req.params.id, req.params.aid, req.body, req.user!.tenantId);
    res.json({ status: 'success', data: address });
  } catch (err) { handleError(err, res); }
});

orgRouter.delete('/:id/addresses/:aid', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    await organizationService.deleteAddress(req.params.id, req.params.aid, req.user!.tenantId);
    res.json({ status: 'success', message: 'Address deleted.' });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// CONTACTS CRUD
// ============================================================
orgRouter.get('/:id/contacts', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const contacts = await organizationService.listContacts(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: contacts });
  } catch (err) { handleError(err, res); }
});

orgRouter.post('/:id/contacts', jwtAuthGuard, validateBody(AddContactDto), async (req: AuthRequest, res: Response) => {
  try {
    const contact = await organizationService.addContact(req.params.id, req.body, req.user!.tenantId);
    res.status(201).json({ status: 'success', data: contact });
  } catch (err) { handleError(err, res); }
});

orgRouter.patch('/:id/contacts/:cid', jwtAuthGuard, validateBody(UpdateContactDto), async (req: AuthRequest, res: Response) => {
  try {
    const contact = await organizationService.updateContact(req.params.id, req.params.cid, req.body, req.user!.tenantId);
    res.json({ status: 'success', data: contact });
  } catch (err) { handleError(err, res); }
});

orgRouter.delete('/:id/contacts/:cid', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    await organizationService.deleteContact(req.params.id, req.params.cid, req.user!.tenantId);
    res.json({ status: 'success', message: 'Contact removed.' });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// SIGNATORIES CRUD
// ============================================================
orgRouter.get('/:id/signatories', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const signatories = await signatoryService.list(req.params.id);
    res.json({ status: 'success', data: signatories });
  } catch (err) { handleError(err, res); }
});

orgRouter.post('/:id/signatories', jwtAuthGuard, validateBody(AddSignatoryDto), async (req: AuthRequest, res: Response) => {
  try {
    const signatory = await signatoryService.add(req.params.id, req.body);
    res.status(201).json({ status: 'success', data: signatory });
  } catch (err) { handleError(err, res); }
});

orgRouter.patch('/:id/signatories/:sid', jwtAuthGuard, validateBody(UpdateSignatoryDto), async (req: AuthRequest, res: Response) => {
  try {
    const signatory = await signatoryService.update(req.params.id, req.params.sid, req.body);
    res.json({ status: 'success', data: signatory });
  } catch (err) { handleError(err, res); }
});

orgRouter.delete('/:id/signatories/:sid', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    await signatoryService.deactivate(req.params.id, req.params.sid, req.user!.id);
    res.json({ status: 'success', message: 'Signatory deactivated.' });
  } catch (err) { handleError(err, res); }
});

orgRouter.post('/:id/signatories/:sid/signature', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { fileKey } = req.body;
    if (!fileKey) { res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', message: 'fileKey is required' }); return; }
    const signatory = await signatoryService.uploadSignature(req.params.id, req.params.sid, fileKey);
    res.json({ status: 'success', data: signatory });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// WATCHLIST
// ============================================================
orgRouter.get('/:id/watchlist', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const entries = await watchlistService.getEntries(req.params.id);
    res.json({ status: 'success', data: entries });
  } catch (err) { handleError(err, res); }
});

orgRouter.post('/:id/watchlist/screen', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const result = await watchlistService.screenOrganization(req.params.id);
    res.json({ status: 'success', data: result });
  } catch (err) { handleError(err, res); }
});

orgRouter.post('/:id/watchlist', jwtAuthGuard, rolesGuard('ADMIN','SUPER_ADMIN'), validateBody(AddWatchlistDto), async (req: AuthRequest, res: Response) => {
  try {
    const entry = await watchlistService.addEntry(req.params.id, req.body, req.user!.id);
    res.status(201).json({ status: 'success', data: entry });
  } catch (err) { handleError(err, res); }
});

orgRouter.delete('/:id/watchlist/:wid', jwtAuthGuard, rolesGuard('ADMIN','SUPER_ADMIN'), async (req: AuthRequest, res: Response) => {
  try {
    await watchlistService.removeEntry(req.params.wid, req.user!.id);
    res.json({ status: 'success', message: 'Watchlist entry removed.' });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// ORG MEMBERS
// ============================================================
orgRouter.get('/:id/members', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const members = await organizationService.listMembers(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data: members });
  } catch (err) { handleError(err, res); }
});

orgRouter.post('/:id/members', jwtAuthGuard, validateBody(AddOrgMemberDto), async (req: AuthRequest, res: Response) => {
  try {
    const member = await organizationService.addMember(req.params.id, req.body, req.user!.tenantId, req.user!.id);
    res.status(201).json({ status: 'success', data: member });
  } catch (err) { handleError(err, res); }
});

orgRouter.delete('/:id/members/:uid', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    await organizationService.removeMember(req.params.id, req.params.uid, req.user!.tenantId, req.user!.id);
    res.json({ status: 'success', message: 'Member removed.' });
  } catch (err) { handleError(err, res); }
});
