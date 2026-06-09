import { z } from 'zod';

// ── Task Action ──────────────────────────────────────────────────
export const TaskActionDto = z.object({
  action:   z.enum(['APPROVE', 'REJECT', 'REWORK', 'REQUEST_INFO', 'ESCALATE', 'REASSIGN']),
  remarks:  z.string().optional(),
  formData: z.record(z.any()).optional(),
  assigneeId: z.string().uuid().optional(), // for REASSIGN
});
export type TaskActionDto = z.infer<typeof TaskActionDto>;

// ── Delegate Task ────────────────────────────────────────────────
export const DelegateTaskDto = z.object({
  delegateToUserId: z.string().uuid(),
  reason:           z.string().min(1),
  expiresAt:        z.string().datetime().optional(),
});
export type DelegateTaskDto = z.infer<typeof DelegateTaskDto>;

// ── Task Queue Filter ────────────────────────────────────────────
export const TaskQueueFilterDto = z.object({
  status:       z.string().optional(),
  stepKey:      z.string().optional(),
  priority:     z.string().optional(),
  isSlaBreached:z.enum(['true', 'false']).transform(v => v === 'true').optional(),
  cooType:      z.string().optional(),
  search:       z.string().optional(),
  page:         z.coerce.number().int().positive().default(1),
  limit:        z.coerce.number().int().min(1).max(100).default(20),
});
export type TaskQueueFilterDto = z.infer<typeof TaskQueueFilterDto>;

// ── Create Workflow Definition ────────────────────────────────────
export const CreateWorkflowDefinitionDto = z.object({
  code:        z.string().min(1).max(64),
  name:        z.string().min(1).max(128),
  description: z.string().optional(),
  cooType:     z.enum(['FORM_D','FORM_E','FORM_AK','RCEP_COO','NON_PREFERENTIAL','CHAMBER_CERT','BACK_TO_BACK','MOVEMENT_CERT']).optional(),
  isDefault:   z.boolean().default(false),
  slaConfig:   z.record(z.any()).optional(),
  escalationConfig: z.record(z.any()).optional(),
  steps: z.array(z.object({
    stepKey:        z.string().min(1),
    stepType:       z.enum(['START','END','REVIEW','APPROVAL','REJECTION','REWORK','PARALLEL_GATEWAY','EXCLUSIVE_GATEWAY','SYSTEM_TASK','NOTIFICATION','TIMER']),
    name:           z.string().min(1),
    description:    z.string().optional(),
    roleIds:        z.array(z.string()).default([]),
    isParallel:     z.boolean().default(false),
    isOptional:     z.boolean().default(false),
    slaHours:       z.number().int().positive().optional(),
    escalationHours:z.number().int().positive().optional(),
    escalateToRoles:z.array(z.string()).default([]),
    allowDelegation:z.boolean().default(true),
    sortOrder:      z.number().int().min(0),
    nextStepKey:    z.string().optional(),
    conditionalNext:z.array(z.object({ condition: z.string(), nextStepKey: z.string() })).optional(),
  })).min(1),
});
export type CreateWorkflowDefinitionDto = z.infer<typeof CreateWorkflowDefinitionDto>;

// ── Update Workflow Definition ────────────────────────────────────
export const UpdateWorkflowDefinitionDto = CreateWorkflowDefinitionDto.partial();
export type UpdateWorkflowDefinitionDto = z.infer<typeof UpdateWorkflowDefinitionDto>;

// ── Publish Workflow Definition ───────────────────────────────────
export const PublishWorkflowDto = z.object({
  changeNote: z.string().optional(),
});
export type PublishWorkflowDto = z.infer<typeof PublishWorkflowDto>;

// ── Create Delegation Rule ────────────────────────────────────────
export const CreateDelegationRuleDto = z.object({
  delegateeId: z.string().uuid(),
  roleIds:     z.array(z.string()).default([]),
  startAt:     z.string().datetime(),
  endAt:       z.string().datetime(),
  reason:      z.string().optional(),
});
export type CreateDelegationRuleDto = z.infer<typeof CreateDelegationRuleDto>;
