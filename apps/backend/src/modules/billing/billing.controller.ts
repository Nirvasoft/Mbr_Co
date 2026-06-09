import express, { Router, Request, Response } from 'express';
import { jwtAuthGuard, AuthRequest } from '../auth/guards/auth.guard';
import {
  invoiceService,
  paymentService,
  feeScheduleService,
  feeCalculationService,
  creditAccountService,
  markOverdueInvoices,
  scheduleBillingMaintenance,
  InvoiceFilter,
  PaymentFilter,
} from './billing.service';
import { InvoiceStatus, InvoiceType, PaymentMethod, PaymentStatus, CooType } from '@prisma/client';

// Start the daily overdue-invoice sweep when this module is first imported
scheduleBillingMaintenance();

// ============================================================
// Error handler
// ============================================================

function handleError(err: any, res: Response) {
  const status = err.statusCode ?? 500;
  const code = err.code ?? 'INTERNAL_ERROR';
  const message = err.message ?? 'Internal server error';
  if (status >= 500) console.error('[Billing]', err);
  res.status(status).json({ status: 'error', code, message });
}

// ============================================================
// Main billing router  — JWT required
// Mounted at: /api/v1/...
// ============================================================

export const billingRouter = Router();

// ─── Invoice Routes ─────────────────────────────────────────

// GET /invoices
billingRouter.get('/invoices', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const filters: InvoiceFilter = {
      status: req.query.status as InvoiceStatus | undefined,
      type: req.query.type as InvoiceType | undefined,
      orgId: req.query.orgId as string | undefined,
      from: req.query.from as string | undefined,
      to: req.query.to as string | undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    };
    const data = await invoiceService.list(req.user!.tenantId, filters);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /invoices/:id
billingRouter.get('/invoices/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await invoiceService.getById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /invoices/:id/void
billingRouter.post('/invoices/:id/void', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await invoiceService.void(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /invoices/:id/credit-note
billingRouter.post('/invoices/:id/credit-note', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { amount, reason, orgId } = req.body;
    if (!amount || !reason || !orgId) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAMS', message: 'amount, reason and orgId are required' });
      return;
    }
    const data = await invoiceService.issueCreditNote(req.params.id, req.user!.tenantId, orgId, Number(amount), reason);
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── Payment Routes ──────────────────────────────────────────

// POST /payments/initiate
billingRouter.post('/payments/initiate', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { invoiceId, paymentMethod, gateway, returnUrl, cancelUrl, orgId } = req.body;
    // GAP-1 fix: orgId must come from the body — req.user has no orgId field
    if (!invoiceId || !paymentMethod || !gateway || !orgId) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAMS', message: 'invoiceId, paymentMethod, gateway and orgId are required' });
      return;
    }
    const data = await paymentService.initiate(
      invoiceId,
      req.user!.tenantId,
      orgId as string,
      paymentMethod as PaymentMethod,
      gateway,
      returnUrl,
      cancelUrl,
    );
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /payments
billingRouter.get('/payments', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const filters: PaymentFilter = {
      status: req.query.status as PaymentStatus | undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    };
    const data = await paymentService.list(req.user!.tenantId, filters);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// GET /payments/:id
billingRouter.get('/payments/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await paymentService.getById(req.params.id, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /payments/:id/refund
billingRouter.post('/payments/:id/refund', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { amount, reason } = req.body;
    if (!amount || !reason) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAMS', message: 'amount and reason are required' });
      return;
    }
    const data = await paymentService.requestRefund(req.params.id, req.user!.tenantId, Number(amount), reason);
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── Fee Schedule Routes ─────────────────────────────────────

// GET /fee-schedules
billingRouter.get('/fee-schedules', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await feeScheduleService.list(req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /fee-schedules
billingRouter.post('/fee-schedules', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await feeScheduleService.create(req.user!.tenantId, req.body);
    res.status(201).json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// PATCH /fee-schedules/:id
billingRouter.patch('/fee-schedules/:id', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await feeScheduleService.update(req.params.id, req.user!.tenantId, req.body);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /fee-calculator/preview
billingRouter.post('/fee-calculator/preview', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { cooType, orgId, goods } = req.body;
    if (!cooType || !orgId) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAMS', message: 'cooType and orgId are required' });
      return;
    }
    const data = await feeCalculationService.calculateCooFee(cooType as CooType, orgId, req.user!.tenantId, goods ?? []);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── Credit Account Routes ────────────────────────────────────

// GET /credit-accounts/me
// GAP-1 fix: orgId must be supplied as query param — no orgId on req.user
billingRouter.get('/credit-accounts/me', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const orgId = req.query.orgId as string | undefined;
    if (!orgId) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAMS', message: 'orgId query parameter is required' });
      return;
    }
    const data = await creditAccountService.getOrCreate(orgId, req.user!.tenantId);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// POST /credit-accounts/deposit
billingRouter.post('/credit-accounts/deposit', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const { orgId, amount, description, reference } = req.body;
    if (!orgId || !amount || !description) {
      res.status(400).json({ status: 'error', code: 'MISSING_PARAMS', message: 'orgId, amount and description are required' });
      return;
    }
    const data = await creditAccountService.deposit(orgId, req.user!.tenantId, Number(amount), description, reference);
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ─── Maintenance Routes ───────────────────────────────────────

// POST /billing/maintenance/mark-overdue
// GAP-6: Admin endpoint to manually trigger the overdue invoice sweep.
// The same logic runs automatically every 24h via scheduleBillingMaintenance().
billingRouter.post('/billing/maintenance/mark-overdue', jwtAuthGuard, async (req: AuthRequest, res: Response) => {
  try {
    const data = await markOverdueInvoices();
    res.json({ status: 'success', data });
  } catch (err) { handleError(err, res); }
});

// ============================================================
// GAP-2 fix: Webhook registered directly on billingRouter so it resolves
// at POST /api/v1/payments/webhook/:gateway — matching the spec and the
// callback URL sent to Stripe/PayNow during payment initiation.
// express.raw() is scoped to this route only so it doesn't break the
// JSON body parser used by all other billing routes.
// ============================================================

billingRouter.post(
  '/payments/webhook/:gateway',
  express.raw({ type: 'application/json' }), // raw body for Stripe signature validation
  async (req: Request, res: Response) => {
    try {
      const { gateway } = req.params;
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
      // Stripe-Signature header — used for HMAC validation when Stripe SDK is wired in
      // const signature = req.headers['stripe-signature'] as string | undefined;

      let payload: any;
      try { payload = JSON.parse(rawBody); } catch { payload = req.body; }

      const result = await paymentService.handleWebhook(gateway, payload);
      res.json({ status: 'success', paymentId: result.id, newStatus: result.status });
    } catch (err: any) {
      console.error('[Webhook]', err.message);
      // Always respond 200 — returning an error causes gateways to retry indefinitely
      res.status(200).json({ status: 'ignored', message: err.message });
    }
  },
);

// Keep export for backwards compat (app.ts no longer mounts this separately)
export const webhookRouter = billingRouter;
