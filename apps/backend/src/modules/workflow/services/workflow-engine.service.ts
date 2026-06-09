import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import { workflowDefinitionService } from './workflow-definition.service';
import { resolveUser } from './workflow-task.service';
import { delegationRuleService } from './delegation-rule.service';
import { TaskActionDto } from '../dto/workflow.dto';
import { rulesEngineService } from '../../rules/services/rules-engine.service';

// ============================================================
// Workflow Engine Service — startWorkflow, processAction, history
// ============================================================

class WorkflowEngineService {

  // ── Check delegation rules for a set of roleIds; returns override assigneeId if found
  private async applyDelegationRules(
    roleIds: string[],
    tenantId: string,
  ): Promise<{ assigneeId?: string; assigneeType?: string }> {
    if (roleIds.length === 0) return {};

    // Find users who hold these roles in the tenant and have an active delegation rule
    const userRoles = await prisma.userRole.findMany({
      where: {
        role: { code: { in: roleIds } },
        user: { tenantId, isActive: true },
      },
      select: { userId: true, role: { select: { code: true } } },
    });

    for (const { userId, role } of userRoles) {
      const delegateeId = await delegationRuleService.findActiveDelegatee(userId, role.code, tenantId);
      if (delegateeId) {
        logger.info('Delegation rule applied: routing task to delegatee', { delegatorId: userId, delegateeId, role: role.code });
        return { assigneeId: delegateeId, assigneeType: 'USER' };
      }
    }
    return {};
  }

  // ── Start a workflow for a submitted COO application ─────────
  async startWorkflow(applicationId: string, tenantId: string): Promise<any> {
    // Load application
    const app = await prisma.cooApplication.findFirst({
      where: { id: applicationId, tenantId },
      select: { id: true, cooType: true, workflowInstanceId: true, priority: true },
    });
    if (!app) throw Object.assign(new Error('Application not found'), { statusCode: 404, code: 'APP_NOT_FOUND' });
    if (app.workflowInstanceId) {
      // Already has a workflow instance
      return prisma.workflowInstance.findUnique({ where: { id: app.workflowInstanceId } });
    }

    // Find default workflow definition for this tenant + COO type
    const definition = await workflowDefinitionService.getDefaultForTenant(tenantId, app.cooType);
    if (!definition) {
      logger.warn('No default published workflow definition found for tenant', { tenantId, cooType: app.cooType });
      return null;
    }

    const firstStep = definition.steps[0];
    if (!firstStep) throw Object.assign(new Error('Workflow has no steps'), { statusCode: 500, code: 'WF_NO_STEPS' });

    // Create instance + first task in a transaction
    const result = await prisma.$transaction(async (tx) => {
      const instance = await tx.workflowInstance.create({
        data: {
          tenantId,
          definitionId:  definition.id,
          entityType:    'COO_APPLICATION',
          entityId:      applicationId,
          status:        'ACTIVE',
          currentStepKey: firstStep.stepKey,
          variables:     { applicationId, cooType: app.cooType },
          history:       [],
        },
      });

      // First task
      const dueAt = firstStep.slaHours
        ? new Date(Date.now() + firstStep.slaHours * 3600000)
        : undefined;

      // First task — check for active delegation rules
      const firstDelegation = await this.applyDelegationRules(firstStep.roleIds, tenantId);

      await tx.workflowTask.create({
        data: {
          instanceId:   instance.id,
          stepKey:      firstStep.stepKey,
          stepName:     firstStep.name,
          stepType:     firstStep.stepType,
          roleIds:      firstStep.roleIds,
          assigneeId:   firstDelegation.assigneeId,
          assigneeType: (firstDelegation.assigneeType ?? 'ROLE') as any,
          status:       'PENDING',
          priority:     (app.priority as any) ?? 'NORMAL',
          dueAt,
        },
      });

      // Update CooApplication with workflowInstanceId
      await tx.cooApplication.update({
        where: { id: applicationId },
        data:  { workflowInstanceId: instance.id, status: 'UNDER_REVIEW' },
      });

      return instance;
    });

    logger.info('Workflow started', { applicationId, instanceId: result.id, definitionCode: definition.code });
    return result;
  }

