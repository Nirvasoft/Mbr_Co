import { Router, Response } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import { requirePermission } from './admin.guard';   // GAP-3 fix
import {
  roleService, permissionService, userRoleService,
  auditLogService, dashboardService, seedSystemRoles,
  AuditLogFilter,
} from './admin.service';
import { auditLog } from '../../common/audit/audit.logger'; // §17.1
import { prisma } from '../../common/prisma/prisma.service';
import { logger } from '../../common/utils/logger';
import { passwordService } from '../auth/services/password.service'; // G5: user create

async function bootstrapAdminRoles() {
  try {
    const tenants = await prisma.tenant.findMany({ select: { id: true } });
    for (const t of tenants) {
      await seedSystemRoles(t.id);
    }
  } catch (err: any) {
    logger.error('[Admin] Bootstrap seed failed', { err: err.message });
  }
}
bootstrapAdminRoles();

// ============================================================
// Error handler
// ============================================================

function handleError(err: any, res: Response) {
  const status = err.statusCode ?? 500;
  const code = err.code ?? 'INTERNAL_ERROR';
  const message = err.message ?? 'Internal server error';
  if (status >= 500) console.error('[Admin]', err);
  res.status(status).json({ status: 'error', code, message });
}

// ============================================================
// Router — mounted at /api/v1/admin
// ============================================================

export const adminRouter = Router();

// ─── Roles ────────────────────────────────────────────────────

