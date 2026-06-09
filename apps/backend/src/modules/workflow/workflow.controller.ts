import { Router, Response } from 'express';
import { jwtAuthGuard, rolesGuard, AuthRequest } from '../auth/guards/auth.guard';
import { workflowDefinitionService } from './services/workflow-definition.service';
import { workflowEngineService }     from './services/workflow-engine.service';
import { workflowTaskService }        from './services/workflow-task.service';
import { delegationRuleService }      from './services/delegation-rule.service';
import {
  TaskActionDto,
  DelegateTaskDto,
  TaskQueueFilterDto,
  CreateWorkflowDefinitionDto,
  UpdateWorkflowDefinitionDto,
  PublishWorkflowDto,
  CreateDelegationRuleDto,
} from './dto/workflow.dto';

export const taskRouter          = Router();
export const workflowRouter      = Router();
export const delegationRouter    = Router();

// ── Error helper ───────────────────────────────────────────────
function handleError(err: any, res: Response) {
  const status  = err.statusCode ?? 500;
  const code    = err.code       ?? 'INTERNAL_ERROR';
  const message = err.message    ?? 'Internal server error';
  if (status >= 500) console.error('[Workflow]', err);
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
// TASKS — Officer Task Queue
// ============================================================

// GET /api/v1/tasks/my-queue
taskRouter.get('/my-queue', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const filters = TaskQueueFilterDto.parse(req.query);
    const result  = await workflowTaskService.getMyQueue(
      req.user!.id, req.user!.roles, req.user!.tenantId, filters,
    );
    res.json({ status: 'success', ...result });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/tasks/:id
taskRouter.get('/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await workflowTaskService.getById(
      req.params.id, req.user!.id, req.user!.roles, req.user!.tenantId,
    );
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/tasks/:id/start  — claim task (mark IN_PROGRESS)
taskRouter.post('/:id/start', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await workflowTaskService.startTask(
      req.params.id, req.user!.id, req.user!.roles, req.user!.tenantId,
    );
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/tasks/:id/action
taskRouter.post(
  '/:id/action',
  jwtAuthGuard,
  validateBody(TaskActionDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await workflowEngineService.processAction(
        req.params.id, req.body, req.user!.id, req.user!.roles, req.user!.tenantId,
      );
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/tasks/:id/delegate
taskRouter.post(
  '/:id/delegate',
  jwtAuthGuard,
  validateBody(DelegateTaskDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await workflowTaskService.delegate(
        req.params.id, req.body, req.user!.id, req.user!.roles, req.user!.tenantId,
      );
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// APPLICATIONS — Workflow History
// ============================================================
// Note: mounted on applicationRouter prefix externally via app.ts
// GET /api/v1/applications/:id/workflow-history
export const applicationWorkflowRouter = Router({ mergeParams: true });

applicationWorkflowRouter.get(
  '/workflow-history',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await workflowEngineService.getWorkflowHistory(
        req.params.id, req.user!.tenantId,
      );
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/applications/:id/workflow/start  — (Admin) manually start workflow
applicationWorkflowRouter.post(
  '/workflow/start',
  jwtAuthGuard,
  rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await workflowEngineService.startWorkflow(
        req.params.id, req.user!.tenantId,
      );
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// WORKFLOW DEFINITIONS — Admin CRUD
// ============================================================

// GET /api/v1/workflows
workflowRouter.get('/', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await workflowDefinitionService.list(req.user!.tenantId, req.query as any);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /api/v1/workflows/:id
workflowRouter.get('/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await workflowDefinitionService.getById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /api/v1/workflows  — Admin
workflowRouter.post(
  '/',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(CreateWorkflowDefinitionDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await workflowDefinitionService.create(req.body, req.user!.id, req.user!.tenantId);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// PATCH /api/v1/workflows/:id  — Admin
workflowRouter.patch(
  '/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(UpdateWorkflowDefinitionDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await workflowDefinitionService.update(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/workflows/:id/publish  — Admin
workflowRouter.post(
  '/:id/publish',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  validateBody(PublishWorkflowDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await workflowDefinitionService.publish(req.params.id, req.body, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// POST /api/v1/workflows/:id/new-version  — Admin
workflowRouter.post(
  '/:id/new-version',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await workflowDefinitionService.newVersion(req.params.id, req.user!.id, req.user!.tenantId);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// DELETE /api/v1/workflows/:id  — Admin (deprecate)
workflowRouter.delete(
  '/:id',
  jwtAuthGuard, rolesGuard('ADMIN', 'SUPER_ADMIN'),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await workflowDefinitionService.deprecate(req.params.id, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// ============================================================
// DELEGATION RULES — OOO / Standing delegation
// ============================================================

// POST /api/v1/delegation-rules
delegationRouter.post(
  '/',
  jwtAuthGuard,
  validateBody(CreateDelegationRuleDto),
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await delegationRuleService.create(req.body, req.user!.id, req.user!.tenantId);
      res.status(201).json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// GET /api/v1/delegation-rules/my  — rules I have set up
delegationRouter.get(
  '/my',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const showAll = req.query.showAll === 'true';
      const data    = await delegationRuleService.listForUser(req.user!.id, req.user!.tenantId, showAll);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// GET /api/v1/delegation-rules/received  — rules delegated TO me
delegationRouter.get(
  '/received',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await delegationRuleService.listReceivedForUser(req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);

// DELETE /api/v1/delegation-rules/:id  — deactivate my rule
delegationRouter.delete(
  '/:id',
  jwtAuthGuard,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = await delegationRuleService.deactivate(req.params.id, req.user!.id, req.user!.tenantId);
      res.json({ status: 'success', data });
    } catch (err) { handleError(err, res); }
  },
);
