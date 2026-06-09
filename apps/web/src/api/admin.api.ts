// ============================================================
// admin.api.ts — Module 12: Admin Portal
// Uses apiClient from auth.api (axios with auto-refresh interceptor)
// ============================================================

import { apiClient } from './auth.api';

const API = '/admin';

// ─── Types ────────────────────────────────────────────────────

export interface Permission {
  id: string; tenantId: string; code: string; module: string;
  action: string; description?: string; isSystem: boolean;
}

export interface Role {
  id: string; tenantId: string; code: string; name: string;
  description?: string; level: number; isSystem: boolean; isActive: boolean;
  permissions: string[];
  rolePermissions?: Array<{ permission: Permission }>;
  _count?: { userRoles: number };
  createdAt: string; updatedAt: string;
}

export interface UserRole {
  id: string; userId: string; roleId: string; tenantId: string; orgId?: string;
  assignedBy?: string; grantedAt: string; expiresAt?: string;
  role: Role;
}

export interface AuditLogEntry {
  id: string; tenantId: string; userId?: string; orgId?: string;
  action: string; entityType?: string; entityId?: string;
  oldValues?: Record<string, any>; newValues?: Record<string, any>;
  metadata?: Record<string, any>; ipAddress?: string; userAgent?: string;
  sessionId?: string; createdAt: string;
  user?: { id: string; email: string; firstName?: string; lastName?: string };
}

export interface AuditLogResult {
  items: AuditLogEntry[]; total: number; page: number; limit: number; pages: number;
}

export interface DashboardKpis {
  applicationsToday: number; pendingApprovals: number;
  slaBreaches: number; revenueToday: number;
  memberCount: number; activeOrgs: number;
}

export interface StatusBreakdown { status: string; count: number; }

export interface TaskQueueItem {
  id: string; refNumber: string; status: string;
  createdAt: string; ageHours: number;
  organization?: { id: string; name: string; registrationNumber?: string };
  submittedBy?: { id: string; email: string; firstName?: string; lastName?: string };
}

// ─── Roles API ────────────────────────────────────────────────

export const rolesApi = {
  list: (): Promise<Role[]> =>
    apiClient.get<{ data: Role[] }>(`${API}/roles`).then(r => r.data.data),

  create: (body: { code: string; name: string; level?: number; description?: string; baseRoleId?: string }): Promise<Role> =>
    apiClient.post<{ data: Role }>(`${API}/roles`, body).then(r => r.data.data),

  update: (id: string, body: Partial<Role>): Promise<Role> =>
    apiClient.patch<{ data: Role }>(`${API}/roles/${id}`, body).then(r => r.data.data),

  delete: (id: string): Promise<{ deleted: boolean }> =>
    apiClient.delete<{ data: { deleted: boolean } }>(`${API}/roles/${id}`).then(r => r.data.data),

  setPermissions: (id: string, permissionCodes: string[]): Promise<Role> =>
    apiClient.put<{ data: Role }>(`${API}/roles/${id}/permissions`, { permissionCodes }).then(r => r.data.data),
};

// ─── Permissions API ──────────────────────────────────────────

export const permissionsApi = {
  list: (): Promise<Record<string, Permission[]>> =>
    apiClient.get<{ data: Record<string, Permission[]> }>(`${API}/permissions`).then(r => r.data.data),
};

// ─── User Roles API ───────────────────────────────────────────

export const userRolesApi = {
  listForUser: (userId: string): Promise<UserRole[]> =>
    apiClient.get<{ data: UserRole[] }>(`${API}/users/${userId}/roles`).then(r => r.data.data),

  assign: (userId: string, body: { roleId: string; orgId?: string; expiresAt?: string }): Promise<UserRole> =>
    apiClient.post<{ data: UserRole }>(`${API}/users/${userId}/roles`, body).then(r => r.data.data),

  revoke: (userId: string, roleId: string): Promise<{ revoked: boolean }> =>
    apiClient.delete<{ data: { revoked: boolean } }>(`${API}/users/${userId}/roles/${roleId}`).then(r => r.data.data),

  getPermissions: (userId: string): Promise<string[]> =>
    apiClient.get<{ data: string[] }>(`${API}/users/${userId}/permissions`).then(r => r.data.data),
};

// ─── Audit Log API ────────────────────────────────────────────

export const auditLogApi = {
  list: (params: {
    userId?: string; action?: string; entityType?: string;
    dateFrom?: string; dateTo?: string; page?: number; limit?: number;
  }): Promise<AuditLogResult> => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v !== undefined && q.set(k, String(v)));
    return apiClient.get<{ data: AuditLogResult }>(`${API}/audit-logs?${q}`).then(r => r.data.data);
  },

  getById: (id: string): Promise<AuditLogEntry> =>
    apiClient.get<{ data: AuditLogEntry }>(`${API}/audit-logs/${id}`).then(r => r.data.data),

  exportCsvUrl: (params: Record<string, string>) => {
    const q = new URLSearchParams(params);
    return `/api/v1${API}/audit-logs/export?${q}`;
  },
};

// ─── Dashboard API ────────────────────────────────────────────

export const dashboardApi = {
  kpis: (): Promise<DashboardKpis> =>
    apiClient.get<{ data: DashboardKpis }>(`${API}/dashboard/kpis`).then(r => r.data.data),

  statusBreakdown: (): Promise<StatusBreakdown[]> =>
    apiClient.get<{ data: StatusBreakdown[] }>(`${API}/dashboard/status-breakdown`).then(r => r.data.data),

  activity: (limit = 20): Promise<AuditLogEntry[]> =>
    apiClient.get<{ data: AuditLogEntry[] }>(`${API}/dashboard/activity?limit=${limit}`).then(r => r.data.data),

  taskQueue: (limit = 10): Promise<TaskQueueItem[]> =>
    apiClient.get<{ data: TaskQueueItem[] }>(`${API}/dashboard/task-queue?limit=${limit}`).then(r => r.data.data),
};
