import { prisma } from '../../common/prisma/prisma.service';
import { logger } from '../../common/utils/logger';

// ============================================================
// Module 12 — Admin Service
// RBAC: Roles · Permissions · UserRoles
// Audit Log · Dashboard KPIs
// ============================================================

// ─── System Role Definitions ─────────────────────────────────

export const SYSTEM_ROLES = [
  { code: 'SUPER_ADMIN',       name: 'Super Admin',        level: 100, description: 'Full system access' },
  { code: 'TENANT_ADMIN',      name: 'Tenant Admin',       level: 90,  description: 'Full tenant access' },
  { code: 'CCB_OFFICER',       name: 'CCB Officer',        level: 70,  description: 'COO approval authority' },
  { code: 'DOCUMENT_OFFICER',  name: 'Document Officer',   level: 60,  description: 'Document verification' },
  { code: 'APPROVER',          name: 'Approver',           level: 60,  description: 'Approve workflows' },
  { code: 'EXPORTER',          name: 'Exporter',           level: 30,  description: 'Submit applications' },
  { code: 'SIGNATORY',         name: 'Signatory',          level: 40,  description: 'Sign declarations' },
  { code: 'VIEWER',            name: 'Viewer',             level: 10,  description: 'Read-only access' },
  { code: 'API_USER',          name: 'API User',           level: 20,  description: 'API integration access' },
] as const;

// System permissions grouped by module
const SYSTEM_PERMISSIONS = [
  // Applications
  { code: 'applications.read',    module: 'APPLICATIONS', action: 'READ',    description: 'View applications' },
  { code: 'applications.create',  module: 'APPLICATIONS', action: 'CREATE',  description: 'Submit applications' },
  { code: 'applications.update',  module: 'APPLICATIONS', action: 'UPDATE',  description: 'Edit applications' },
  { code: 'applications.approve', module: 'APPLICATIONS', action: 'APPROVE', description: 'Approve applications' },
  { code: 'applications.reject',  module: 'APPLICATIONS', action: 'REJECT',  description: 'Reject applications' },
  // Certificates
  { code: 'certs.read',    module: 'CERTIFICATES', action: 'READ',   description: 'View certificates' },
  { code: 'certs.issue',   module: 'CERTIFICATES', action: 'ISSUE',  description: 'Issue certificates' },
  { code: 'certs.revoke',  module: 'CERTIFICATES', action: 'REVOKE', description: 'Revoke certificates' },
  // Members
  { code: 'members.read',    module: 'MEMBERS', action: 'READ',    description: 'View members' },
  { code: 'members.create',  module: 'MEMBERS', action: 'CREATE',  description: 'Register members' },
  { code: 'members.approve', module: 'MEMBERS', action: 'APPROVE', description: 'Approve memberships' },
  // Billing
  { code: 'billing.read',    module: 'BILLING', action: 'READ',   description: 'View invoices & payments' },
  { code: 'billing.manage',  module: 'BILLING', action: 'UPDATE', description: 'Manage fee schedules' },
  // Users
  { code: 'users.read',    module: 'USERS', action: 'READ',   description: 'View users' },
  { code: 'users.invite',  module: 'USERS', action: 'CREATE', description: 'Invite users' },
  { code: 'users.manage',  module: 'USERS', action: 'UPDATE', description: 'Manage users & roles' },
  // Audit
  { code: 'audit.read',    module: 'AUDIT', action: 'READ',   description: 'View audit logs' },
  { code: 'audit.export',  module: 'AUDIT', action: 'EXPORT', description: 'Export audit logs' },
  // Admin
  { code: 'admin.roles',      module: 'ADMIN', action: 'MANAGE', description: 'Manage roles & permissions' },
  { code: 'admin.tenants',    module: 'ADMIN', action: 'MANAGE', description: 'Manage tenants' },
  { code: 'admin.dashboard',  module: 'ADMIN', action: 'READ',   description: 'View admin dashboard' },
  // KYC
  { code: 'kyc.read',     module: 'KYC', action: 'READ',    description: 'View KYC records' },
  { code: 'kyc.approve',  module: 'KYC', action: 'APPROVE', description: 'Approve KYC' },
  { code: 'kyc.reject',   module: 'KYC', action: 'REJECT',  description: 'Reject KYC' },
  // Documents
  { code: 'documents.read',    module: 'DOCUMENTS', action: 'READ',   description: 'View documents' },
  { code: 'documents.verify',  module: 'DOCUMENTS', action: 'VERIFY', description: 'Verify documents' },
  // Workflow
  { code: 'workflow.read',    module: 'WORKFLOW', action: 'READ',   description: 'View workflows' },
  { code: 'workflow.manage',  module: 'WORKFLOW', action: 'MANAGE', description: 'Configure workflows' },
];

