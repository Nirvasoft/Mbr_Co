import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger';
import { hsCodeService } from './hs-code.service';
import { countryRuleService } from './country-rule.service';
import { rvcService } from './rvc.service';
import { EvaluateOriginDto, GoodsItemDto } from '../dto/rules.dto';

// ============================================================
// Rules Engine Service — origin compliance evaluation
// ============================================================

export interface CriteriaResult {
  type:       string;   // WO | CTC | RVC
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
  criteria:            { whollyObtained: CriteriaResult; ctc: CriteriaResult; rvc: CriteriaResult };
  psrRule?:            string | null;
  message:             string;
}

export interface OriginEvalResult {
  applicationId?:   string;
  overallStatus:    'PASS' | 'FAIL' | 'PARTIAL';
  tradeAgreement:   string;
  originCountry:    string;
  destinationCountry: string;
  countryCheck:     any;
  items:            ItemResult[];
  evaluatedAt:      Date;
  ruleSetVersion?:  string;
}

class RulesEngineService {

  // ── Resolve active rule-set version string for a trade agreement ─
  private async resolveRuleSetVersion(tradeAgreement: string, tenantId: string): Promise<string | undefined> {
    const rs = await prisma.ruleSet.findFirst({
      where:   { tenantId, code: tradeAgreement, status: 'ACTIVE' },
      select:  { code: true, version: true },
    }) ?? await prisma.ruleSet.findFirst({
      // Fallback: any ACTIVE ruleset whose code contains the agreement
      where:   { tenantId, status: 'ACTIVE', code: { contains: tradeAgreement } },
      select:  { code: true, version: true },
    });
    return rs ? `${rs.code}_v${rs.version}` : undefined;
  }

  // ── Main entry point: evaluate origin compliance ──────────────
  async evaluateOriginCompliance(dto: EvaluateOriginDto, tenantId: string, actorId?: string): Promise<OriginEvalResult> {

    // 1. Country-level check first
    const countryCheck = await countryRuleService.check(
      dto.originCountry, dto.destinationCountry, dto.tradeAgreement, tenantId,
    );

    if (!countryCheck.allowed) {
      const result: OriginEvalResult = {
        applicationId:      dto.applicationId,
        overallStatus:      'FAIL',
        tradeAgreement:     dto.tradeAgreement,
        originCountry:      dto.originCountry,
        destinationCountry: dto.destinationCountry,
        countryCheck,
        items: dto.goods.map(g => ({
          itemNo:              g.itemNo,
          hsCode:              g.hsCode,
          description:         g.description,
          status:              'FAIL' as const,
          applicableCriterion: null,
          criteria: {
            whollyObtained: { type: 'WO',  applicable: false, passed: false, detail: {} },
            ctc:            { type: 'CTC', applicable: false, passed: false, detail: {} },
            rvc:            { type: 'RVC', applicable: false, passed: false, detail: {} },
          },
          message: `Trade route ${dto.originCountry}→${dto.destinationCountry} is ${countryCheck.status}`,
        })),
        evaluatedAt: new Date(),
      };
      return result;
    }

    // 2. Evaluate each goods item
    const itemResults: ItemResult[] = [];

    for (const item of dto.goods) {
      const itemResult = await this.evaluateItem(item, dto, tenantId);
      itemResults.push(itemResult);

      // Persist RVC calculation if requested
      if (dto.persistResults && dto.applicationId && itemResult.criteria.rvc.applicable) {
        const rvcDetail = itemResult.criteria.rvc.detail as any;
        if (rvcDetail.rvcPercentage != null) {
          await rvcService.persist(
            dto.applicationId,
            item.itemNo,
            item.hsCode,
            {
              method:           rvcDetail.method ?? 'BUILD_DOWN',
              fobValue:         rvcDetail.fobValue,
              nonOrigMaterials: rvcDetail.nonOriginMaterials,
              origMaterials:    rvcDetail.fobValue - rvcDetail.nonOriginMaterials,
              rvcPercentage:    rvcDetail.rvcPercentage,
              requiredRvc:      rvcDetail.requiredRvc,
              isPassed:         rvcDetail.result === 'PASS',
              margin:           rvcDetail.margin,
              calculationLog:   rvcDetail,
            },
          );
        }
      }
    }

    const allPass  = itemResults.every(r => r.status === 'PASS');
    const anyPass  = itemResults.some(r => r.status === 'PASS');
    const overall  = allPass ? 'PASS' : anyPass ? 'PARTIAL' : 'FAIL';

    const ruleSetVersion = await this.resolveRuleSetVersion(dto.tradeAgreement, tenantId);

    const evalResult: OriginEvalResult = {
      applicationId:      dto.applicationId,
      overallStatus:      overall as any,
      tradeAgreement:     dto.tradeAgreement,
      originCountry:      dto.originCountry,
      destinationCountry: dto.destinationCountry,
      countryCheck,
      items:              itemResults,
      evaluatedAt:        new Date(),
      ruleSetVersion,
    };

    // Audit log
    if (actorId && dto.applicationId) {
      auditLog({
        tenantId,
        userId:     actorId,
        action:     'ORIGIN_EVALUATED',
        resource:   'CooApplication',
        resourceId: dto.applicationId,
        metadata:   { overallStatus: overall, tradeAgreement: dto.tradeAgreement, itemCount: dto.goods.length },
      });
    }

    logger.info('Origin compliance evaluated', {
      applicationId: dto.applicationId, overall, items: itemResults.length, tradeAgreement: dto.tradeAgreement,
    });

    return evalResult;
  }