  // ── Process a task action ─────────────────────────────────────
  async processAction(
    taskId: string,
    dto: TaskActionDto,
    actorId: string,
    actorRoles: string[],
    tenantId: string,
  ): Promise<any> {
    const task = await prisma.workflowTask.findUnique({
      where: { id: taskId },
      include: {
        instance: {
          include: {
            definition: { include: { steps: { orderBy: { sortOrder: 'asc' } } } },
          },
        },
      },
    });

    if (!task) throw Object.assign(new Error('Task not found'), { statusCode: 404, code: 'TASK_NOT_FOUND' });
    if (!['PENDING', 'ACTIVE', 'IN_PROGRESS'].includes(task.status)) {
      throw Object.assign(new Error(`Task is ${task.status} and cannot be actioned`), { statusCode: 422, code: 'TASK_NOT_ACTIONABLE' });
    }

    // Authorization: actor must have one of the task's roleIds OR be the direct assignee
    const canAct =
      task.assigneeId === actorId ||
      task.roleIds.some(r => actorRoles.includes(r)) ||
      actorRoles.includes('ADMIN') ||
      actorRoles.includes('SUPER_ADMIN');

    if (!canAct) {
      throw Object.assign(new Error('Not authorized to action this task'), { statusCode: 403, code: 'TASK_FORBIDDEN' });
    }

    const instance   = task.instance;
    const definition = instance.definition;
    const steps      = definition.steps;

    const currentStep = steps.find(s => s.stepKey === task.stepKey);
    if (!currentStep) throw Object.assign(new Error('Step definition not found'), { statusCode: 500, code: 'STEP_NOT_FOUND' });

    // Determine next step
    const nextStepKey = this.resolveNextStep(dto.action, currentStep, instance.variables as Record<string, any>);

    // Determine next CooApplication status
    const nextAppStatus = this.resolveAppStatus(dto.action, nextStepKey, steps);

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      // 1. Complete current task
      const completedTask = await tx.workflowTask.update({
        where: { id: taskId },
        data: {
          status:      'COMPLETED',
          action:      dto.action as any,
          remarks:     dto.remarks,
          formData:    dto.formData,
          completedAt: now,
          completedBy: actorId,
          startedAt:   task.startedAt ?? now,
        },
      });

      // 2. Record transition
      await tx.workflowTransition.create({
        data: {
          instanceId:  instance.id,
          fromTaskId:  taskId,
          toStepKey:   nextStepKey ?? null,
          action:      dto.action as any,
          performedBy: actorId,
          remarks:     dto.remarks,
        },
      });

      // 3. Update instance history
      const history = (instance.history as any[]) ?? [];
      history.push({
        stepKey:     task.stepKey,
        stepName:    task.stepName,
        action:      dto.action,
        performedBy: actorId,
        completedAt: now.toISOString(),
        duration:    task.startedAt
          ? Math.round((now.getTime() - task.startedAt.getTime()) / 60000)
          : null,
        slaMet: task.dueAt ? now <= task.dueAt : true,
        remarks: dto.remarks,
      });

      let nextTask: any = null;

      if (nextStepKey) {
        const nextStep = steps.find(s => s.stepKey === nextStepKey);
        if (nextStep && nextStep.stepType !== 'END') {
          const dueAt = nextStep.slaHours
            ? new Date(now.getTime() + nextStep.slaHours * 3600000)
            : undefined;

          // Check for active delegation rules before assigning the new task
          const delegation = await this.applyDelegationRules(nextStep.roleIds, tenantId);

          nextTask = await tx.workflowTask.create({
            data: {
              instanceId:   instance.id,
              stepKey:      nextStep.stepKey,
              stepName:     nextStep.name,
              stepType:     nextStep.stepType,
              roleIds:      nextStep.roleIds,
              assigneeId:   delegation.assigneeId,
              assigneeType: (delegation.assigneeType ?? 'ROLE') as any,
              status:       'PENDING',
              priority:     completedTask.priority,
              dueAt,
            },
          });

          await tx.workflowInstance.update({
            where: { id: instance.id },
            data:  { currentStepKey: nextStepKey, history: history as any },
          });
        } else {
          // END step — complete instance
          const startMs = instance.startedAt.getTime();
          await tx.workflowInstance.update({
            where: { id: instance.id },
            data: {
              status:        'COMPLETED',
              currentStepKey: nextStepKey,
              completedAt:   now,
              duration:      Math.round((now.getTime() - startMs) / 60000),
              history:       history as any,
            },
          });
        }
      } else {
        // No next step — complete instance (e.g. REJECT with no next)
        const startMs = instance.startedAt.getTime();
        await tx.workflowInstance.update({
          where: { id: instance.id },
          data: {
            status:      'COMPLETED',
            completedAt: now,
            duration:    Math.round((now.getTime() - startMs) / 60000),
            history:     history as any,
          },
        });
      }

      // 4. Update CooApplication status
      await tx.cooApplication.updateMany({
        where: { workflowInstanceId: instance.id },
        data:  { status: nextAppStatus as any, currentStepId: nextTask?.id ?? null },
      });

      return { completedTask, nextTask, nextStepKey };
    });

    auditLog({
      tenantId,
      userId:     actorId,
      action:     `TASK_${dto.action}`,
      resource:   'WorkflowTask',
      resourceId: taskId,
      metadata:   { stepKey: task.stepKey, nextStepKey: result.nextStepKey, remarks: dto.remarks },
    });

    // §17.1 G1-G3 — Write application-level outcome audit when status changes to a terminal/milestone state
    const appOutcomeMap: Record<string, string> = {
      APPROVED:         'APPLICATION_APPROVED',
      REJECTED:         'APPLICATION_REJECTED',
      REWORK_REQUIRED:  'APPLICATION_REWORK_REQUIRED',
    };
    const appOutcomeAction = appOutcomeMap[nextAppStatus];
    if (appOutcomeAction) {
      auditLog({
        tenantId,
        userId:     actorId,
        action:     appOutcomeAction,
        resource:   'CooApplication',
        resourceId: instance.entityId,  // entityId = applicationId (set on workflow start)
        metadata:   { taskId, stepKey: task.stepKey, remarks: dto.remarks },
      });
    }

    logger.info('Task action processed', { taskId, action: dto.action, actorId, nextStepKey: result.nextStepKey });

    // ── G5: Auto-trigger origin evaluation on REVIEW step APPROVE ───────
    // Fire-and-forget — does not block or affect the response
    if (dto.action === 'APPROVE' && ['REVIEW', 'APPROVAL'].includes(currentStep.stepType)) {
      setImmediate(async () => {
        try {
          const app = await prisma.cooApplication.findFirst({
            where:  { workflowInstanceId: instance.id },
            select: { id: true, formData: true, cooType: true },
          });
          if (!app || !app.formData) return;

          const fd = app.formData as any;
          const tradeAgreement     = fd.trade_agreement ?? fd.tradeAgreement ?? 'ASEAN_ATIGA';
          const originCountry      = fd.origin_country  ?? fd.originCountry  ?? 'SG';
          const destinationCountry = fd.destination_country ?? fd.destinationCountry ?? '';

          // Build goods array from form data goods_table or goods
          const rawGoods: any[] = fd.goods_table ?? fd.goods ?? [];
          if (!destinationCountry || rawGoods.length === 0) return;

          const goods = rawGoods.map((g: any, idx: number) => ({
            itemNo:             g.item_no   ?? g.itemNo   ?? idx + 1,
            hsCode:             g.hs_code   ?? g.hsCode   ?? '',
            description:        g.description,
            fobValue:           Number(g.invoice_value ?? g.fobValue ?? 0),
            currency:           g.currency  ?? 'USD',
            nonOriginMaterials: Number(g.non_origin_materials ?? g.nonOriginMaterials ?? 0),
            isWhollyObtained:   Boolean(g.is_wholly_obtained  ?? g.isWhollyObtained),
            ctcApplicable:      Boolean(g.ctc_applicable       ?? g.ctcApplicable),
          })).filter(g => g.hsCode);

          if (goods.length === 0) return;

          const evalResult = await rulesEngineService.evaluateOriginCompliance({
            applicationId:      app.id,
            tradeAgreement,
            originCountry,
            destinationCountry,
            goods,
            persistResults: true,
          }, tenantId, actorId);

          // Store evaluation result on the application as metadata
          await prisma.cooApplication.update({
            where: { id: app.id },
            data:  { metadata: { ...(fd.metadata ?? {}), originEvalResult: {
              overallStatus:  evalResult.overallStatus,
              tradeAgreement: evalResult.tradeAgreement,
              evaluatedAt:    evalResult.evaluatedAt,
              ruleSetVersion: evalResult.ruleSetVersion,
              itemCount:      evalResult.items.length,
              passCount:      evalResult.items.filter(i => i.status === 'PASS').length,
            }} as any },
          });

          logger.info('Auto origin evaluation complete', {
            applicationId: app.id,
            overallStatus: evalResult.overallStatus,
            tradeAgreement,
          });
        } catch (err) {
          logger.warn('Auto origin evaluation failed (non-blocking)', { taskId, err });
        }
      });
    }

    // ── Spec-aligned response shape ───────────────────────────
    const nextTaskData = result.nextTask;
    return {
      taskId,
      action:            dto.action,
      applicationStatus: nextAppStatus,
      nextStep: nextTaskData ? {
        stepKey:    nextTaskData.stepKey,
        stepName:   nextTaskData.stepName,
        assignedTo: nextTaskData.assigneeId
          ? `User: ${nextTaskData.assigneeId.slice(0, 8)}`
          : nextTaskData.roleIds.length > 0
            ? `Role: ${nextTaskData.roleIds.join(', ')}`
            : null,
        dueAt: nextTaskData.dueAt,
      } : null,
    };
  }

  // ── Get workflow history for an application ───────────────────
  async getWorkflowHistory(applicationId: string, tenantId: string): Promise<any> {
    const app = await prisma.cooApplication.findFirst({
      where: { id: applicationId, tenantId },
      select: { id: true, applicationNo: true, status: true, workflowInstanceId: true },
    });
    if (!app) throw Object.assign(new Error('Application not found'), { statusCode: 404, code: 'APP_NOT_FOUND' });
    if (!app.workflowInstanceId) return { applicationNo: app.applicationNo, status: app.status, timeline: [] };

    const instance = await prisma.workflowInstance.findUnique({
      where: { id: app.workflowInstanceId },
      include: {
        definition: { select: { name: true, version: true } },
        tasks: {
          orderBy: { createdAt: 'asc' },
          include: {
            transitions: { orderBy: { createdAt: 'asc' } },
          },
        },
      },
    });

    if (!instance) return { applicationNo: app.applicationNo, status: app.status, timeline: [] };

    // Resolve performedBy for each task (spec: { name, role })
    const uniqueActorIds = [...new Set(
      instance.tasks.map(t => t.completedBy).filter(Boolean) as string[]
    )];
    const resolvedActors = await Promise.all(
      uniqueActorIds.map(async uid => ({ uid, info: await resolveUser(uid) }))
    );
    const actorMap = new Map(resolvedActors.map(({ uid, info }) => [uid, info]));

    // Build timeline from tasks
    const timeline = instance.tasks.map((task) => ({
      stepKey:     task.stepKey,
      stepName:    task.stepName,
      stepType:    task.stepType,
      status:      task.status,
      action:      task.action,
      priority:    task.priority,
      assigneeId:  task.assigneeId,
      roleIds:     task.roleIds,
      remarks:     task.remarks,
      startedAt:   task.startedAt,
      completedAt: task.completedAt,
      completedBy: task.completedBy,
      // Spec-aligned: resolved actor object
      performedBy: task.completedBy ? actorMap.get(task.completedBy) ?? null : null,
      dueAt:       task.dueAt,
      isSlaBreached: task.isSlaBreached,
      slaBreachedAt: task.slaBreachedAt,
      duration:    task.completedAt && task.startedAt
        ? Math.round((task.completedAt.getTime() - task.startedAt.getTime()) / 60000)
        : null,
      slaMet: task.dueAt && task.completedAt ? task.completedAt <= task.dueAt : null,
      formData:    task.formData,
    }));

    return {
      applicationNo:      app.applicationNo,
      applicationStatus:  app.status,
      workflowDefinition: instance.definition.name,
      workflowVersion:    instance.definition.version,
      instanceStatus:     instance.status,
      startedAt:          instance.startedAt,
      completedAt:        instance.completedAt,
      duration:           instance.duration,
      currentStepKey:     instance.currentStepKey,
      timeline,
    };
  }

  // ── Private: resolve next step key based on action ───────────
  private resolveNextStep(
    action: string,
    currentStep: any,
    variables: Record<string, any>,
  ): string | null {
    // Check conditional next rules first
    if (currentStep.conditionalNext?.length) {
      for (const cond of currentStep.conditionalNext) {
        try {
          // Simple variable substitution: "action == APPROVE"
          const [lhs, op, rhs] = cond.condition.split(/\s+/);
          const lhsVal = lhs === 'action' ? action : (variables[lhs] ?? '');
          const rhsVal = rhs.replace(/['"]/g, '');
          const matched = op === '==' ? lhsVal === rhsVal : lhsVal !== rhsVal;
          if (matched) return cond.nextStepKey;
        } catch { /* ignore malformed condition */ }
      }
    }
    // Default: for APPROVE/REQUEST_INFO advance; for REJECT/REWORK no default advance unless defined
    if (['APPROVE', 'REQUEST_INFO'].includes(action) && currentStep.nextStepKey) {
      return currentStep.nextStepKey;
    }
    if (action === 'REJECT') return null; // terminate
    if (action === 'REWORK') return null; // goes back to applicant (handled via appStatus)
    return currentStep.nextStepKey ?? null;
  }

  // ── Private: map action to CooApplication status ─────────────
  private resolveAppStatus(action: string, nextStepKey: string | null, steps: any[]): string {
    if (action === 'REJECT')       return 'REJECTED';
    if (action === 'REWORK')       return 'REWORK_REQUIRED';
    if (action === 'REQUEST_INFO') return 'PENDING_DOCS';
    if (!nextStepKey)              return 'APPROVED';

    const nextStep = steps.find(s => s.stepKey === nextStepKey);
    if (!nextStep || nextStep.stepType === 'END') return 'APPROVED';
    if (['APPROVAL', 'REVIEW'].includes(nextStep.stepType)) return 'PENDING_APPROVAL';
    if (nextStep.stepType === 'SYSTEM_TASK') return 'UNDER_REVIEW';
    return 'UNDER_REVIEW';
  }
}

export const workflowEngineService = new WorkflowEngineService();