// GET /admin/roles — read-only: any user with admin.roles OR audit.read may view
adminRouter.get('/roles', jwtAuthGuard, requirePermission('admin.roles'), async (req: AuthRequest, res: Response) => {
  try {
    const data = await roleService.list(req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /admin/roles
adminRouter.post('/roles', jwtAuthGuard, requirePermission('admin.roles'), async (req: AuthRequest, res: Response) => {
  try {
    const { code, name, level, description, baseRoleId } = req.body;
    if (!code || !name) return res.status(400).json({ status: 'error', code: 'VALIDATION', message: 'code and name are required' });
    const data = await roleService.create(req.user!.tenantId, { code, name, level, description, baseRoleId });
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// PATCH /admin/roles/:id
adminRouter.patch('/roles/:id', jwtAuthGuard, requirePermission('admin.roles'), async (req: AuthRequest, res: Response) => {
  try {
    const data = await roleService.update(req.params.id, req.user!.tenantId, req.body);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// DELETE /admin/roles/:id
adminRouter.delete('/roles/:id', jwtAuthGuard, requirePermission('admin.roles'), async (req: AuthRequest, res: Response) => {
  try {
    const data = await roleService.delete(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// PUT /admin/roles/:id/permissions
adminRouter.put('/roles/:id/permissions', jwtAuthGuard, requirePermission('admin.roles'), async (req: AuthRequest, res: Response) => {
  try {
    const { permissionCodes } = req.body;
    if (!Array.isArray(permissionCodes)) return res.status(400).json({ status: 'error', code: 'VALIDATION', message: 'permissionCodes must be an array' });
    const data = await roleService.setPermissions(req.params.id, req.user!.tenantId, permissionCodes);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── Permissions ──────────────────────────────────────────────

// GET /admin/permissions — any role manager or viewer may list
adminRouter.get('/permissions', jwtAuthGuard, requirePermission('admin.roles'), async (req: AuthRequest, res: Response) => {
  try {
    const data = await permissionService.list(req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── User Roles ───────────────────────────────────────────────

// ─── User Management (§17.1 G5) ──────────────────────────────

// GET /admin/users — list all users in tenant
adminRouter.get('/users', jwtAuthGuard, requirePermission('users.manage'), async (req: AuthRequest, res: Response) => {
  try {
    const page   = req.query.page  ? Number(req.query.page)  : 1;
    const limit  = req.query.limit ? Number(req.query.limit) : 20;
    const skip   = (page - 1) * limit;
    const search = req.query.search as string | undefined;
    const where: any = { tenantId: req.user!.tenantId };
    if (search) where.OR = [
      { email:     { contains: search, mode: 'insensitive' } },
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName:  { contains: search, mode: 'insensitive' } },
    ];
    const [items, total] = await Promise.all([
      prisma.user.findMany({ where, select: { id: true, email: true, firstName: true, lastName: true,
        displayName: true, isActive: true, mfaEnabled: true, lastLoginAt: true, createdAt: true }, skip, take: limit }),
      prisma.user.count({ where }),
    ]);
    res.json({ status: 'success', data: { items, total, page, limit, pages: Math.ceil(total / limit) } });
  } catch (err) { handleError(err, res); }
});

// POST /admin/users — create a new user (§17.1 G5: USER_CREATED audit)
adminRouter.post('/users', jwtAuthGuard, requirePermission('users.manage'), async (req: AuthRequest, res: Response) => {
  try {
    const { email, firstName, lastName, displayName, phone, password, mustChangePassword = true } = req.body;
    if (!email || !firstName || !lastName) {
      return res.status(400).json({ status: 'error', code: 'VALIDATION', message: 'email, firstName, and lastName are required' });
    }
    const tenantId = req.user!.tenantId;
    const existing = await prisma.user.findUnique({ where: { tenantId_email: { tenantId, email: email.toLowerCase() } } });
    if (existing) return res.status(409).json({ status: 'error', code: 'EMAIL_TAKEN', message: 'A user with this email already exists' });

    const passwordHash = password ? await passwordService.hash(password) : null;
    const user = await prisma.user.create({
      data: {
        tenantId,
        email:              email.toLowerCase(),
        firstName,
        lastName,
        displayName:        displayName ?? `${firstName} ${lastName}`,
        phone:              phone ?? null,
        ...(passwordHash && { passwordHash }),
        mustChangePassword: mustChangePassword ?? true,
        isActive:           true,
        isEmailVerified:    false,
      },
      select: { id: true, email: true, firstName: true, lastName: true, displayName: true, createdAt: true },
    });

    // §17.1 G5 — USER_CREATED audit
    auditLog({ tenantId, userId: req.user!.id, action: 'USER_CREATED',
      entityType: 'User', entityId: user.id, metadata: { email: user.email, by: req.user!.id } });
    logger.info('[Admin] User created', { userId: user.id, email: user.email, by: req.user!.id });
    res.status(201).json({ status: 'success', data: user });
  } catch (err) { handleError(err, res); }
});

// PATCH /admin/users/:userId — update user (§17.1 G5: USER_UPDATED audit)
adminRouter.patch('/users/:userId', jwtAuthGuard, requirePermission('users.manage'), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    const existing = await prisma.user.findFirst({ where: { id: req.params.userId, tenantId } });
    if (!existing) return res.status(404).json({ status: 'error', code: 'NOT_FOUND', message: 'User not found' });

    const { firstName, lastName, displayName, phone, isActive, mustChangePassword } = req.body;
    const updated = await prisma.user.update({
      where: { id: req.params.userId },
      data: {
        ...(firstName          !== undefined && { firstName }),
        ...(lastName           !== undefined && { lastName }),
        ...(displayName        !== undefined && { displayName }),
        ...(phone              !== undefined && { phone }),
        ...(isActive           !== undefined && { isActive }),
        ...(mustChangePassword !== undefined && { mustChangePassword }),
      },
      select: { id: true, email: true, firstName: true, lastName: true, isActive: true, updatedAt: true },
    });

    // §17.1 G5 — USER_UPDATED audit
    auditLog({ tenantId, userId: req.user!.id, action: 'USER_UPDATED',
      entityType: 'User', entityId: req.params.userId,
      metadata: { updatedFields: Object.keys(req.body), by: req.user!.id } });
    res.json({ status: 'success', data: updated });
  } catch (err) { handleError(err, res); }
});

// GET /admin/users/:userId/roles
adminRouter.get('/users/:userId/roles', jwtAuthGuard, requirePermission('users.manage'), async (req: AuthRequest, res: Response) => {
  try {
    const data = await userRoleService.listForUser(req.params.userId, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /admin/users/:userId/roles
adminRouter.post('/users/:userId/roles', jwtAuthGuard, requirePermission('users.manage'), async (req: AuthRequest, res: Response) => {
  try {
    const { roleId, orgId, expiresAt } = req.body;
    if (!roleId) return res.status(400).json({ status: 'error', code: 'VALIDATION', message: 'roleId is required' });
    const data = await userRoleService.assign(
      req.user!.tenantId, req.params.userId, roleId, req.user!.id, { orgId, expiresAt },
    );
    // §17.1 — audit role assignment
    auditLog({ tenantId: req.user!.tenantId, userId: req.user!.id, action: 'ROLE_ASSIGNED',
      entityType: 'User', entityId: req.params.userId, metadata: { roleId, orgId } });
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// DELETE /admin/users/:userId/roles/:roleId
adminRouter.delete('/users/:userId/roles/:roleId', jwtAuthGuard, requirePermission('users.manage'), async (req: AuthRequest, res: Response) => {
  try {
    const data = await userRoleService.revoke(req.user!.tenantId, req.params.userId, req.params.roleId);
    // §17.1 — audit role revocation
    auditLog({ tenantId: req.user!.tenantId, userId: req.user!.id, action: 'ROLE_REVOKED',
      entityType: 'User', entityId: req.params.userId, metadata: { roleId: req.params.roleId } });
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /admin/users/:userId/permissions — self or admin
adminRouter.get('/users/:userId/permissions', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    // Allow users to query their own permissions; require users.manage for others
    if (req.params.userId !== req.user!.id) {
      const perms = await userRoleService.getPermissions(req.user!.id, req.user!.tenantId);
      if (!perms.includes('users.manage')) {
        return res.status(403).json({ status: 'error', code: 'FORBIDDEN', message: "Need 'users.manage' to view other users' permissions" });
      }
    }
    const data = await userRoleService.getPermissions(req.params.userId, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── Audit Logs ───────────────────────────────────────────────

// GET /admin/audit-logs
adminRouter.get('/audit-logs', jwtAuthGuard, requirePermission('audit.read'), async (req: AuthRequest, res: Response) => {
  try {
    const filter: AuditLogFilter = {
      tenantId: req.user!.tenantId,
      userId:     req.query.userId     as string | undefined,
      action:     req.query.action     as string | undefined,
      entityType: req.query.entityType as string | undefined,
      dateFrom:   req.query.dateFrom   as string | undefined,
      dateTo:     req.query.dateTo     as string | undefined,
      page:       req.query.page  ? Number(req.query.page)  : 1,
      limit:      req.query.limit ? Number(req.query.limit) : 50,
    };
    const data = await auditLogService.list(filter);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /admin/audit-logs/export — CSV download (must come before /:id)
adminRouter.get('/audit-logs/export', jwtAuthGuard, requirePermission('audit.export'), async (req: AuthRequest, res: Response) => {
  try {
    const filter: AuditLogFilter = {
      tenantId:   req.user!.tenantId,
      userId:     req.query.userId     as string | undefined,
      action:     req.query.action     as string | undefined,
      entityType: req.query.entityType as string | undefined,
      dateFrom:   req.query.dateFrom   as string | undefined,
      dateTo:     req.query.dateTo     as string | undefined,
    };
    const csv = await auditLogService.exportCsv(filter);

    // §17.1 G9 — self-log the export action so data exports are tracked
    auditLog({ tenantId: req.user!.tenantId, userId: req.user!.id, action: 'AUDIT_LOG_EXPORT',
      entityType: 'AuditLog', metadata: { filter } });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="audit-log-${Date.now()}.csv"`);
    res.send(csv);
  } catch (err) { handleError(err, res); }
});

// GET /admin/audit-logs/:id
adminRouter.get('/audit-logs/:id', jwtAuthGuard, requirePermission('audit.read'), async (req: AuthRequest, res: Response) => {
  try {
    const data = await auditLogService.getById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── Dashboard ────────────────────────────────────────────────

// GET /admin/dashboard/kpis
adminRouter.get('/dashboard/kpis', jwtAuthGuard, requirePermission('admin.dashboard'), async (req: AuthRequest, res: Response) => {
  try {
    const data = await dashboardService.kpis(req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /admin/dashboard/status-breakdown
adminRouter.get('/dashboard/status-breakdown', jwtAuthGuard, requirePermission('admin.dashboard'), async (req: AuthRequest, res: Response) => {
  try {
    const data = await dashboardService.applicationStatusBreakdown(req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /admin/dashboard/activity
adminRouter.get('/dashboard/activity', jwtAuthGuard, requirePermission('admin.dashboard'), async (req: AuthRequest, res: Response) => {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 20;
    const data = await dashboardService.recentActivity(req.user!.tenantId, limit);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /admin/dashboard/task-queue — GAP-4 fix: priority task queue for CCB officers
adminRouter.get('/dashboard/task-queue', jwtAuthGuard, requirePermission('admin.dashboard'), async (req: AuthRequest, res: Response) => {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const data = await dashboardService.taskQueue(req.user!.tenantId, limit);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});
