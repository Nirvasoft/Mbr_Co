import { apiClient as api } from './auth.api';

// ── Types ─────────────────────────────────────────────────────

export type StepType =
  | 'START' | 'END' | 'REVIEW' | 'APPROVAL' | 'REJECTION' | 'REWORK'
  | 'PARALLEL_GATEWAY' | 'EXCLUSIVE_GATEWAY' | 'SYSTEM_TASK' | 'NOTIFICATION' | 'TIMER';

export type TaskStatus     = 'PENDING' | 'ACTIVE' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED' | 'ESCALATED';
export type TaskPriority   = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type TaskAction     = 'APPROVE' | 'REJECT' | 'REWORK' | 'REQUEST_INFO' | 'DELEGATE' | 'ESCALATE' | 'REASSIGN';
export type WfStatus       = 'DRAFT' | 'PUBLISHED' | 'DEPRECATED';
export type WfInstanceStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'SUSPENDED';

export interface PerformedBy {
  name: string;
  role: string;
}

export interface WorkflowTask {
  id:                  string;
  instanceId:          string;
  stepKey:             string;
  stepName:            string;
  stepType:            StepType;
  status:              TaskStatus;
  priority:            TaskPriority;
  assigneeId?:         string;
  assigneeInfo?:       PerformedBy | null;
  assignedAt?:         string;
  roleIds:             string[];
  dueAt?:              string;
  isSlaBreached:       boolean;
  slaBreachedAt?:      string;
  slaRemainingMinutes: number | null;
  createdAt:           string;
  completedAt?:        string;
  completedBy?:        string;
  action?:             TaskAction;
  remarks?:            string;
  formData?:           Record<string, any>;
  delegatedTo?:        string;
  // Enriched fields
  applicationId?:      string;
  applicationNo?:      string;
  cooType?:            string;
  orgName?:            string;
  availableActions:    string[];
  application?:        any;
}

export interface WorkflowTimeline {
  stepKey:       string;
  stepName:      string;
  stepType:      StepType;
  status:        TaskStatus;
  action?:       TaskAction;
  priority:      TaskPriority;
  assigneeId?:   string;
  roleIds:       string[];
  remarks?:      string;
  startedAt?:    string;
  completedAt?:  string;
  completedBy?:  string;
  performedBy?:  PerformedBy | null;  // resolved { name, role }
  dueAt?:        string;
  isSlaBreached: boolean;
  duration?:     number | null;
  slaMet?:       boolean | null;
  formData?:     any;
}

export interface WorkflowHistory {
  applicationNo:      string;
  applicationStatus:  string;
  workflowDefinition: string;
  workflowVersion:    number;
  instanceStatus:     WfInstanceStatus;
  startedAt:          string;
  completedAt?:       string;
  duration?:          number;
  currentStepKey?:    string;
  timeline:           WorkflowTimeline[];
}

export interface WorkflowStep {
  stepKey:         string;
  stepType:        StepType;
  name:            string;
  roleIds:         string[];
  slaHours?:       number;
  escalationHours?:number;
  sortOrder:       number;
  nextStepKey?:    string;
}

export interface WorkflowDefinition {
  id:          string;
  code:        string;
  name:        string;
  description?: string;
  version:     number;
  cooType?:    string;
  status:      WfStatus;
  isDefault:   boolean;
  publishedAt?: string;
  steps:       WorkflowStep[];
  _count?:     { steps: number; instances: number };
}

// ── Task API ──────────────────────────────────────────────────

export interface MyQueueResponse {
  data: {
    total:      number;
    items:      WorkflowTask[];
    page:       number;
    limit:      number;
    totalPages: number;
  };
}

export interface TaskActionResponse {
  taskId:            string;
  action:            TaskAction;
  applicationStatus: string;
  nextStep: {
    stepKey:    string;
    stepName:   string;
    assignedTo: string | null;
    dueAt:      string | null;
  } | null;
}

export interface DelegationRule {
  id:          string;
  userId:      string;
  delegateeId: string;
  roleIds:     string[];
  startAt:     string;
  endAt:       string;
  reason?:     string;
  isActive:    boolean;
  isExpired?:  boolean;
  createdAt:   string;
  delegatee?:  { id: string; name: string; email?: string } | null;
  delegator?:  { id: string; name: string } | null;
}

export const taskApi = {
  myQueue: (params?: Record<string, any>) =>
    api.get<MyQueueResponse>('/tasks/my-queue', { params }),

  getById: (id: string) =>
    api.get<{ status: string; data: WorkflowTask }>(`/tasks/${id}`),

  start: (id: string) =>
    api.post<{ status: string; data: WorkflowTask }>(`/tasks/${id}/start`),

  action: (id: string, payload: { action: TaskAction; remarks?: string; formData?: any }) =>
    api.post<{ status: string; data: TaskActionResponse }>(`/tasks/${id}/action`, payload),

  delegate: (id: string, payload: { delegateToUserId: string; reason: string; expiresAt?: string }) =>
    api.post<{ status: string; data: WorkflowTask }>(`/tasks/${id}/delegate`, payload),
};

// ── Workflow History API ──────────────────────────────────────

export const workflowHistoryApi = {
  getByApplication: (applicationId: string) =>
    api.get<{ status: string; data: WorkflowHistory }>(`/applications/${applicationId}/workflow-history`),

  startWorkflow: (applicationId: string) =>
    api.post<{ status: string; data: any }>(`/applications/${applicationId}/workflow/start`),
};

// ── Workflow Definition API (Admin) ──────────────────────────

export const workflowDefinitionApi = {
  list: (params?: Record<string, any>) =>
    api.get<{ status: string; data: WorkflowDefinition[] }>('/workflows', { params }),

  getById: (id: string) =>
    api.get<{ status: string; data: WorkflowDefinition }>(`/workflows/${id}`),

  create: (data: any) =>
    api.post<{ status: string; data: WorkflowDefinition }>('/workflows', data),

  update: (id: string, data: any) =>
    api.patch<{ status: string; data: WorkflowDefinition }>(`/workflows/${id}`, data),

  publish: (id: string, data?: { changeNote?: string }) =>
    api.post<{ status: string; data: WorkflowDefinition }>(`/workflows/${id}/publish`, data ?? {}),

  newVersion: (id: string) =>
    api.post<{ status: string; data: WorkflowDefinition }>(`/workflows/${id}/new-version`),

  deprecate: (id: string) =>
    api.delete<{ status: string; data: WorkflowDefinition }>(`/workflows/${id}`),
};

// ── Delegation Rule API ───────────────────────────────────────

export const delegationRuleApi = {
  create: (data: { delegateeId: string; roleIds?: string[]; startAt: string; endAt: string; reason?: string }) =>
    api.post<{ status: string; data: DelegationRule }>('/delegation-rules', data),

  listMy: (showAll = false) =>
    api.get<{ status: string; data: DelegationRule[] }>('/delegation-rules/my', { params: { showAll } }),

  listReceived: () =>
    api.get<{ status: string; data: DelegationRule[] }>('/delegation-rules/received'),

  deactivate: (id: string) =>
    api.delete<{ status: string; data: DelegationRule }>(`/delegation-rules/${id}`),
};
