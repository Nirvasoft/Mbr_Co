import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { ConfirmPaymentDto } from '../dto/membership.dto';
import { MembershipTier, PaymentPurpose } from '@prisma/client';

// ============================================================
// Payment Service — invoice generation + payment confirmation
// ============================================================

const TAX_RATE = 0.09; // 9% GST (Singapore default)

/** Generate sequential invoice number: INV-YYYY-NNNNNN */
async function generateInvoiceNo(tenantId: string): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  // Count all invoices linked to memberships for this tenant
  const count = await prisma.memberPayment.count({
    where: { membership: { tenantId }, invoiceNo: { startsWith: prefix } },
  });
  return `${prefix}${String(count + 1).padStart(6, '0')}`;
}

class PaymentService {
  /** Create an invoice for a membership (new, renewal, or upgrade) */
  async createInvoice(
    membershipId: string,
    tier: Pick<MembershipTier, 'annualFee' | 'currency'>,
    purpose: PaymentPurpose,
    tenantId: string,
  ) {
    const invoiceNo = await generateInvoiceNo(tenantId);
    const amount    = Number(tier.annualFee);
    const tax       = Math.round(amount * TAX_RATE * 100) / 100;
    const total     = Math.round((amount + tax) * 100) / 100;

    const payment = await prisma.memberPayment.create({
      data: {
        membershipId,
        invoiceNo,
        amount,
        currency:    tier.currency,
        tax,
        totalAmount: total,
        purpose,
        status:      'PENDING',
        // Stub payment URL — replace with real gateway in Phase 4
        paymentUrl:  `https://pay.coo-system.io/checkout/${invoiceNo}?mock=true`,
      },
    });

    logger.info('Invoice created', { invoiceNo, membershipId, amount, purpose });
    return payment;
  }

  /** Mark a payment as PAID (admin confirms receipt) */
  async confirmPayment(paymentId: string, dto: ConfirmPaymentDto, actorId: string, tenantId: string) {
    const payment = await prisma.memberPayment.findFirst({
      where: { id: paymentId, membership: { tenantId } },
    });
    if (!payment) throw Object.assign(new Error('Payment not found'), { statusCode: 404, code: 'PAYMENT_NOT_FOUND' });
    if (payment.status === 'PAID') throw Object.assign(new Error('Payment already confirmed'), { statusCode: 409, code: 'ALREADY_PAID' });

    const updated = await prisma.memberPayment.update({
      where: { id: paymentId },
      data: {
        status:     'PAID',
        paidAt:     new Date(),
        gatewayRef: dto.gatewayRef,
        notes:      dto.notes,
      },
    });

    logger.info('Payment confirmed', { paymentId, invoiceNo: payment.invoiceNo, actorId });
    return updated;
  }

  /** List all payments for a membership */
  async listForMembership(membershipId: string, tenantId: string) {
    const m = await prisma.membership.findFirst({ where: { id: membershipId, tenantId } });
    if (!m) throw Object.assign(new Error('Membership not found'), { statusCode: 404, code: 'MEMBERSHIP_NOT_FOUND' });
    return prisma.memberPayment.findMany({
      where: { membershipId },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const paymentService = new PaymentService();
