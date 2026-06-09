import { prisma } from '../../common/prisma/prisma.service';
import { logger } from '../../common/utils/logger';
import { auditLog } from '../../common/audit/audit.logger'; // §17.1
import {
  InvoiceType,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  RefundStatus,
  CreditTxType,
  MemberStatus,
  CooStatus,
  CooType,
  Decimal,
} from '@prisma/client';

// ============================================================
// Types
// ============================================================

export interface LineItem {
  description: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface FeeCalculation {
  baseAmount: number;
  discountAmount: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  currency: string;
  lineItems: LineItem[];
}

export interface GoodsItem {
  invoice_value?: number;
  [key: string]: any;
}

export interface InvoiceFilter {
  status?: InvoiceStatus;
  type?: InvoiceType;
  orgId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface PaymentFilter {
  status?: PaymentStatus;
  page?: number;
  limit?: number;
}

// ============================================================
// Helpers — sequential number generation
// ============================================================

async function nextInvoiceNo(tenantId: string): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.invoice.count({
    where: { tenantId, createdAt: { gte: new Date(`${year}-01-01`) } },
  });
  const seq = String(count + 1).padStart(6, '0');
  return `INV-${year}-${seq}`;
}

async function nextPaymentNo(tenantId: string): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.payment.count({
    where: { tenantId, createdAt: { gte: new Date(`${year}-01-01`) } },
  });
  const seq = String(count + 1).padStart(6, '0');
  return `PAY-${year}-${seq}`;
}

async function nextRefundNo(): Promise<string> {
  const count = await prisma.refund.count();
  return `REF-${String(count + 1).padStart(6, '0')}`;
}

async function nextCreditNoteNo(): Promise<string> {
  const count = await prisma.creditNote.count();
  return `CN-${String(count + 1).padStart(6, '0')}`;
}

// ============================================================
// Fee Calculation Service
// ============================================================