  // ── Evaluate a single goods item ──────────────────────────────
  private async evaluateItem(
    item:     GoodsItemDto,
    dto:      EvaluateOriginDto,
    tenantId: string,
  ): Promise<ItemResult> {
    try {
      // Fetch HS code rule
      const hsRule = await hsCodeService.getRule(item.hsCode, dto.tradeAgreement, tenantId);

      if (!hsRule) {
        return {
          itemNo:  item.itemNo,
          hsCode:  item.hsCode,
          description: item.description,
          status:  'NO_RULE',
          applicableCriterion: null,
          criteria: {
            whollyObtained: { type: 'WO',  applicable: false, passed: false, detail: { reason: 'No HS rule found' } },
            ctc:            { type: 'CTC', applicable: false, passed: false, detail: { reason: 'No HS rule found' } },
            rvc:            { type: 'RVC', applicable: false, passed: false, detail: { reason: 'No HS rule found' } },
          },
          psrRule: null,
          message: `No origin rule found for HS code ${item.hsCode} under ${dto.tradeAgreement}`,
        };
      }

      // ── Check 1: Wholly Obtained ─────────────────────────────
      const woResult = this.checkWhollyObtained(item, hsRule);

      // ── Check 2: Change in Tariff Classification ─────────────
      const ctcResult = this.checkCtc(item, hsRule);

      // ── Check 3: Regional Value Content ──────────────────────
      const rvcResult = this.checkRvc(item, hsRule);

      // Overall: passes if ANY criterion passes (OR logic per ATIGA)
      const passed = woResult.passed || ctcResult.passed || rvcResult.passed;
      const applicableCriterion = woResult.passed ? 'WO'
        : ctcResult.passed ? `CTC_${hsRule.ctcLevel ?? 'CC'}`
        : rvcResult.passed ? `RVC_${hsRule.rvcThreshold ?? 40}`
        : null;

      return {
        itemNo:  item.itemNo,
        hsCode:  item.hsCode,
        description: item.description,
        status:  passed ? 'PASS' : 'FAIL',
        applicableCriterion,
        criteria: {
          whollyObtained: woResult,
          ctc:            ctcResult,
          rvc:            rvcResult,
        },
        psrRule: hsRule.psrRule,
        message: passed
          ? `Complies with ${dto.tradeAgreement} origin rules via ${applicableCriterion}`
          : `Does not satisfy any origin criterion (WO, CTC, RVC) for ${dto.tradeAgreement}`,
      };

    } catch (err: any) {
      logger.error('Error evaluating item', { itemNo: item.itemNo, hsCode: item.hsCode, err });
      return {
        itemNo:  item.itemNo,
        hsCode:  item.hsCode,
        description: item.description,
        status:  'ERROR',
        applicableCriterion: null,
        criteria: {
          whollyObtained: { type: 'WO',  applicable: false, passed: false, detail: { error: err.message } },
          ctc:            { type: 'CTC', applicable: false, passed: false, detail: { error: err.message } },
          rvc:            { type: 'RVC', applicable: false, passed: false, detail: { error: err.message } },
        },
        message: `Evaluation error: ${err.message}`,
      };
    }
  }

