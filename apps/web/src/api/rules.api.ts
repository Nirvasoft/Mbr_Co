import { apiClient as api } from './auth.api';

// ============================================================
// Module 5 — Rules Engine API Types & Client
// ============================================================

// ── Enums ───────────────────────────────────────────────────────
export type RuleSetType     = 'ORIGIN_VALIDATION' | 'RVC_CALCULATION' | 'AUTO_APPROVAL' | 'FEE_CALCULATION' | 'ROUTING';
export type RuleStatus      = 'DRAFT' | 'ACTIVE' | 'DEPRECATED';
export type CountryStatus   = 'OPEN' | 'RESTRICTED' | 'EMBARGO' | 'SUSPENDED';
export type RvcMethod       = 'BUILD_DOWN' | 'BUILD_UP' | 'NET_COST';
export type CtcLevel        = 'CC' | 'CH' | 'CS';

// ── Goods item ──────────────────────────────────────────────────
export interface GoodsItem {
  itemNo:              number;
  hsCode:              string;
  description?:        string;
  fobValue:            number;
  currency:            string;
  nonOriginMaterials?: number;
  originMaterials?:    number;
  declaredCriterion?:  string;
  isWhollyObtained?:   boolean;
  ctcApplicable?:      boolean;
}

// ── Evaluate origin request ──────────────────────────────────────
export interface EvaluateOriginRequest {
  applicationId?:      string;
  tradeAgreement:      string;
  originCountry:       string;
  destinationCountry:  string;
  goods:               GoodsItem[];
  persistResults?:     boolean;
}

// ── Origin evaluation response ───────────────────────────────────
export interface CriteriaResult {
  type:       string;
  applicable: boolean;
  passed:     boolean;
  detail:     Record<string, any>;
}

export interface ItemResult {
  itemNo:              number;
  hsCode:              string;
  description?:        string;
  status:              'PASS' | 'FAIL' | 'NO_RULE' | 'ERROR';
  applicableCriterion: string | null;
  criteria: {
    whollyObtained: CriteriaResult;
    ctc:            CriteriaResult;
    rvc:            CriteriaResult;
  };
  psrRule?:  string | null;
  message:   string;
}

export interface OriginEvalResult {
  applicationId?:     string;
  overallStatus:      'PASS' | 'FAIL' | 'PARTIAL';
  tradeAgreement:     string;
  originCountry:      string;
  destinationCountry: string;
  countryCheck:       any;
  items:              ItemResult[];
  evaluatedAt:        string;
  ruleSetVersion?:    string;  // G1 fix: e.g. "ASEAN_ATIGA_v1"
}

// ── HS Code ─────────────────────────────────────────────────────
export interface HsCodeSearchResult {
  hsCode:      string | null;
  hsChapter:   string;
  description: string | null;
  parentCode:  string | null;   // G2 fix: e.g. "6110" for "6110.20"
  level:       number;          // G2 fix: 2=chapter, 4=heading, 6=subheading, 8=tariff line
  rules:       Record<string, {
    criteria:      string[];
    rvcThreshold:  number | null;
    ctcLevel:      CtcLevel | null;
    psrRule:       string | null;
    exceptionRule: string | null;
    effectiveFrom: string;
    effectiveTo:   string | null;
    sourceDocument:string | null;
  }>;
}

// ── Country Rule ────────────────────────────────────────────────
export interface CountryRule {
  id:               string;
  fromCountry:      string;
  toCountry:        string;
  tradeAgreement:   string | null;
  status:           CountryStatus;
  restrictions:     any;
  preferentialRate: string | null;
  effectiveFrom:    string;
  effectiveTo:      string | null;
  notes:            string | null;
}

// ── RVC Calculation ─────────────────────────────────────────────
export interface RvcCalculation {
  id:              string;
  applicationId:   string;
  itemNo:          number;
  hsCode:          string;
  method:          RvcMethod;
  fobValue:        string;
  nonOrigMaterials:string;
  origMaterials:   string;
  rvcPercentage:   string;
  requiredRvc:     string;
  isPassed:        boolean;
  calculationLog:  any;
  createdAt:       string;
}

// ── RuleSet ──────────────────────────────────────────────────────
export interface RuleSet {
  id:          string;
  tenantId:    string;
  code:        string;
  name:        string;
  description: string | null;
  type:        RuleSetType;
  version:     number;
  status:      RuleStatus;
  publishedAt: string | null;
  createdAt:   string;
  updatedAt:   string;
  ruleEntries?: RuleEntry[];
  _count?:     { ruleEntries: number };
}

export interface RuleEntry {
  id:          string;
  ruleSetId:   string;
  priority:    number;
  name:        string;
  description: string | null;
  conditions:  any[];
  actions:     any[];
  isActive:    boolean;
}

// ============================================================
// API Client
// ============================================================

export const rulesApi = {
  // Origin evaluation
  evaluateOrigin: (data: EvaluateOriginRequest) =>
    api.post<{ status: string; data: OriginEvalResult }>('/rules/evaluate-origin', data),

  // HS code search
  searchHsCodes: (params: { q?: string; chapter?: string; tradeAgreement?: string; limit?: number }) =>
    api.get<{ status: string; data: HsCodeSearchResult[] }>('/rules/hs-codes/search', { params }),

  listHsCodes: (params?: { tradeAgreement?: string; chapter?: string }) =>
    api.get<{ status: string; data: any[] }>('/rules/hs-codes', { params }),

  createHsCodeRule: (data: any) =>
    api.post<{ status: string; data: any }>('/rules/hs-codes', data),

  updateHsCodeRule: (id: string, data: any) =>
    api.patch<{ status: string; data: any }>(`/rules/hs-codes/${id}`, data),

  deleteHsCodeRule: (id: string) =>
    api.delete<{ status: string; data: any }>(`/rules/hs-codes/${id}`),

  // Country rules
  listCountryRules: (params?: { fromCountry?: string; toCountry?: string; status?: string }) =>
    api.get<{ status: string; data: CountryRule[] }>('/rules/country-rules', { params }),

  checkCountryRoute: (from: string, to: string, agreement?: string) =>
    api.get<{ status: string; data: any }>('/rules/country-rules/check', { params: { from, to, agreement } }),

  createCountryRule: (data: any) =>
    api.post<{ status: string; data: CountryRule }>('/rules/country-rules', data),

  updateCountryRule: (id: string, data: any) =>
    api.patch<{ status: string; data: CountryRule }>(`/rules/country-rules/${id}`, data),

  // RVC calculations
  getRvcByApplication: (applicationId: string) =>
    api.get<{ status: string; data: RvcCalculation[] }>(`/rules/rvc/${applicationId}`),

  // Rule sets
  listRuleSets: (params?: { type?: string; status?: string }) =>
    api.get<{ status: string; data: RuleSet[] }>('/rules/rulesets', { params }),

  getRuleSetById: (id: string) =>
    api.get<{ status: string; data: RuleSet }>(`/rules/rulesets/${id}`),

  createRuleSet: (data: any) =>
    api.post<{ status: string; data: RuleSet }>('/rules/rulesets', data),

  updateRuleSet: (id: string, data: any) =>
    api.patch<{ status: string; data: RuleSet }>(`/rules/rulesets/${id}`, data),

  publishRuleSet: (id: string) =>
    api.post<{ status: string; data: RuleSet }>(`/rules/rulesets/${id}/publish`),

  deprecateRuleSet: (id: string) =>
    api.delete<{ status: string; data: RuleSet }>(`/rules/rulesets/${id}`),
};
