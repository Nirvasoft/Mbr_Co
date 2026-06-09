import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import { DelegateTaskDto, TaskQueueFilterDto } from '../dto/workflow.dto';

// ============================================================
// Workflow Task Service — queue, delegate, escalate
// ============================================================

// ── Helper: resolve user display info from DB ─────────────────
async function resolveUser(userId: string | null): Promise<{ name: string; role: string } | null> {
  if (!userId) return null;
  try {
    const user = await prisma.user.findUnique({
      where:   { id: userId },
      select:  { firstName: true, lastName: true, displayName: true, roles: { select: { role: { select: { code: true } } } } },
    });
    if (!user) return { name: userId.slice(0, 8) + '…', role: 'UNKNOWN' };
    const name = user.displayName ?? `${user.firstName} ${user.lastName}`.trim();
    const role = user.roles[0]?.role?.code ?? 'USER';
    return { name, role };
  } catch {
    return null;
  }
}

class WorkflowTaskService {

  // ── My task queue ─────────────────────────────────────────────
  async getMyQueue(actorId: string, actorRoles: string[], tenantId: string, filters: TaskQueueFilterDto) {
    const statusFilter = filters.status
      ? [filters.status]
      : ['PENDING', 'ACTIVE', 'IN_PROGRESS', 'ESCALATED'];

    const isAdmin = actorRoles.includes('ADMIN') || actorRoles.includes('SUPER_ADMIN');

    const where: any = {
      status: { in: statusFilter },
      instance: { tenantId, status: 'ACTIVE' },
      // Admins see all tasks; others only see tasks assigned to them or their role
      ...(!isAdmin && {
        OR: [
          { assigneeId: actorId },
          { roleIds: { hasSome: actorRoles } },
        ],
      }),
    };

    if (filters.priority)                    where.priority      = filters.priority;
    if (filters.isSlaBreached !== undefined) where.isSlaBreached = filters.isSlaBreached;
    if (filters.stepKey)                     where.stepKey       = filters.stepKey;

    const [tasks, total] = await Promise.all([
      prisma.workflowTask.findMany({
        where,
        orderBy: [
          { isSlaBreached: 'desc' },
          { priority:      'desc' },
          { dueAt:         'asc'  },
          { createdAt:     'asc'  },
        ],
        skip:  (filters.page - 1) * filters.limit,
        take:  filters.limit,
        include: {
          instance: {
            select: { id: true, entityId: true, status: true, variables: true },
          },
        },
      }),
      prisma.workflowTask.count({ where }),
    ]);

    // Enrich with application data
    const applicationIds = [...new Set(tasks.map(t => t.instance.entityId))];

    // Build application filter — optionally filter by cooType or search text
    const appWhere: any = { id: { in: applicationIds } };
    if (filters.cooType) appWhere.cooType = filters.cooType;
    if (filters.search) {
      appWhere.OR = [
        { applicationNo: { contains: filters.search, mode: 'insensitive' } },
        { organization: { legalName: { contains: filters.search, mode: 'insensitive' } } },
      ];
    }

    const applications = await prisma.cooApplication.findMany({
      where:  appWhere,
      select: {
        id:            true,
        applicationNo: true,
        cooType:       true,
        priority:      true,
        organization:  { select: { id: true, legalName: true } },
      },
    });
    const appMap = new Map(applications.map(a => [a.id, a]));

    // Only keep tasks whose application passed the filter
    const filteredTasks = (filters.cooType || filters.search)
      ? tasks.filter(t => appMap.has(t.instance.entityId))
      : tasks;

    const items = filteredTasks.map(task => {
      const app = appMap.get(task.instance.entityId);
      const slaRemainingMinutes = task.dueAt
        ? Math.max(0, Math.round((task.dueAt.getTime() - Date.now()) / 60000))
        : null;

      return {
        id:              task.id,
        instanceId:      task.instanceId,
        stepKey:         task.stepKey,
        stepName:        task.stepName,
        stepType:        task.stepType,
        status:          task.status,
        priority:        task.priority,
        assigneeId:      task.assigneeId,
        assignedAt:      task.startedAt ?? task.createdAt,
        roleIds:         task.roleIds,
        dueAt:           task.dueAt,
        isSlaBreached:   task.isSlaBreached,
        slaBreachedAt:   task.slaBreachedAt,
        slaRemainingMinutes,
        createdAt:       task.createdAt,
        applicationId:   app?.id,
        applicationNo:   app?.applicationNo,
        cooType:         app?.cooType,
        orgName:         app?.organization?.legalName,
        applicationPriority: app?.priority,
        availableActions: this.getAvailableActions(task, actorId, actorRoles),
      };
    });

    // Spec-aligned envelope: { data: { total, items } }
    const filteredTotal = (filters.cooType || filters.search) ? filteredTasks.length : total;
    return {
      data: {
        total: filteredTotal,
        items,
        page:       filters.page,
        limit:      filters.limit,
        totalPages: Math.ceil(filteredTotal / filters.limit),
      },
    };
  }

