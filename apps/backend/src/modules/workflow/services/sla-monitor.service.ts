import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { workflowTaskService } from './workflow-task.service';
import { auditLog } from '../../../common/audit/audit.logger'; // §17.1

// ============================================================
// SLA Monitor Service — runs every 15 minutes
// Finds tasks with dueAt <= now and isSlaBreached = false
// Marks as breached, escalates, logs alert
// ============================================================

class SlaMonitorService {
  private intervalHandle: NodeJS.Timeout | null = null;

  // ── Start interval ────────────────────────────────────────────
  start(intervalMs = 15 * 60 * 1000): void {
    logger.info(`SLA monitor started (interval: ${intervalMs / 60000} min)`);
    this.run().catch(err => logger.error('SLA monitor first run failed', { error: err?.message }));
    this.intervalHandle = setInterval(() => {
      this.run().catch(err => logger.error('SLA monitor run failed', { error: err?.message }));
    }, intervalMs);
  }

  // ── Stop interval ─────────────────────────────────────────────
  stop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
      logger.info('SLA monitor stopped');
    }
  }

  // ── Single run ────────────────────────────────────────────────
  async run(): Promise<void> {
    const now = new Date();

    // Find tasks past their dueAt and not yet marked as breached
    const breachedTasks = await prisma.workflowTask.findMany({
      where: {
        status:       { in: ['PENDING', 'ACTIVE', 'IN_PROGRESS'] },
        dueAt:        { lte: now },
        isSlaBreached: false,
      },
      include: {
        instance: { select: { id: true, tenantId: true, entityId: true, definitionId: true,
          definition: { select: { steps: true } } } },
      },
    });

    if (breachedTasks.length === 0) return;

    logger.warn(`SLA monitor: ${breachedTasks.length} task(s) breached SLA`);

    for (const task of breachedTasks) {
      try {
        // Mark as breached
        await prisma.workflowTask.update({
          where: { id: task.id },
          data:  { isSlaBreached: true, slaBreachedAt: now, priority: 'URGENT' },
        });

        // Find step def to check escalationHours
        const stepDef = (task.instance.definition.steps as any[])
          .find((s: any) => s.stepKey === task.stepKey);

        const breachMinutes = task.dueAt
          ? Math.round((now.getTime() - task.dueAt.getTime()) / 60000)
          : 0;

        // §17.1 — audit SLA breach
        auditLog({ tenantId: task.instance.tenantId, action: 'WF_SLA_BREACH',
          entityType: 'WorkflowTask', entityId: task.id,
          metadata: { stepKey: task.stepKey, stepName: task.stepName,
            instanceId: task.instanceId, entityId: task.instance.entityId, breachMinutes } });

        logger.warn('SLA breached', {
          taskId:      task.id,
          stepKey:     task.stepKey,
          stepName:    task.stepName,
          instanceId:  task.instanceId,
          entityId:    task.instance.entityId,
          tenantId:    task.instance.tenantId,
          breachMinutes,
          escalateToRoles: stepDef?.escalateToRoles ?? [],
        });

        // Escalate if step has escalationHours defined and breach is past it
        const escalationHours = stepDef?.escalationHours;
        if (escalationHours && breachMinutes >= escalationHours * 60) {
          await workflowTaskService.escalate(task.id, task.instance.tenantId);
          logger.warn('Task auto-escalated after SLA breach', { taskId: task.id, breachMinutes });
        }

        // TODO Phase 4: send real email/push notification to role holders + supervisors
        // await notificationService.sendSlaBreachAlert(task, stepDef);

      } catch (err: any) {
        logger.error('SLA monitor: failed to process task breach', { taskId: task.id, error: err?.message });
      }
    }
  }

  // ── Check approaching SLA (warn before breach) ────────────────
  async runApproachingWarnings(warnBeforeMinutes = 60): Promise<void> {
    const now         = new Date();
    const warnBefore  = new Date(now.getTime() + warnBeforeMinutes * 60000);

    const approaching = await prisma.workflowTask.findMany({
      where: {
        status:        { in: ['PENDING', 'ACTIVE', 'IN_PROGRESS'] },
        isSlaBreached: false,
        dueAt:         { gt: now, lte: warnBefore },
      },
      include: {
        instance: { select: { tenantId: true, entityId: true } },
      },
    });

    if (approaching.length === 0) return;

    for (const task of approaching) {
      const minsLeft = task.dueAt
        ? Math.round((task.dueAt.getTime() - now.getTime()) / 60000)
        : null;
      logger.info('SLA approaching', {
        taskId:    task.id,
        stepKey:   task.stepKey,
        stepName:  task.stepName,
        entityId:  task.instance.entityId,
        tenantId:  task.instance.tenantId,
        minsLeft,
      });
      // TODO Phase 4: send warning notification
    }
  }
}

export const slaMonitorService = new SlaMonitorService();