// Permissions granted to each system role
const ROLE_PERMISSION_MAP: Record<string, string[]> = {
  SUPER_ADMIN:      SYSTEM_PERMISSIONS.map(p => p.code),
  TENANT_ADMIN:     SYSTEM_PERMISSIONS.map(p => p.code).filter(c => !c.startsWith('admin.tenants')),
  CCB_OFFICER:      ['applications.read','applications.approve','applications.reject','certs.read','certs.issue','documents.read','documents.verify','workflow.read','audit.read'],
  DOCUMENT_OFFICER: ['applications.read','documents.read','documents.verify','kyc.read','kyc.approve','kyc.reject'],
  APPROVER:         ['applications.read','applications.approve','applications.reject','members.read','members.approve','audit.read','workflow.read'],
  EXPORTER:         ['applications.read','applications.create','applications.update','certs.read','members.read','billing.read','documents.read'],
  SIGNATORY:        ['applications.read','certs.read','documents.read'],
  VIEWER:           ['applications.read','certs.read','members.read','billing.read','kyc.read','audit.read'],
  API_USER:         ['applications.read','applications.create','certs.read','members.read'],
};

/** Idempotent seed: creates system roles + permissions for a tenant if not present. */
export async function seedSystemRoles(tenantId: string): Promise<void> {
  try {
    // Upsert permissions
    for (const p of SYSTEM_PERMISSIONS) {
      await prisma.permission.upsert({
        where: { tenantId_code: { tenantId, code: p.code } },
        update: {},
        create: { tenantId, ...p },
      });
    }

    // Upsert roles + wire permissions
    for (const r of SYSTEM_ROLES) {
      const role = await prisma.role.upsert({
        where: { tenantId_code: { tenantId, code: r.code } },
        update: { name: r.name, level: r.level, description: r.description, isSystem: true },
        create: {
          tenantId, code: r.code, name: r.name, level: r.level,
          description: r.description, isSystem: true, isActive: true,
          permissions: ROLE_PERMISSION_MAP[r.code] ?? [],
        },
      });

      const permCodes = ROLE_PERMISSION_MAP[r.code] ?? [];
      const perms = await prisma.permission.findMany({ where: { tenantId, code: { in: permCodes } } });
      for (const perm of perms) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
          update: {},
          create: { roleId: role.id, permissionId: perm.id },
        });
      }
    }
    logger.info(`[Admin] System roles seeded for tenant ${tenantId}`);
  } catch (err: any) {
    logger.error('[Admin] seedSystemRoles failed', { err: err.message });
  }
}

// ─── Role Service ─────────────────────────────────────────────