  // ── Get task by ID ────────────────────────────────────────────
  async getById(taskId: string, actorId: string, actorRoles: string[], tenantId: string) {
    const task = await prisma.workflowTask.findUnique({
      where: { id: taskId },
      include: {
        instance: {
          select: {
            id:             true,
            entityId:       true,
            tenantId:       true,
            status:         true,
            currentStepKey: true,
            variables:      true,
            definition: {
              select: { id: true, name: true, version: true, steps: { orderBy: { sortOrder: 'asc' } } },
            },
          },
        },
        transitions: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!task) throw Object.assign(new Error('Task not found'), { statusCode: 404, code: 'TASK_NOT_FOUND' });
    if (task.instance.tenantId !== tenantId) throw Object.assign(new Error('Task not found'), { statusCode: 404, code: 'TASK_NOT_FOUND' });

    const app = await prisma.cooApplication.findFirst({
      where: { id: task.instance.entityId },
      include: {
        organization: { select: { id: true, legalName: true, uen: true } },
        template:     { select: { id: true, name: true, cooType: true } },
        membership:   { select: { id: true, memberNo: true, status: true } },
        documents:    true,
      },
    });

    const slaRemainingMinutes = task.dueAt
      ? Math.round((task.dueAt.getTime() - Date.now()) / 60000)
      : null;

    // Resolve assignee name if present
    const assigneeInfo = task.assigneeId ? await resolveUser(task.assigneeId) : null;

    return {
      ...task,
      slaRemainingMinutes,
      assigneeInfo,
      availableActions: this.getAvailableActions(task, actorId, actorRoles),
      application: app,
    };
  }

  // ── Delegate a task ───────────────────────────────────────────
  async delegate(taskId: string, dto: DelegateTaskDto, actorId: string, actorRoles: string[], tenantId: string) {
    const task = await prisma.workflowTask.findUnique({
      where: { id: taskId },
      include: { instance: { select: { tenantId: true, id: true } } },
    });

    if (!task) throw Object.assign(new Error('Task not found'), { statusCode: 404, code: 'TASK_NOT_FOUND' });
    if (task.instance.tenantId !== tenantId) throw Object.assign(new Error('Task not found'), { statusCode: 404, code: 'TASK_NOT_FOUND' });
    if (!['PENDING', 'ACTIVE', 'IN_PROGRESS'].includes(task.status)) {
      throw Object.assign(new Error('Task cannot be delegated in current status'), { statusCode: 422, code: 'TASK_NOT_ACTIONABLE' });
    }

    const canDelegate =
      task.assigneeId === actorId ||
      task.roleIds.some(r => actorRoles.includes(r)) ||
      actorRoles.includes('ADMIN');
    if (!canDelegate) throw Object.assign(new Error('Not authorized to delegate this task'), { statusCode: 403, code: 'TASK_FORBIDDEN' });

    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      await tx.workflowTask.update({
        where: { id: taskId },
        data:  {
          status:        'COMPLETED',
          action:        'DELEGATE',
          completedAt:   now,
          completedBy:   actorId,
          delegatedTo:   dto.delegateToUserId,
          delegatedAt:   now,
          delegateReason:dto.reason,
        },
      });

      await tx.workflowTransition.create({
        data: {
          instanceId:  task.instanceId,
          fromTaskId:  taskId,
          toStepKey:   task.stepKey,
          action:      'DELEGATE',
          performedBy: actorId,
          remarks:     dto.reason,
        },
      });

      return tx.workflowTask.create({
        data: {
          instanceId:  task.instanceId,
          stepKey:     task.stepKey,
          stepName:    task.stepName,
          stepType:    task.stepType,
          assigneeId:  dto.delegateToUserId,
          assigneeType:'USER',
          roleIds:     task.roleIds,
          status:      'PENDING',
          priority:    task.priority,
          dueAt:       task.dueAt,
          metadata:    { delegatedFrom: actorId, originalTaskId: taskId, reason: dto.reason },
        },
      });
    });

    auditLog({ tenantId, userId: actorId, action: 'TASK_DELEGATED', resource: 'WorkflowTask', resourceId: taskId, metadata: { delegateTo: dto.delegateToUserId, reason: dto.reason } });
    logger.info('Task delegated', { taskId, from: actorId, to: dto.delegateToUserId });
    return updated;
  }

