import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { CreateHsCodeRuleDto, HsCodeSearchDto } from '../dto/rules.dto';

// ============================================================
// HS Code Service — lookup & CRUD for HsCodeRule
// ============================================================

class HsCodeService {

  // ── Derive HS hierarchy level + parentCode from HS code string ──
  private deriveHsLevel(hsCode: string | null): { level: number; parentCode: string | null } {
    if (!hsCode) return { level: 2, parentCode: null }; // chapter-level
    const stripped = hsCode.replace('.', '');            // e.g. "6110.20" → "611020"
    if (stripped.length <= 2) return { level: 2, parentCode: null };
    if (stripped.length <= 4) return { level: 4, parentCode: stripped.substring(0, 2) };
    if (stripped.length <= 6) return { level: 6, parentCode: stripped.substring(0, 4) };
    return { level: 8, parentCode: stripped.substring(0, 6) };
  }


  async search(params: HsCodeSearchDto, tenantId: string) {
    const where: any = { tenantId };

    if (params.tradeAgreement) where.tradeAgreement = params.tradeAgreement;

    if (params.chapter) where.hsChapter = params.chapter;

    if (params.q) {
      where.OR = [
        { hsCode:      { contains: params.q, mode: 'insensitive' } },
        { description: { contains: params.q, mode: 'insensitive' } },
        { hsChapter:   { contains: params.q, mode: 'insensitive' } },
      ];
    }

    const rows = await prisma.hsCodeRule.findMany({
      where,
      orderBy: [{ hsCode: 'asc' }, { tradeAgreement: 'asc' }],
      take: params.limit,
    });

    // Group by hsCode so each entry shows all trade-agreement rules
    const grouped = new Map<string, any>();
    for (const row of rows) {
      const key = row.hsCode ?? `CH_${row.hsChapter}`;
      if (!grouped.has(key)) {
        const { level, parentCode } = this.deriveHsLevel(row.hsCode);
        grouped.set(key, {
          hsCode:      row.hsCode ?? null,
          hsChapter:   row.hsChapter,
          description: row.description,
          parentCode,             // G2: spec-required field
          level,                  // G2: spec-required field
          rules:       {},
        });
      }
      grouped.get(key)!.rules[row.tradeAgreement] = {
        criteria:      row.originCriteria,
        rvcThreshold:  row.rvcThreshold,
        ctcLevel:      row.ctcLevel,
        psrRule:       row.psrRule,
        exceptionRule: row.exceptionRule,
        effectiveFrom: row.effectiveFrom,
        effectiveTo:   row.effectiveTo,
        sourceDocument:row.sourceDocument,
      };
    }

    return Array.from(grouped.values());
  }

  // ── Exact rule fetch used by the engine ───────────────────────
  async getRule(hsCode: string, tradeAgreement: string, tenantId: string) {
    const now = new Date();
    const chapter = hsCode.substring(0, 2);

    // Try exact match first, then chapter-level fallback
    const rule = await prisma.hsCodeRule.findFirst({
      where: {
        tenantId,
        tradeAgreement,
        effectiveFrom: { lte: now },
        OR: [
          { effectiveTo: null },
          { effectiveTo: { gte: now } },
        ],
        hsCode: { in: [hsCode, `${hsCode.substring(0, 6)}`, `${hsCode.substring(0, 4)}`] },
      },
      orderBy: { hsCode: 'desc' }, // most specific first
    }) ?? await prisma.hsCodeRule.findFirst({
      // Chapter-level fallback
      where: {
        tenantId,
        tradeAgreement,
        hsChapter:   chapter,
        hsCode:      null,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
      },
    });

    return rule;
  }

  // ── List all HS rules (admin) ─────────────────────────────────
  async list(tenantId: string, tradeAgreement?: string, chapter?: string) {
    return prisma.hsCodeRule.findMany({
      where: {
        tenantId,
        ...(tradeAgreement ? { tradeAgreement } : {}),
        ...(chapter ? { hsChapter: chapter } : {}),
      },
      orderBy: [{ tradeAgreement: 'asc' }, { hsChapter: 'asc' }, { hsCode: 'asc' }],
    });
  }

  // ── Create ─────────────────────────────────────────────────────
  async create(dto: CreateHsCodeRuleDto, tenantId: string) {
    return prisma.hsCodeRule.create({
      data: {
        tenantId,
        tradeAgreement: dto.tradeAgreement,
        hsChapter:      dto.hsChapter,
        hsCode:         dto.hsCode ?? null,
        description:    dto.description,
        originCriteria: dto.originCriteria,
        rvcThreshold:   dto.rvcThreshold,
        ctcLevel:       (dto.ctcLevel as any) ?? null,
        psrRule:        dto.psrRule,
        exceptionRule:  dto.exceptionRule,
        effectiveFrom:  new Date(dto.effectiveFrom),
        effectiveTo:    dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        sourceDocument: dto.sourceDocument,
      },
    });
  }

  // ── Update ─────────────────────────────────────────────────────
  async update(id: string, dto: Partial<CreateHsCodeRuleDto>, tenantId: string) {
    const rule = await prisma.hsCodeRule.findFirst({ where: { id, tenantId } });
    if (!rule) throw Object.assign(new Error('HS code rule not found'), { statusCode: 404, code: 'NOT_FOUND' });

    return prisma.hsCodeRule.update({
      where: { id },
      data: {
        ...(dto.tradeAgreement ? { tradeAgreement: dto.tradeAgreement } : {}),
        ...(dto.originCriteria ? { originCriteria: dto.originCriteria } : {}),
        ...(dto.rvcThreshold   !== undefined ? { rvcThreshold: dto.rvcThreshold } : {}),
        ...(dto.ctcLevel       ? { ctcLevel: dto.ctcLevel as any } : {}),
        ...(dto.psrRule        !== undefined ? { psrRule: dto.psrRule } : {}),
        ...(dto.effectiveFrom  ? { effectiveFrom: new Date(dto.effectiveFrom) } : {}),
        ...(dto.effectiveTo    ? { effectiveTo: new Date(dto.effectiveTo) } : {}),
        ...(dto.description    !== undefined ? { description: dto.description } : {}),
      },
    });
  }

  // ── Delete ─────────────────────────────────────────────────────
  async delete(id: string, tenantId: string) {
    const rule = await prisma.hsCodeRule.findFirst({ where: { id, tenantId } });
    if (!rule) throw Object.assign(new Error('HS code rule not found'), { statusCode: 404, code: 'NOT_FOUND' });
    return prisma.hsCodeRule.delete({ where: { id } });
  }
}

export const hsCodeService = new HsCodeService();