export const roleService = {
  async list(tenantId: string) {
    return prisma.role.findMany({
      where: { tenantId },
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { userRoles: true } },
      },
      orderBy: [{ isSystem: 'desc' }, { level: 'desc' }],
    });
  },

  async getById(id: string, tenantId: string) {
    const role = await prisma.role.findFirst({
      where: { id, tenantId },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!role) throw Object.assign(new Error('Role not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return role;
  },

  async create(tenantId: string, data: { code: string; name: string; level?: number; description?: string; baseRoleId?: string }) {
    const existing = await prisma.role.findFirst({ where: { tenantId, code: data.code } });
    if (existing) throw Object.assign(new Error('Role code already exists'), { statusCode: 409, code: 'DUPLICATE_CODE' });

    const role = await prisma.role.create({
      data: { tenantId, code: data.code, name: data.name, level: data.level ?? 0, description: data.description, isSystem: false, permissions: [] },
    });

    // Clone permissions from base role if provided
    if (data.baseRoleId) {
      const basePerms = await prisma.rolePermission.findMany({ where: { roleId: data.baseRoleId } });
      if (basePerms.length > 0) {
        await prisma.rolePermission.createMany({
          data: basePerms.map(bp => ({ roleId: role.id, permissionId: bp.permissionId })),
          skipDuplicates: true,
        });
      }
    }
    return role;
  },

  async update(id: string, tenantId: string, data: { name?: string; level?: number; description?: string; isActive?: boolean }) {
    const role = await prisma.role.findFirst({ where: { id, tenantId } });
    if (!role) throw Object.assign(new Error('Role not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (role.isSystem && (data.level !== undefined || data.name)) {
      throw Object.assign(new Error('System roles name/level are immutable'), { statusCode: 403, code: 'SYSTEM_ROLE_IMMUTABLE' });
    }
    return prisma.role.update({ where: { id }, data });
  },

  async delete(id: string, tenantId: string) {
    const role = await prisma.role.findFirst({ where: { id, tenantId } });
    if (!role) throw Object.assign(new Error('Role not found'), { statusCode: 404, code: 'NOT_FOUND' });
    if (role.isSystem) throw Object.assign(new Error('System roles cannot be deleted'), { statusCode: 403, code: 'SYSTEM_ROLE_IMMUTABLE' });
    await prisma.rolePermission.deleteMany({ where: { roleId: id } });
    await prisma.role.delete({ where: { id } });
    return { deleted: true };
  },

  async setPermissions(roleId: string, tenantId: string, permissionCodes: string[]) {
    const role = await prisma.role.findFirst({ where: { id: roleId, tenantId } });
    if (!role) throw Object.assign(new Error('Role not found'), { statusCode: 404, code: 'NOT_FOUND' });

    const perms = await prisma.permission.findMany({ where: { tenantId, code: { in: permissionCodes } } });

    // Replace entire permission set
    await prisma.rolePermission.deleteMany({ where: { roleId } });
    if (perms.length > 0) {
      await prisma.rolePermission.createMany({
        data: perms.map(p => ({ roleId, permissionId: p.id })),
        skipDuplicates: true,
      });
    }
    // Also sync legacy string[] column
    await prisma.role.update({ where: { id: roleId }, data: { permissions: permissionCodes } });
    return prisma.role.findUnique({ where: { id: roleId }, include: { rolePermissions: { include: { permission: true } } } });
  },
};

// ─── Permission Service ───────────────────────────────────────

export const permissionService = {
  async list(tenantId: string) {
    const perms = await prisma.permission.findMany({
      where: { tenantId },
      orderBy: [{ module: 'asc' }, { action: 'asc' }],
    });
    // Group by module
    const grouped: Record<string, typeof perms> = {};
    for (const p of perms) {
      if (!grouped[p.module]) grouped[p.module] = [];
      grouped[p.module].push(p);
    }
    return grouped;
  },
};

// ─── UserRole Service ─────────────────────────────────────────

export const userRoleService = {
  async listForUser(userId: string, tenantId: string) {
    return prisma.userRole.findMany({
      where: { userId, tenantId },
      include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
    });
  },

  async assign(tenantId: string, userId: string, roleId: string, assignedBy: string, opts?: { orgId?: string; expiresAt?: string }) {
    const role = await prisma.role.findFirst({ where: { id: roleId, tenantId } });
    if (!role) throw Object.assign(new Error('Role not found'), { statusCode: 404, code: 'NOT_FOUND' });

    return prisma.userRole.upsert({
      where: { userId_roleId_tenantId: { userId, roleId, tenantId } },
      update: { assignedBy, expiresAt: opts?.expiresAt ? new Date(opts.expiresAt) : null },
      create: {
        userId, roleId, tenantId,
        orgId: opts?.orgId,
        assignedBy, grantedBy: assignedBy,
        expiresAt: opts?.expiresAt ? new Date(opts.expiresAt) : null,
      },
    });
  },

  async revoke(tenantId: string, userId: string, roleId: string) {
    const existing = await prisma.userRole.findFirst({ where: { userId, roleId, tenantId } });
    if (!existing) throw Object.assign(new Error('User role not found'), { statusCode: 404, code: 'NOT_FOUND' });
    await prisma.userRole.delete({ where: { userId_roleId_tenantId: { userId, roleId, tenantId } } });
    return { revoked: true };
  },

  /** Get the flat set of permission codes for a user across all their roles. */
  async getPermissions(userId: string, tenantId: string): Promise<string[]> {
    // Fast-path: check if any of the user's roles in DB is SUPER_ADMIN or TENANT_ADMIN
    const userRoles = await prisma.userRole.findMany({
      where: {
        userId, tenantId,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
    });

    const codes = new Set<string>();
    for (const ur of userRoles) {
      // SUPER_ADMIN / TENANT_ADMIN bypass — grant all system permissions without DB join
      if (ur.role.code === 'SUPER_ADMIN' || ur.role.code === 'TENANT_ADMIN') {
        return SYSTEM_PERMISSIONS.map(p => p.code);
      }
      for (const rp of ur.role.rolePermissions) {
        codes.add(rp.permission.code);
      }
    }
    return Array.from(codes);
  },

};

// ─── Audit Log Service ────────────────────────────────────────

export interface AuditLogFilter {
  tenantId: string;
  userId?: string;
  action?: string;
  entityType?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export const auditLogService = {
  async list(filter: AuditLogFilter) {
    const { tenantId, userId, action, entityType, dateFrom, dateTo, page = 1, limit = 50 } = filter;
    const where: any = { tenantId };
    if (userId) where.userId = userId;
    if (action) where.action = { contains: action, mode: 'insensitive' };
    if (entityType) where.entityType = entityType;
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
        orderBy: { createdAt: 'desc' },
        skip, take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  },

  async getById(id: string, tenantId: string) {
    const log = await prisma.auditLog.findFirst({
      where: { id, tenantId },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
    });
    if (!log) throw Object.assign(new Error('Audit log not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return log;
  },

  async exportCsv(filter: AuditLogFilter): Promise<string> {
    const { items } = await auditLogService.list({ ...filter, limit: 5000, page: 1 });
    const header = 'id,timestamp,userId,userEmail,action,entityType,entityId,ipAddress';
    const rows = items.map(l =>
      [l.id, l.createdAt.toISOString(), l.userId ?? '', (l.user as any)?.email ?? '', l.action, l.entityType ?? '', l.entityId ?? '', l.ipAddress ?? '']
        .map(v => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    return [header, ...rows].join('\n');
  },
};

// ─── Dashboard Service ────────────────────────────────────────

export const dashboardService = {
  async kpis(tenantId: string) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [applicationsToday, pendingApprovals, slaBreaches, revenueToday, memberCount, activeOrgs] = await Promise.all([
      // Applications submitted today
      prisma.cooApplication.count({ where: { tenantId, createdAt: { gte: startOfDay } } }),
      // Applications pending review
      prisma.cooApplication.count({ where: { tenantId, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'PENDING_DOCS'] as any } } }),
      // SLA breaches: applications older than their SLA window still in pending state
      prisma.cooApplication.count({ where: { tenantId, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] as any }, createdAt: { lte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) } } }),
      // Revenue today (sum of paid invoices)
      prisma.invoice.aggregate({
        where: { tenantId, status: 'PAID', updatedAt: { gte: startOfDay } },
        _sum: { totalAmount: true },
      }),
      // Total active members
      prisma.membership.count({ where: { tenantId, status: 'ACTIVE' } }),
      // Active orgs
      prisma.organization.count({ where: { tenantId, status: 'ACTIVE' } }),
    ]);

    return {
      applicationsToday,
      pendingApprovals,
      slaBreaches,
      revenueToday: Number(revenueToday._sum?.totalAmount ?? 0),
      memberCount,
      activeOrgs,
    };
  },

  async applicationStatusBreakdown(tenantId: string) {
    const groups = await prisma.cooApplication.groupBy({
      by: ['status'],
      where: { tenantId },
      _count: true,
    });
    return groups.map(g => ({ status: g.status, count: g._count }));
  },

  async recentActivity(tenantId: string, limit = 20) {
    return prisma.auditLog.findMany({
      where: { tenantId },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  },

  /** GAP-4 fix: Priority task queue — oldest pending applications for CCB officer queue. */
  async taskQueue(tenantId: string, limit = 10) {
    const items = await prisma.cooApplication.findMany({
      where: {
        tenantId,
        status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'PENDING_DOCS'] as any },
      },
      include: {
        organization: { select: { id: true, legalName: true } },
      },
      orderBy: { createdAt: 'asc' },  // oldest first = highest priority
      take: limit,
    });

    return items.map(app => ({
      id: app.id,
      refNumber: app.applicationNo,
      status: app.status,
      priority: app.priority,
      cooType: app.cooType,
      createdAt: app.createdAt,
      submittedAt: app.submittedAt,
      submittedBy: app.submittedBy,   // userId string — no relation on this model
      // Age in hours for SLA calculation
      ageHours: Math.round((Date.now() - new Date(app.createdAt).getTime()) / 3_600_000),
      organization: app.organization,
    }));
  },
};
