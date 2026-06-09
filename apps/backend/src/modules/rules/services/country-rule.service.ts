import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { CreateCountryRuleDto } from '../dto/rules.dto';

// ============================================================
// Country Rule Service — embargo / restriction checks
// ============================================================

class CountryRuleService {

  // ── Check if a trade route is allowed ────────────────────────
  async check(fromCountry: string, toCountry: string, tradeAgreement: string | undefined, tenantId: string) {
    const now = new Date();
    const rule = await prisma.countryRule.findFirst({
      where: {
        tenantId,
        fromCountry: { equals: fromCountry, mode: 'insensitive' },
        toCountry:   { equals: toCountry,   mode: 'insensitive' },
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        ...(tradeAgreement ? {
          OR: [{ tradeAgreement: null }, { tradeAgreement }],
        } : {}),
      },
      orderBy: { effectiveFrom: 'desc' },
    });

    if (!rule) {
      // No rule = open by default
      return { status: 'OPEN', allowed: true, rule: null };
    }

    const allowed = rule.status === 'OPEN' || rule.status === 'RESTRICTED';
    return {
      status:           rule.status,
      allowed,
      preferentialRate: rule.preferentialRate,
      restrictions:     rule.restrictions,
      notes:            rule.notes,
      rule,
    };
  }

  // ── List (admin) ──────────────────────────────────────────────
  async list(tenantId: string, params: { fromCountry?: string; toCountry?: string; status?: string }) {
    const where: any = { tenantId };
    if (params.fromCountry) where.fromCountry = { contains: params.fromCountry, mode: 'insensitive' };
    if (params.toCountry)   where.toCountry   = { contains: params.toCountry,   mode: 'insensitive' };
    if (params.status)      where.status       = params.status;

    return prisma.countryRule.findMany({
      where,
      orderBy: [{ fromCountry: 'asc' }, { toCountry: 'asc' }],
    });
  }

  // ── Create ─────────────────────────────────────────────────────
  async create(dto: CreateCountryRuleDto, tenantId: string) {
    return prisma.countryRule.create({
      data: {
        tenantId,
        fromCountry:      dto.fromCountry.toUpperCase(),
        toCountry:        dto.toCountry.toUpperCase(),
        tradeAgreement:   dto.tradeAgreement ?? null,
        status:           dto.status as any,
        restrictions:     dto.restrictions ?? null,
        preferentialRate: dto.preferentialRate != null ? dto.preferentialRate.toString() as any : null,
        effectiveFrom:    new Date(dto.effectiveFrom),
        effectiveTo:      dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        notes:            dto.notes ?? null,
      },
    });
  }

  // ── Update ─────────────────────────────────────────────────────
  async update(id: string, dto: Partial<CreateCountryRuleDto>, tenantId: string) {
    const rule = await prisma.countryRule.findFirst({ where: { id, tenantId } });
    if (!rule) throw Object.assign(new Error('Country rule not found'), { statusCode: 404, code: 'NOT_FOUND' });

    return prisma.countryRule.update({
      where: { id },
      data: {
        ...(dto.status           ? { status: dto.status as any } : {}),
        ...(dto.restrictions     !== undefined ? { restrictions: dto.restrictions } : {}),
        ...(dto.preferentialRate !== undefined ? { preferentialRate: dto.preferentialRate?.toString() as any } : {}),
        ...(dto.effectiveTo      ? { effectiveTo: new Date(dto.effectiveTo) } : {}),
        ...(dto.notes            !== undefined ? { notes: dto.notes } : {}),
      },
    });
  }
}

export const countryRuleService = new CountryRuleService();