  // ── Escalate a task ───────────────────────────────────────────
  async escalate(taskId: string, tenantId: string): Promise<void> {
    const task = await prisma.workflowTask.findUnique({
      where: { id: taskId },
      include: {
        instance: {
          select: {
            tenantId:    true,
            definitionId:true,
            definition:  { select: { steps: true } },
          },
        },
      },
    });
    if (!task) return;
    if (task.instance.tenantId !== tenantId) return;

    const stepDef = (task.instance.definition.steps as any[])
      .find((s: any) => s.stepKey === task.stepKey);
    const escalateToRoles = stepDef?.escalateToRoles ?? [];

    await prisma.workflowTask.update({
      where: { id: taskId },
      data:  {
        status:   'ESCALATED',
        priority: 'URGENT',
        roleIds:  escalateToRoles.length > 0 ? escalateToRoles : task.roleIds,
      },
    });

    logger.info('Task escalated', { taskId, stepKey: task.stepKey, escalateToRoles });
  }

  // ── Start a task (mark IN_PROGRESS when officer opens it) ─────
  async startTask(taskId: string, actorId: string, actorRoles: string[], tenantId: string) {
    const task = await prisma.workflowTask.findUnique({
      where: { id: taskId },
      include: { instance: { select: { tenantId: true } } },
    });
    if (!task || task.instance.tenantId !== tenantId) throw Object.assign(new Error('Task not found'), { statusCode: 404, code: 'TASK_NOT_FOUND' });
    if (task.status !== 'PENDING') return task;

    const canAct = task.assigneeId === actorId || task.roleIds.some(r => actorRoles.includes(r)) || actorRoles.includes('ADMIN');
    if (!canAct) throw Object.assign(new Error('Not authorized'), { statusCode: 403, code: 'TASK_FORBIDDEN' });

    return prisma.workflowTask.update({
      where: { id: taskId },
      data:  { status: 'IN_PROGRESS', startedAt: new Date(), assigneeId: actorId, assigneeType: 'USER' },
    });
  }

  // ── Private: available actions per actor ──────────────────────
  private getAvailableActions(task: any, actorId: string, actorRoles: string[]): string[] {
    if (!['PENDING', 'ACTIVE', 'IN_PROGRESS', 'ESCALATED'].includes(task.status)) return [];

    const isAdmin    = actorRoles.includes('ADMIN') || actorRoles.includes('SUPER_ADMIN');
    const isAssignee = task.assigneeId === actorId;
    const hasRole    = task.roleIds.some((r: string) => actorRoles.includes(r));

    if (!isAdmin && !isAssignee && !hasRole) return [];

    const actions = ['APPROVE', 'REJECT', 'REQUEST_INFO'];
    if (['APPROVAL', 'REVIEW'].includes(task.stepType)) actions.push('REWORK');
    if (task.roleIds.length > 0) actions.push('DELEGATE');
    if (isAdmin) actions.push('REASSIGN', 'ESCALATE');

    return actions;
  }
}

export const workflowTaskService = new WorkflowTaskService();
export { resolveUser };
