import { Router, Response } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import {
  notificationService,
  templateService,
  registerNotificationHandlers,
  scheduleExpiryReminders,
  sendExpiryReminders,
  NotifListFilter,
} from './notifications.service';
import { NotifChannel, NotifStatus } from '@prisma/client';

// Register all event bus subscriptions when this module is first imported
registerNotificationHandlers();
// GAP-4: Schedule daily membership expiry-reminder sweep
scheduleExpiryReminders();

// ============================================================
// Error handler
// ============================================================

function handleError(err: any, res: Response) {
  const status = err.statusCode ?? 500;
  const code = err.code ?? 'INTERNAL_ERROR';
  const message = err.message ?? 'Internal server error';
  if (status >= 500) console.error('[Notifications]', err);
  res.status(status).json({ status: 'error', code, message });
}

// ============================================================
// Router
// Mounted at: /api/v1/notifications
// ============================================================

export const notificationsRouter = Router();

// ─── User Inbox ───────────────────────────────────────────────

// GET /notifications
notificationsRouter.get('/', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const filter: NotifListFilter = {
      userId: req.user!.id,
      channel: req.query.channel as NotifChannel | undefined,
      status: req.query.status as NotifStatus | undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    };
    const data = await notificationService.list(filter);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /notifications/unread-count
notificationsRouter.get('/unread-count', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const count = await notificationService.getUnreadCount(req.user!.id, req.user!.tenantId);
    res.json({ status: 'success', data: { count } });
  } catch (err) { handleError(err, res); }
});

// POST /notifications/read-all
notificationsRouter.post('/read-all', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const result = await notificationService.markAllRead(req.user!.id, req.user!.tenantId);
    res.json({ status: 'success', data: { updated: result.count } });
  } catch (err) { handleError(err, res); }
});

// POST /notifications/:id/read
notificationsRouter.post('/:id/read', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await notificationService.markRead(req.params.id, req.user!.id);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── Admin: Template Management ──────────────────────────────

// GET /notifications/templates
notificationsRouter.get('/templates', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await templateService.list(req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /notifications/templates
notificationsRouter.post('/templates', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await templateService.create(req.user!.tenantId, req.body);
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// PATCH /notifications/templates/:id
notificationsRouter.patch('/templates/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await templateService.update(req.params.id, req.user!.tenantId, req.body);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── Maintenance ──────────────────────────────────────────────

// POST /notifications/maintenance/send-reminders
// GAP-4: Admin endpoint to manually trigger the expiry-reminder sweep.
notificationsRouter.post('/maintenance/send-reminders', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await sendExpiryReminders();
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});
