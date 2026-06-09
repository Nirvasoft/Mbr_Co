import { Router, Response } from 'express';
import { jwtAuthGuard, rolesGuard, AuthRequest } from '../auth/guards/auth.guard';
import { rulesEngineService } from './services/rules-engine.service';
import { hsCodeService }      from './services/hs-code.service';
import { countryRuleService } from './services/country-rule.service';
import { rvcService }         from './services/rvc.service';
import { ruleSetService }     from './services/ruleset.service';
import {
  EvaluateOriginDto,
  HsCodeSearchDto,
  CreateHsCodeRuleDto,
  CreateCountryRuleDto,
  CreateRuleSetDto,
  UpdateRuleSetDto,
} from './dto/rules.dto';

export const rulesRouter = Router();

// ── Error helper ───────────────────────────────────────────────
function handleError(err: any, res: Response) {
  const status  = err.statusCode ?? 500;
  const code    = err.code       ?? 'INTERNAL_ERROR';
  const message = err.message    ?? 'Internal server error';
  if (status >= 500) console.error('[Rules]', err);
  res.status(status).json({ status: 'error', code, message });
}

function validateBody<T>(schema: { safeParse: (d: unknown) => any }) {
  return (req: AuthRequest, res: Response, next: any) => {
    const r = schema.safeParse(req.body);
    if (!r.success) {
      res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', errors: r.error.errors.map((e: any) => ({ field: e.path.join('.'), message: e.message })) });
      return;
    }
    req.body = r.data;
    next();
  };
}

// ============================================================
// ORIGIN EVALUATION
// ============================================================

// POST /api/v1/rules/evaluate-origin
rulesRouter.post(
  '/evaluate-origin',
  jwtAuthGuard,
  validateBody(EvaluateOriginDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await rulesEngineService.evaluateOriginCompliance(
        req.body, req.user!.tenantId, req.user!.id,
      );
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// HS CODE SEARCH & RULES
// ============================================================

// GET /api/v1/rules/hs-codes/search
rulesRouter.get(
  '/hs-codes/search',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const params = HsCodeSearchDto.parse(req.query);
      const data   = await hsCodeService.search(params, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// GET /api/v1/rules/hs-codes — admin list all
rulesRouter.get(
  '/hs-codes',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await hsCodeService.list(
        req.user!.tenantId,
        req.query.tradeAgreement as string | undefined,
        req.query.chapter        as string | undefined,
      );
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/rules/hs-codes — admin create
rulesRouter.post(
  '/hs-codes',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateHsCodeRuleDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await hsCodeService.create(req.body, req.user!.tenantId);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// PATCH /api/v1/rules/hs-codes/:id — admin update
rulesRouter.patch(
  '/hs-codes/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await hsCodeService.update(req.params.id, req.body, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// DELETE /api/v1/rules/hs-codes/:id — admin delete
rulesRouter.delete(
  '/hs-codes/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      await hsCodeService.delete(req.params.id, req.user!.tenantId);
      res.json({ status: 'success', data: { deleted: true } });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// COUNTRY RULES
// ============================================================

// GET /api/v1/rules/country-rules
rulesRouter.get(
  '/country-rules',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await countryRuleService.list(req.user!.tenantId, {
        fromCountry: req.query.fromCountry as string | undefined,
        toCountry:   req.query.toCountry   as string | undefined,
        status:      req.query.status       as string | undefined,
      });
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/rules/country-rules — admin create
rulesRouter.post(
  '/country-rules',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateCountryRuleDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await countryRuleService.create(req.body, req.user!.tenantId);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// PATCH /api/v1/rules/country-rules/:id — admin update
rulesRouter.patch(
  '/country-rules/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await countryRuleService.update(req.params.id, req.body, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// GET /api/v1/rules/country-rules/check — quick trade route check
rulesRouter.get(
  '/country-rules/check',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const { from, to, agreement } = req.query as Record<string, string>;
      if (!from || !to) {
        res.status(400).json({ status: 'error', code: 'MISSING_PARAMS', message: '?from=XX&to=XX required' });
        return;
      }
      const data = await countryRuleService.check(from, to, agreement, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// RVC CALCULATIONS
// ============================================================

// GET /api/v1/rules/rvc/:applicationId
rulesRouter.get(
  '/rvc/:applicationId',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await rvcService.getByApplication(req.params.applicationId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// RULE SETS — Admin CRUD
// ============================================================

// GET /api/v1/rules/rulesets
rulesRouter.get(
  '/rulesets',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await ruleSetService.list(req.user!.tenantId, {
        type:   req.query.type   as string | undefined,
        status: req.query.status as string | undefined,
      });
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// GET /api/v1/rules/rulesets/:id
rulesRouter.get(
  '/rulesets/:id',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await ruleSetService.getById(req.params.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/rules/rulesets — admin create
rulesRouter.post(
  '/rulesets',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateRuleSetDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await ruleSetService.create(req.body, req.user!.id, req.user!.tenantId);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// PATCH /api/v1/rules/rulesets/:id — admin update
rulesRouter.patch(
  '/rulesets/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(UpdateRuleSetDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await ruleSetService.update(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/rules/rulesets/:id/publish — admin publish
rulesRouter.post(
  '/rulesets/:id/publish',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await ruleSetService.publish(req.params.id, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// DELETE /api/v1/rules/rulesets/:id — admin deprecate
rulesRouter.delete(
  '/rulesets/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await ruleSetService.deprecate(req.params.id, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);
