import { z } from 'zod';

// ============================================================
// Module C — Membership DTOs (Zod validation schemas)
// ============================================================

// ----- Tier DTOs -----
export const CreateTierDto = z.object({
  code:           z.string().min(2).max(30).toUpperCase(),
  name:           z.string().min(2).max(100),
  description:    z.string().optional(),
  level:          z.number().int().min(1).max(10),
  annualFee:      z.number().min(0),
  currency:       z.string().length(3).default('SGD'),
  validityMonths: z.number().int().min(1).default(12),
  maxCooPerMonth: z.number().int().min(1).nullable().optional(),
  autoApproval:   z.boolean().default(false),
  features:       z.array(z.string()),
  isActive:       z.boolean().default(true),
  sortOrder:      z.number().int().default(0),
});
export type CreateTierDto = z.infer<typeof CreateTierDto>;

export const UpdateTierDto = CreateTierDto.partial();
export type UpdateTierDto = z.infer<typeof UpdateTierDto>;

// ----- Membership Apply -----
export const ApplyMembershipDto = z.object({
  orgId:           z.string().uuid(),
  tierId:          z.string().uuid(),
  autoRenew:       z.boolean().default(false),
  contactPersonId: z.string().uuid().optional(),
  remarks:         z.string().max(500).optional(),
});
export type ApplyMembershipDto = z.infer<typeof ApplyMembershipDto>;

// ----- Approve / Reject -----
export const ApproveMembershipDto = z.object({
  remarks:               z.string().max(500).optional(),
  startDate:             z.string().optional(), // ISO date
  overrideAutoApproval:  z.boolean().default(false),
});
export type ApproveMembershipDto = z.infer<typeof ApproveMembershipDto>;

export const RejectMembershipDto = z.object({
  reason: z.string().min(5).max(500),
});
export type RejectMembershipDto = z.infer<typeof RejectMembershipDto>;

// ----- Suspend / Terminate -----
export const SuspendMembershipDto = z.object({
  reason: z.string().min(5).max(500),
});
export type SuspendMembershipDto = z.infer<typeof SuspendMembershipDto>;

export const TerminateMembershipDto = z.object({
  reason: z.string().min(5).max(500),
});
export type TerminateMembershipDto = z.infer<typeof TerminateMembershipDto>;

// ----- Renew -----
export const RenewMembershipDto = z.object({
  tierId:        z.string().uuid().optional(), // defaults to current tier
  autoRenew:     z.boolean().optional(),
  paymentMethod: z.enum(['CARD', 'BANK_TRANSFER', 'PAYNOW', 'INVOICE']).default('INVOICE'),
});
export type RenewMembershipDto = z.infer<typeof RenewMembershipDto>;

// ----- Upgrade Tier (Gap 5 fix) -----
export const UpgradeMembershipDto = z.object({
  newTierId:     z.string().uuid(),
  paymentMethod: z.enum(['CARD', 'BANK_TRANSFER', 'PAYNOW', 'INVOICE']).default('INVOICE'),
  remarks:       z.string().max(500).optional(),
});
export type UpgradeMembershipDto = z.infer<typeof UpgradeMembershipDto>;

// ----- Confirm Payment -----
export const ConfirmPaymentDto = z.object({
  gatewayRef: z.string().optional(),
  notes:      z.string().max(500).optional(),
});
export type ConfirmPaymentDto = z.infer<typeof ConfirmPaymentDto>;

// ----- Revoke Certificate -----
export const RevokeCertificateDto = z.object({
  reason: z.string().min(5).max(500),
});
export type RevokeCertificateDto = z.infer<typeof RevokeCertificateDto>;

// ----- Filter -----
export const MembershipFilterDto = z.object({
  page:     z.coerce.number().int().min(1).default(1),
  limit:    z.coerce.number().int().min(1).max(100).default(20),
  status:   z.enum(['PENDING','ACTIVE','SUSPENDED','EXPIRED','TERMINATED']).optional(),
  tierId:   z.string().uuid().optional(),
  orgId:    z.string().uuid().optional(),
  search:   z.string().optional(),
});
export type MembershipFilterDto = z.infer<typeof MembershipFilterDto>;
