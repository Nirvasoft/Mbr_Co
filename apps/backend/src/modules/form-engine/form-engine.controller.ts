import { Router, Response, NextFunction } from 'express';
import { jwtAuthGuard, rolesGuard, AuthRequest } from '../auth/guards/auth.guard';
import { formTemplateService } from './services/form-template.service';
import { applicationService }  from './services/application.service';
import { hsCodeService }        from './services/hs-code.service';
import { fieldLibraryService,
  CreateFieldTemplateDto, UpdateFieldTemplateDto, FieldLibraryFilterDto,
} from './services/field-library.service';  // P2-4
import {
  TemplateFilterDto, CreateFormTemplateDto, UpdateFormTemplateDto, PublishTemplateDto,
} from './dto/form-template.dto';
import {
  CreateApplicationDto, UpdateApplicationDto, SubmitApplicationDto, ApplicationFilterDto,
} from './dto/application.dto';

export const formTemplateRouter  = Router();
export const applicationRouter   = Router();
export const fieldLibraryRouter  = Router();  // P2-4

// ── Validation helpers ─────────────────────────────────────────
function validateBody<T>(schema: { safeParse: (d: unknown) => any }) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const r = schema.safeParse(req.body);
    if (!r.success) {
      res.status(400).json({ status: 'error', code: 'VALIDATION_ERROR', errors: r.error.errors.map((e: any) => ({ field: e.path.join('.'), message: e.message })) });
      return;
    }
    req.body = r.data;
    next();
  };
}

function handleError(err: any, res: Response) {
  const status  = err.statusCode ?? 500;
  const code    = err.code       ?? 'INTERNAL_ERROR';
  const message = err.message    ?? 'Internal server error';
  if (status >= 500) console.error('[FormEngine]', err);
  res.status(status).json({ status: 'error', code, message, ...(err.errors ? { errors: err.errors } : {}) });
}

// ============================================================
// FORM TEMPLATES — Public + Admin
// ============================================================