export const feeCalculationService = {
  /**
   * Calculate the fee for a COO application.
   * Reads FeeSchedule, applies tiered rules from schedule.rules, applies
   * membership tier discount.
   */
  async calculateCooFee(
    cooType: CooType,
    orgId: string,
    tenantId: string,
    goods: GoodsItem[] = [],
  ): Promise<FeeCalculation> {
    // Get org's active membership to find tier level
    const membership = await (prisma as any).membership.findFirst({
      where: { orgId, status: 'ACTIVE' },
      include: { tier: true },
      orderBy: { createdAt: 'desc' },
    });

    const tierLevel = membership?.tier?.level ?? 0;

    // Find the best matching fee schedule: exact cooType+tier first, then cooType only, then wildcard
    // GAP-7 fix: use AND to combine two OR conditions — duplicate OR keys in a JS object literal
    // cause the second to silently overwrite the first, dropping the cooType/tierLevel filter.
    const schedule = await prisma.feeSchedule.findFirst({
      where: {
        tenantId,
        isActive: true,
        effectiveFrom: { lte: new Date() },
        AND: [
          {
            OR: [
              { cooType, tierLevel },
              { cooType, tierLevel: null },
              { cooType: null, tierLevel },
              { cooType: null, tierLevel: null },
            ],
          },
          {
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gte: new Date() } },
            ],
          },
        ],
      } as any,
      orderBy: [{ tierLevel: 'desc' }, { createdAt: 'desc' }],
    });

    if (!schedule) {
      throw Object.assign(new Error(`No active fee schedule found for ${cooType}`), { statusCode: 404, code: 'NO_FEE_SCHEDULE' });
    }

    let baseAmount = Number(schedule.baseAmount);

    // Apply tiered pricing rules from schedule.rules.tiered
    const goodsValue = goods.reduce((sum, g) => sum + (g.invoice_value ?? 0), 0);
    const rules = schedule.rules as any;
    if (rules?.tiered && Array.isArray(rules.tiered)) {
      const matchedTier = rules.tiered
        .filter((t: any) => goodsValue >= (t.minValue ?? 0))
        .sort((a: any, b: any) => b.minValue - a.minValue)[0];
      if (matchedTier?.amount) baseAmount = Number(matchedTier.amount);
    }

    // Apply membership discount (e.g. 0.1 = 10%)
    const discountRate = (membership?.tier?.features as any)?.cooDiscount ?? 0;
    const discountAmount = baseAmount * discountRate;
    const subtotal = baseAmount - discountAmount;
    const taxAmount = subtotal * Number(schedule.taxRate);
    const total = subtotal + taxAmount;
    const currency = schedule.currency;

    const lineItems: LineItem[] = [
      { description: `${schedule.name} — ${cooType}`, qty: 1, unitPrice: baseAmount, amount: baseAmount },
    ];
    if (discountAmount > 0) {
      lineItems.push({ description: 'Membership discount', qty: 1, unitPrice: -discountAmount, amount: -discountAmount });
    }
    if (taxAmount > 0) {
      lineItems.push({ description: `GST (${(Number(schedule.taxRate) * 100).toFixed(0)}%)`, qty: 1, unitPrice: taxAmount, amount: taxAmount });
    }

    return { baseAmount, discountAmount, subtotal, taxAmount, total, currency, lineItems };
  },

  /**
   * Calculate membership fee (flat fee from FeeSchedule with code = "MEMBERSHIP_<tierCode>")
   */
  async calculateMembershipFee(
    tenantId: string,
    tierCode: string,
  ): Promise<FeeCalculation> {
    const schedule = await prisma.feeSchedule.findFirst({
      where: {
        tenantId,
        isActive: true,
        code: { startsWith: `MEMBERSHIP_${tierCode}` },
        effectiveFrom: { lte: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!schedule) {
      // Fallback: any MEMBERSHIP type schedule
      const fallback = await prisma.feeSchedule.findFirst({
        where: { tenantId, isActive: true, cooType: null },
        orderBy: { createdAt: 'desc' },
      });
      if (!fallback) {
        return { baseAmount: 0, discountAmount: 0, subtotal: 0, taxAmount: 0, total: 0, currency: 'SGD', lineItems: [] };
      }
      const base = Number(fallback.baseAmount);
      const tax = base * Number(fallback.taxRate);
      return { baseAmount: base, discountAmount: 0, subtotal: base, taxAmount: tax, total: base + tax, currency: fallback.currency, lineItems: [{ description: fallback.name, qty: 1, unitPrice: base, amount: base }] };
    }
    const base = Number(schedule.baseAmount);
    const tax = base * Number(schedule.taxRate);
    return {
      baseAmount: base, discountAmount: 0, subtotal: base, taxAmount: tax, total: base + tax,
      currency: schedule.currency,
      lineItems: [{ description: schedule.name, qty: 1, unitPrice: base, amount: base }],
    };
  },
};

// ============================================================
// Invoice Service
// ============================================================

export const invoiceService = {
  async createForApplication(
    applicationId: string,
    tenantId: string,
    orgId: string,
    fee: FeeCalculation,
    type: InvoiceType = InvoiceType.COO_APPLICATION,
  ) {
    const invoiceNo = await nextInvoiceNo(tenantId);
    const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    const inv = await prisma.invoice.create({
      data: {
        tenantId, orgId, invoiceNo, type,
        referenceId: applicationId,
        referenceType: 'APPLICATION',
        lineItems: fee.lineItems,
        subtotal: fee.subtotal,
        taxAmount: fee.taxAmount,
        discountAmount: fee.discountAmount,
        totalAmount: fee.total,
        currency: fee.currency,
        status: InvoiceStatus.PENDING,
        dueDate,
      },
    });
    // §17.1 — audit invoice creation
    auditLog({ tenantId, action: 'INVOICE_CREATED', entityType: 'Invoice', entityId: inv.id,
      metadata: { invoiceNo, type, totalAmount: fee.total, orgId } });
    return inv;
  },

  async createForMembership(
    membershipId: string,
    tenantId: string,
    orgId: string,
    fee: FeeCalculation,
  ) {
    const invoiceNo = await nextInvoiceNo(tenantId);
    const dueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 14 days

    const inv2 = await prisma.invoice.create({
      data: {
        tenantId, orgId, invoiceNo, type: InvoiceType.MEMBERSHIP,
        referenceId: membershipId,
        referenceType: 'MEMBERSHIP',
        lineItems: fee.lineItems,
        subtotal: fee.subtotal,
        taxAmount: fee.taxAmount,
        discountAmount: fee.discountAmount,
        totalAmount: fee.total,
        currency: fee.currency,
        status: InvoiceStatus.PENDING,
        dueDate,
      },
    });
    // §17.1 — audit invoice creation
    auditLog({ tenantId, action: 'INVOICE_CREATED', entityType: 'Invoice', entityId: inv2.id,
      metadata: { invoiceNo, type: 'MEMBERSHIP', totalAmount: fee.total, orgId } });
    return inv2;
  },

  async getById(id: string, tenantId: string) {
    const invoice = await prisma.invoice.findFirst({
      where: { id, tenantId },
      include: { payments: { orderBy: { createdAt: 'desc' } }, creditNotes: true },
    });
    if (!invoice) throw Object.assign(new Error('Invoice not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return invoice;
  },

  async list(tenantId: string, filters: InvoiceFilter) {
    const { status, type, orgId, from, to, page = 1, limit = 20 } = filters;
    const skip = (page - 1) * limit;
    const where: any = { tenantId };
    if (status) where.status = status;
    if (type) where.type = type;
    if (orgId) where.orgId = orgId;
    if (from || to) where.createdAt = { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) };

    const [items, total] = await Promise.all([
      prisma.invoice.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      prisma.invoice.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  },

  async void(id: string, tenantId: string) {
    const inv = await invoiceService.getById(id, tenantId);
    if (inv.status === InvoiceStatus.PAID) throw Object.assign(new Error('Cannot void a paid invoice'), { statusCode: 400, code: 'ALREADY_PAID' });
    return prisma.invoice.update({ where: { id }, data: { status: InvoiceStatus.VOIDED } });
  },

  async issueCreditNote(invoiceId: string, tenantId: string, orgId: string, amount: number, reason: string) {
    const invoice = await invoiceService.getById(invoiceId, tenantId);
    const creditNoteNo = await nextCreditNoteNo();
    return prisma.creditNote.create({
      data: { invoiceId: invoice.id, orgId, creditNoteNo, amount, reason },
    });
  },
};

// ============================================================
// Payment Service
// ============================================================

export const paymentService = {
  async initiate(
    invoiceId: string,
    tenantId: string,
    orgId: string,
    method: PaymentMethod,
    gateway: string,
    returnUrl?: string,
    cancelUrl?: string,
  ) {
    const invoice = await invoiceService.getById(invoiceId, tenantId);
    if (invoice.status === InvoiceStatus.PAID) {
      throw Object.assign(new Error('Invoice already paid'), { statusCode: 400, code: 'ALREADY_PAID' });
    }
    if (invoice.status === InvoiceStatus.VOIDED || invoice.status === InvoiceStatus.CANCELLED) {
      throw Object.assign(new Error('Invoice is not payable'), { statusCode: 400, code: 'NOT_PAYABLE' });
    }

    const paymentNo = await nextPaymentNo(tenantId);

    // For CREDIT_ACCOUNT: immediate deduction
    if (method === PaymentMethod.CREDIT_ACCOUNT) {
      const payment = await creditAccountService.payByCredit(invoiceId, orgId, tenantId, paymentNo);
      return { paymentId: payment.id, checkoutUrl: null, expiresAt: null, status: 'COMPLETED' };
    }

    // For gateway-based payments: create pending payment + return checkout URL stub
    const payment = await prisma.payment.create({
      data: {
        tenantId, orgId, invoiceId,
        paymentNo,
        amount: invoice.totalAmount,
        currency: invoice.currency,
        method,
        gateway,
        status: PaymentStatus.PENDING,
      },
    });

    // Gateway stub — in production swap for real SDK call
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const checkoutUrl = gateway === 'STRIPE'
      ? `https://checkout.stripe.com/pay/cs_test_${payment.id.replace(/-/g, '')}`
      : gateway === 'PAYNOW'
        ? `https://paynow.dbs.com.sg/pay?ref=${payment.paymentNo}`
        : returnUrl ?? `/payment/return?paymentId=${payment.id}`;

    return { paymentId: payment.id, checkoutUrl, expiresAt };
  },

  async handleWebhook(gateway: string, payload: any) {
    const { paymentId, status: rawStatus, transactionId, failureReason } = extractWebhookFields(gateway, payload);

    const payment = await prisma.payment.findFirst({ where: { id: paymentId } });
    if (!payment) {
      // Try by gatewayTxnId
      const byTxn = await prisma.payment.findFirst({ where: { gatewayTxnId: transactionId } });
      if (!byTxn) throw Object.assign(new Error('Payment not found'), { statusCode: 404, code: 'NOT_FOUND' });
      return processWebhookUpdate(byTxn.id, rawStatus, transactionId, failureReason, payload);
    }
    return processWebhookUpdate(payment.id, rawStatus, transactionId, failureReason, payload);
  },

  async getById(id: string, tenantId: string) {
    const payment = await prisma.payment.findFirst({
      where: { id, tenantId },
      include: { invoice: true, refunds: true },
    });
    if (!payment) throw Object.assign(new Error('Payment not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return payment;
  },

  async list(tenantId: string, filters: PaymentFilter) {
    const { status, page = 1, limit = 20 } = filters;
    const skip = (page - 1) * limit;
    const where: any = { tenantId };
    if (status) where.status = status;
    const [items, total] = await Promise.all([
      prisma.payment.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit, include: { invoice: { select: { invoiceNo: true } } } }),
      prisma.payment.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  },

  async requestRefund(paymentId: string, tenantId: string, amount: number, reason: string) {
    const payment = await paymentService.getById(paymentId, tenantId);
    if (payment.status !== PaymentStatus.COMPLETED && payment.status !== PaymentStatus.PAID) {
      throw Object.assign(new Error('Only completed payments can be refunded'), { statusCode: 400, code: 'NOT_REFUNDABLE' });
    }
    const refundNo = await nextRefundNo();
    const refund = await prisma.refund.create({ data: { paymentId, refundNo, amount, reason, status: RefundStatus.PENDING } });
    // §17.1 — audit refund request
    auditLog({ tenantId, action: 'PAYMENT_REFUNDED', entityType: 'Refund', entityId: refund.id,
      metadata: { refundNo, paymentId, amount, reason } });
    return refund;
  },
};

// Webhook field extraction — normalise across gateways
function extractWebhookFields(gateway: string, payload: any) {
  if (gateway === 'stripe') {
    const obj = payload?.data?.object ?? {};
    const evType = payload?.type ?? '';
    const rawStatus = evType.includes('succeeded') || evType.includes('complete') ? 'COMPLETED'
      : evType.includes('fail') || evType.includes('decline') ? 'FAILED' : 'PENDING';
    return { paymentId: obj.metadata?.paymentId, status: rawStatus, transactionId: payload?.id, failureReason: obj.failure_message };
  }
  if (gateway === 'paynow') {
    return { paymentId: payload?.ref, status: payload?.status === 'SUCCESS' ? 'COMPLETED' : 'FAILED', transactionId: payload?.txnId, failureReason: payload?.message };
  }
  // Generic
  return { paymentId: payload?.paymentId, status: payload?.status ?? 'COMPLETED', transactionId: payload?.txnId, failureReason: payload?.error };
}

async function processWebhookUpdate(paymentId: string, rawStatus: string, transactionId: string, failureReason: string, rawPayload: any) {
  const statusMap: Record<string, PaymentStatus> = {
    COMPLETED: PaymentStatus.COMPLETED, PAID: PaymentStatus.PAID,
    FAILED: PaymentStatus.FAILED, CANCELLED: PaymentStatus.CANCELLED,
    REFUNDED: PaymentStatus.REFUNDED,
  };
  const newStatus = statusMap[rawStatus] ?? PaymentStatus.FAILED;

  const payment = await prisma.payment.update({
    where: { id: paymentId },
    data: {
      status: newStatus,
      gatewayTxnId: transactionId ?? undefined,
      gatewayResponse: rawPayload,
      paidAt: newStatus === PaymentStatus.COMPLETED || newStatus === PaymentStatus.PAID ? new Date() : undefined,
      failureReason: newStatus === PaymentStatus.FAILED ? failureReason : undefined,
    },
  });

  // Mark invoice as PAID if payment completed
  if ((newStatus === PaymentStatus.COMPLETED || newStatus === PaymentStatus.PAID) && payment.invoiceId) {
    const invoice = await prisma.invoice.update({
      where: { id: payment.invoiceId },
      data: { status: InvoiceStatus.PAID, paidAt: new Date(), paymentId: payment.id },
    });
    // §17.1 — audit payment received
    auditLog({ tenantId: payment.tenantId, action: 'PAYMENT_RECEIVED', entityType: 'Payment', entityId: payment.id,
      metadata: { paymentNo: payment.paymentNo, invoiceId: payment.invoiceId, amount: Number(payment.amount), gateway: payment.gateway } });

    // GAP-4: Trigger downstream actions after invoice is paid
    await handlePostPaymentDownstream(invoice).catch(err =>
      console.error('[Billing] Downstream action failed (non-fatal):', err.message),
    );
  }

  return payment;
}

// ============================================================
// GAP-4: Downstream actions triggered after invoice payment
// ============================================================

async function handlePostPaymentDownstream(invoice: {
  referenceId: string;
  referenceType: string;
  tenantId: string;
  orgId: string;
}) {
  const { referenceId, referenceType, tenantId } = invoice;

  if (referenceType === 'MEMBERSHIP') {
    // PENDING → ACTIVE: activate membership after fee payment
    const membership = await prisma.membership.findFirst({
      where: { id: referenceId, tenantId },
      include: { tier: true },
    });
    if (!membership) {
      console.warn('[Billing] Downstream: membership not found', referenceId);
      return;
    }
    if (membership.status !== MemberStatus.PENDING) {
      // Already active or in another terminal state — no-op
      return;
    }

    const startDate = new Date();
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + (membership.tier?.validityMonths ?? 12));

    await prisma.membership.update({
      where: { id: referenceId },
      data: {
        status: MemberStatus.ACTIVE,
        approvedAt: new Date(),
        approvedBy: 'PAYMENT_GATEWAY',
        startDate,
        endDate,
      },
    });
    console.info('[Billing] Membership activated after payment', { membershipId: referenceId, tenantId });
  }

  if (referenceType === 'APPLICATION') {
    // SUBMITTED → UNDER_REVIEW: unblock application from fee-pending hold
    const app = await prisma.cooApplication.findFirst({
      where: { id: referenceId, tenantId },
    });
    if (!app) {
      console.warn('[Billing] Downstream: COO application not found', referenceId);
      return;
    }
    // Only advance if still in SUBMITTED state (fee-pending hold)
    if (app.status !== CooStatus.SUBMITTED) {
      return;
    }
    await prisma.cooApplication.update({
      where: { id: referenceId },
      data: { status: CooStatus.UNDER_REVIEW },
    });
    console.info('[Billing] COO application moved to UNDER_REVIEW after payment', { applicationId: referenceId, tenantId });
  }
}

// ============================================================
// Credit Account Service
// ============================================================

export const creditAccountService = {
  async getOrCreate(orgId: string, tenantId: string) {
    const existing = await prisma.creditAccount.findUnique({ where: { orgId }, include: { transactions: { orderBy: { createdAt: 'desc' }, take: 20 } } });
    if (existing) return existing;
    return prisma.creditAccount.create({ data: { tenantId, orgId } });
  },

  async deposit(orgId: string, tenantId: string, amount: number, description: string, reference?: string) {
    const account = await creditAccountService.getOrCreate(orgId, tenantId);
    const newBalance = Number(account.balance) + amount;

    const [updatedAccount] = await prisma.$transaction([
      prisma.creditAccount.update({ where: { orgId }, data: { balance: newBalance } }),
      prisma.creditTransaction.create({
        data: { accountId: account.id, type: CreditTxType.DEPOSIT, amount, balance: newBalance, reference, description },
      }),
    ]);
    return updatedAccount;
  },

  async payByCredit(invoiceId: string, orgId: string, tenantId: string, paymentNo: string) {
    const invoice = await invoiceService.getById(invoiceId, tenantId);
    const account = await creditAccountService.getOrCreate(orgId, tenantId);
    const amount = Number(invoice.totalAmount);
    if (Number(account.balance) < amount) {
      throw Object.assign(new Error('Insufficient credit balance'), { statusCode: 400, code: 'INSUFFICIENT_CREDIT' });
    }
    const newBalance = Number(account.balance) - amount;

    const [payment] = await prisma.$transaction([
      prisma.payment.create({
        data: {
          tenantId, orgId, invoiceId,
          paymentNo,
          amount: invoice.totalAmount,
          currency: invoice.currency,
          method: PaymentMethod.CREDIT_ACCOUNT,
          gateway: 'CREDIT_ACCOUNT',
          status: PaymentStatus.COMPLETED,
          paidAt: new Date(),
        },
      }),
      prisma.creditAccount.update({ where: { orgId }, data: { balance: newBalance } }),
      prisma.creditTransaction.create({
        data: {
          accountId: account.id,
          type: CreditTxType.WITHDRAWAL,
          amount: -amount,
          balance: newBalance,
          reference: invoice.invoiceNo,
          description: `Payment for invoice ${invoice.invoiceNo}`,
        },
      }),
      prisma.invoice.update({
        where: { id: invoiceId },
        data: { status: InvoiceStatus.PAID, paidAt: new Date() },
      }),
    ]);

    // GAP-4: Also fire downstream for credit-account payments (bypasses webhook handler)
    await handlePostPaymentDownstream({
      referenceId: invoice.referenceId,
      referenceType: invoice.referenceType,
      tenantId: invoice.tenantId,
      orgId: invoice.orgId,
    }).catch(err => console.error('[Billing] Downstream (credit) failed (non-fatal):', err.message));

    return payment;
  },
};

// ============================================================
// Fee Schedule Admin Service
// ============================================================

export const feeScheduleService = {
  async list(tenantId: string) {
    return prisma.feeSchedule.findMany({ where: { tenantId }, orderBy: [{ cooType: 'asc' }, { tierLevel: 'asc' }] });
  },

  async create(tenantId: string, data: any) {
    return prisma.feeSchedule.create({ data: { ...data, tenantId } });
  },

  async update(id: string, tenantId: string, data: any) {
    const existing = await prisma.feeSchedule.findFirst({ where: { id, tenantId } });
    if (!existing) throw Object.assign(new Error('Fee schedule not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return prisma.feeSchedule.update({ where: { id }, data });
  },
};

// ============================================================
// GAP-6: Overdue Invoice Maintenance
// Marks all PENDING invoices whose dueDate has passed as OVERDUE.
// Called at startup (daily interval) and via admin endpoint.
// ============================================================

export async function markOverdueInvoices(): Promise<{ updated: number }> {
  const result = await prisma.invoice.updateMany({
    where: {
      status: InvoiceStatus.PENDING,
      dueDate: { lt: new Date() },
    },
    data: { status: InvoiceStatus.OVERDUE },
  });
  if (result.count > 0) {
    console.info(`[Billing] Marked ${result.count} invoice(s) as OVERDUE`);
  }
  return { updated: result.count };
}

/** Schedule daily OVERDUE sweep on process startup. Call once from app bootstrap. */
export function scheduleBillingMaintenance(): void {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  // Run once immediately on startup, then every 24 hours
  markOverdueInvoices().catch(err => console.error('[Billing] Initial overdue sweep failed:', err.message));
  setInterval(() => {
    markOverdueInvoices().catch(err => console.error('[Billing] Daily overdue sweep failed:', err.message));
  }, MS_PER_DAY);
  console.info('[Billing] Daily overdue-invoice maintenance scheduled');
}