  // ── Check 1: Wholly Obtained ──────────────────────────────────
  private checkWhollyObtained(item: GoodsItemDto, hsRule: any): CriteriaResult {
    const applicable = hsRule.originCriteria?.includes('WO') ?? false;
    if (!applicable) {
      return { type: 'WO', applicable: false, passed: false, detail: { reason: 'WO criterion not listed for this HS code' } };
    }

    const woFlag = item.isWhollyObtained ?? false;
    return {
      type:       'WO',
      applicable: true,
      passed:     woFlag,
      detail: {
        result: woFlag ? 'PASS' : 'FAIL',
        reason: woFlag
          ? 'Goods are wholly obtained/produced in the origin country'
          : 'Contains imported materials — does not qualify as wholly obtained',
      },
    };
  }

  // ── Check 2: Change in Tariff Classification ──────────────────
  private checkCtc(item: GoodsItemDto, hsRule: any): CriteriaResult {
    const applicable = hsRule.originCriteria?.includes('CTC') ?? false;
    if (!applicable) {
      return { type: 'CTC', applicable: false, passed: false, detail: { reason: 'CTC criterion not listed for this HS code' } };
    }

    const ctcApplicable = item.ctcApplicable ?? false;
    const ctcLevel      = hsRule.ctcLevel ?? 'CC';
    const ctcLabelMap: Record<string, string> = {
      CC: 'Change in Chapter (2-digit HS)',
      CH: 'Change in Heading (4-digit HS)',
      CS: 'Change in Subheading (6-digit HS)',
    };

    return {
      type:       'CTC',
      applicable: true,
      passed:     ctcApplicable,
      detail: {
        level:     ctcLevel,
        levelDesc: ctcLabelMap[ctcLevel] ?? ctcLevel,
        result:    ctcApplicable ? 'PASS' : 'FAIL',
        detail:    ctcApplicable
          ? `Inputs underwent sufficient tariff classification change (${ctcLevel})`
          : `No sufficient tariff classification change detected`,
      },
    };
  }

