import { z } from 'zod';

// ── Goods item in an origin evaluation request ──────────────────
export const GoodsItemDto = z.object({
  itemNo:             z.number().int().positive(),
  hsCode:             z.string().min(4).max(12),
  description:        z.string().optional(),
  fobValue:           z.number().positive(),
  currency:           z.string().length(3).default('USD'),
  nonOriginMaterials: z.number().min(0).optional(),  // for RVC Build-Down
  originMaterials:    z.number().min(0).optional(),  // for RVC Build-Up
  declaredCriterion:  z.string().optional(),         // WO / CTC / RVC_40 etc.
  isWhollyObtained:   z.boolean().optional(),
  ctcApplicable:      z.boolean().optional(),
});
export type GoodsItemDto = z.infer<typeof GoodsItemDto>;

// ── Origin evaluation request ────────────────────────────────────
export const EvaluateOriginDto = z.object({
  applicationId:      z.string().uuid().optional(),
  tradeAgreement:     z.string().min(1),             // e.g. ASEAN_ATIGA, RCEP
  originCountry:      z.string().length(2),           // ISO 3166-1 alpha-2
  destinationCountry: z.string().length(2),
  goods:              z.array(GoodsItemDto).min(1),
  persistResults:     z.boolean().default(false),     // save RvcCalculation rows
});
export type EvaluateOriginDto = z.infer<typeof EvaluateOriginDto>;

// ── HS code search query ─────────────────────────────────────────
export const HsCodeSearchDto = z.object({
  q:              z.string().min(1).optional(),
  chapter:        z.string().optional(),
  tradeAgreement: z.string().optional(),
  limit:          z.coerce.number().int().min(1).max(100).default(20),
});
export type HsCodeSearchDto = z.infer<typeof HsCodeSearchDto>;

// ── Create / Update HsCodeRule ───────────────────────────────────
export const CreateHsCodeRuleDto = z.object({
  tradeAgreement: z.string().min(1),
  hsChapter:      z.string().min(2).max(2),
  hsCode:         z.string().min(4).max(12).optional(),
  description:    z.string().optional(),
  originCriteria: z.array(z.string()).min(1),
  rvcThreshold:   z.number().min(0).max(100).optional(),
  ctcLevel:       z.enum(['CC', 'CS', 'CH']).optional(),
  psrRule:        z.string().optional(),
  exceptionRule:  z.string().optional(),
  effectiveFrom:  z.string().datetime(),
  effectiveTo:    z.string().datetime().optional(),
  sourceDocument: z.string().optional(),
});
export type CreateHsCodeRuleDto = z.infer<typeof CreateHsCodeRuleDto>;

// ── Create / Update CountryRule ──────────────────────────────────
export const CreateCountryRuleDto = z.object({
  fromCountry:      z.string().length(2),
  toCountry:        z.string().length(2),
  tradeAgreement:   z.string().optional(),
  status:           z.enum(['OPEN', 'RESTRICTED', 'EMBARGO', 'SUSPENDED']).default('OPEN'),
  restrictions:     z.record(z.any()).optional(),
  preferentialRate: z.number().min(0).max(1).optional(),
  effectiveFrom:    z.string().datetime(),
  effectiveTo:      z.string().datetime().optional(),
  notes:            z.string().optional(),
});
export type CreateCountryRuleDto = z.infer<typeof CreateCountryRuleDto>;

// ── Create RuleSet ───────────────────────────────────────────────
export const CreateRuleSetDto = z.object({
  code:        z.string().min(1).max(64),
  name:        z.string().min(1).max(128),
  description: z.string().optional(),
  type:        z.enum(['ORIGIN_VALIDATION', 'RVC_CALCULATION', 'AUTO_APPROVAL', 'FEE_CALCULATION', 'ROUTING']),
  dmnXml:      z.string().optional(),
  rules:       z.array(z.object({
    priority:    z.number().int().min(0),
    name:        z.string().min(1),
    description: z.string().optional(),
    conditions:  z.array(z.any()),
    actions:     z.array(z.any()),
    isActive:    z.boolean().default(true),
    metadata:    z.record(z.any()).optional(),
  })).default([]),
});
export type CreateRuleSetDto = z.infer<typeof CreateRuleSetDto>;
export const UpdateRuleSetDto = CreateRuleSetDto.partial();
export type UpdateRuleSetDto = z.infer<typeof UpdateRuleSetDto>;