// GET /api/v1/form-templates — list
formTemplateRouter.get('/', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const filters = TemplateFilterDto.parse(req.query);
    const result  = await formTemplateService.list(filters, req.user!.tenantId);
    res.json({ status: 'success', ...result });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/form-templates/:id
formTemplateRouter.get('/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const lang = (req.query.lang as string) ?? 'en';
    const data = await formTemplateService.getById(req.params.id, req.user!.tenantId, lang);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/form-templates/:id/schema?lang=en  — P1-2: dedicated schema endpoint
formTemplateRouter.get('/:id/schema', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const lang = (req.query.lang as string) ?? 'en';
    const data = await formTemplateService.getById(req.params.id, req.user!.tenantId, lang);
    // Return only schema, uiSchema, and validationRules — not the full template metadata
    res.json({
      status: 'success',
      data: {
        templateId:      data.id,
        code:            data.code,
        cooType:         data.cooType,
        version:         data.version,
        lang,
        schema:          data.schema,
        uiSchema:        data.uiSchema,
        validationRules: data.validationRules,
        defaultValues:   data.defaultValues,
      },
    });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/form-templates/:id/versions
formTemplateRouter.get('/:id/versions', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await formTemplateService.getVersions(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/form-templates — Admin: create template
formTemplateRouter.post(
  '/',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateFormTemplateDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await formTemplateService.create(req.body, req.user!.id, req.user!.tenantId);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// PATCH /api/v1/form-templates/:id — Admin: update DRAFT template
formTemplateRouter.patch(
  '/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(UpdateFormTemplateDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await formTemplateService.update(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/form-templates/:id/publish — Admin
formTemplateRouter.post(
  '/:id/publish',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(PublishTemplateDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await formTemplateService.publish(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/form-templates/:id/new-version — Admin
formTemplateRouter.post(
  '/:id/new-version',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await formTemplateService.newVersion(req.params.id, req.user!.id, req.user!.tenantId);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// DELETE /api/v1/form-templates/:id — Admin: deprecate
formTemplateRouter.delete(
  '/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await formTemplateService.deprecate(req.params.id, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ── HS Code lookup (public within tenant) ──────────────────────
// GET /api/v1/form-templates/hs-codes/search?q=&limit=
formTemplateRouter.get('/hs-codes/search', jwtAuthGuard, (req: AuthRequest, res: Response) => {
  const q      = (req.query.q as string) ?? '';
  const limit  = parseInt((req.query.limit as string) ?? '20', 10);
  const result = hsCodeService.search(q, limit);
  res.json({ status: 'success', data: result });
});

// GET /api/v1/form-templates/hs-codes/chapters
formTemplateRouter.get('/hs-codes/chapters', jwtAuthGuard, (_req: AuthRequest, res: Response) => {
  res.json({ status: 'success', data: hsCodeService.getChapters() });
});

// GET /api/v1/form-templates/hs-codes/:code
formTemplateRouter.get('/hs-codes/:code', jwtAuthGuard, (req: AuthRequest, res: Response) => {
  const found = hsCodeService.getByCode(req.params.code);
  if (!found) return res.status(404).json({ status: 'error', code: 'HS_CODE_NOT_FOUND', message: 'HS code not found' });
  res.json({ status: 'success', data: found });
});

// ============================================================
// COO APPLICATIONS
// ============================================================

// GET /api/v1/applications
applicationRouter.get('/', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const filters = ApplicationFilterDto.parse(req.query);
    const result  = await applicationService.list(filters, req.user!.tenantId);
    res.json({ status: 'success', ...result });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/applications/:id
applicationRouter.get('/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await applicationService.getById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/applications — create draft or submit
applicationRouter.post(
  '/',
  jwtAuthGuard,
  validateBody(CreateApplicationDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0] ?? req.ip;
      const data = await applicationService.create(req.body, req.user!.id, req.user!.tenantId, ipAddress);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// PUT /api/v1/applications/:id — update draft
applicationRouter.put(
  '/:id',
  jwtAuthGuard,
  validateBody(UpdateApplicationDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await applicationService.update(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/applications/:id/submit
applicationRouter.post(
  '/:id/submit',
  jwtAuthGuard,
  validateBody(SubmitApplicationDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await applicationService.submit(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/applications/:id/draft — auto-save draft
applicationRouter.post('/:id/draft', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await applicationService.saveDraft(req.params.id, req.body, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/applications/:id/cancel
applicationRouter.post('/:id/cancel', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = req.body;
    const data = await applicationService.cancel(req.params.id, reason ?? '', req.user!.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/applications/validate — preview validation result
applicationRouter.post('/validate', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { templateId, formData } = req.body;
    const data = await applicationService.validateFormData(templateId, formData, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// P2-4: FIELD LIBRARY — Reusable field templates
// ============================================================

// GET /api/v1/field-library
fieldLibraryRouter.get('/', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const filters = FieldLibraryFilterDto.parse(req.query);
    const result  = await fieldLibraryService.list(filters, req.user!.tenantId);
    res.json({ status: 'success', ...result });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/field-library/tags
fieldLibraryRouter.get('/tags', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tags = await fieldLibraryService.getTags(req.user!.tenantId);
    res.json({ status: 'success', data: tags });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/field-library/:id
fieldLibraryRouter.get('/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await fieldLibraryService.getById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/field-library — Admin
fieldLibraryRouter.post(
  '/',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateFieldTemplateDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await fieldLibraryService.create(req.body, req.user!.id, req.user!.tenantId);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// PATCH /api/v1/field-library/:id — Admin
fieldLibraryRouter.patch(
  '/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(UpdateFieldTemplateDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await fieldLibraryService.update(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// DELETE /api/v1/field-library/:id — Admin
fieldLibraryRouter.delete(
  '/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await fieldLibraryService.delete(req.params.id, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);