  // ── Check 3: Regional Value Content ──────────────────────────
  private checkRvc(item: GoodsItemDto, hsRule: any): CriteriaResult {
    const applicable = hsRule.originCriteria?.includes('RVC') ?? false;
    if (!applicable) {
      return { type: 'RVC', applicable: false, passed: false, detail: { reason: 'RVC criterion not listed for this HS code' } };
    }

    const requiredRvc = hsRule.rvcThreshold ?? 40;

    // Determine method: prefer Build-Down (most common for ASEAN/RCEP)
    if (item.fobValue && item.nonOriginMaterials != null) {
      const result = rvcService.calculateBuildDown(
        { fobValue: item.fobValue, nonOriginMaterials: item.nonOriginMaterials, originMaterials: 0 },
        requiredRvc,
      );
      return {
        type:       'RVC',
        applicable: true,
        passed:     result.isPassed,
        detail: {
          method:            'BUILD_DOWN',
          fobValue:          result.fobValue,
          nonOriginMaterials:result.nonOrigMaterials,
          rvcPercentage:     result.rvcPercentage,
          requiredRvc:       result.requiredRvc,
          result:            result.isPassed ? 'PASS' : 'FAIL',
          margin:            result.margin,
        },
      };
    }

    if (item.fobValue && item.originMaterials != null) {
      const result = rvcService.calculateBuildUp(
        { fobValue: item.fobValue, nonOriginMaterials: 0, originMaterials: item.originMaterials },
        requiredRvc,
      );
      return {
        type:       'RVC',
        applicable: true,
        passed:     result.isPassed,
        detail: {
          method:        'BUILD_UP',
          fobValue:      result.fobValue,
          originMaterials:result.origMaterials,
          rvcPercentage: result.rvcPercentage,
          requiredRvc:   result.requiredRvc,
          result:        result.isPassed ? 'PASS' : 'FAIL',
          margin:        result.margin,
        },
      };
    }

    // Not enough data to calculate RVC
    return {
      type:       'RVC',
      applicable: true,
      passed:     false,
      detail: {
        reason:      'Insufficient data: provide nonOriginMaterials (Build-Down) or originMaterials (Build-Up)',
        requiredRvc,
      },
    };
  }

  // ── Generic rule-set evaluator (JSON rule conditions) ────────
  async evaluateRuleSet(
    ruleSetCode: string,
    context:     Record<string, any>,
    tenantId:    string,
  ): Promise<{ matched: boolean; actions: any[]; matchedRules: string[] }> {
    const ruleSet = await prisma.ruleSet.findFirst({
      where:   { tenantId, code: ruleSetCode, status: 'ACTIVE' },
      include: { ruleEntries: { where: { isActive: true }, orderBy: { priority: 'asc' } } },
    });

    if (!ruleSet) {
      logger.warn('No active rule set found', { ruleSetCode, tenantId });
      return { matched: false, actions: [], matchedRules: [] };
    }

    const matchedActions: any[] = [];
    const matchedRules: string[] = [];

    for (const entry of ruleSet.ruleEntries) {
      const conditions = entry.conditions as any[];
      const allMatch = conditions.every(cond => this.evaluateCondition(cond, context));

      if (allMatch) {
        matchedActions.push(...(entry.actions as any[]));
        matchedRules.push(entry.name);
        // For non-routing rule sets, first match wins
        if (ruleSet.type !== 'ROUTING') break;
      }
    }

    return { matched: matchedRules.length > 0, actions: matchedActions, matchedRules };
  }

  // ── Simple condition evaluator: { field, operator, value } ───
  private evaluateCondition(cond: any, context: Record<string, any>): boolean {
    const { field, operator, value } = cond;
    const contextValue = this.resolvePath(field, context);

    switch (operator) {
      case '==': case 'eq':  return contextValue == value;
      case '!=': case 'neq': return contextValue != value;
      case '>':  case 'gt':  return Number(contextValue) > Number(value);
      case '>=': case 'gte': return Number(contextValue) >= Number(value);
      case '<':  case 'lt':  return Number(contextValue) < Number(value);
      case '<=': case 'lte': return Number(contextValue) <= Number(value);
      case 'in':             return Array.isArray(value) && value.includes(contextValue);
      case 'not_in':         return Array.isArray(value) && !value.includes(contextValue);
      case 'contains':       return String(contextValue).includes(String(value));
      case 'starts_with':    return String(contextValue).startsWith(String(value));
      case 'is_null':        return contextValue == null;
      case 'is_not_null':    return contextValue != null;
      default:               return false;
    }
  }

  private resolvePath(path: string, obj: Record<string, any>): any {
    return path.split('.').reduce((acc, key) => acc?.[key], obj as any);
  }
}

export const rulesEngineService = new RulesEngineService();
