import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { orgEventBus } from '../../../common/events/org-event.bus';
import { auditLog } from '../../../common/audit/audit.logger';

// ---- Country risk scores (0 = safest, 100 = highest risk) ----
// Based on FATF/Basel AML Index groupings
const COUNTRY_RISK_SCORES: Record<string, number> = {
  SG: 5,  MM: 65, TH: 30, VN: 35, MY: 20, ID: 35,
  PH: 45, KH: 55, LA: 60, CN: 40, JP: 5,  KR: 8,
  AU: 5,  NZ: 5,  US: 10, GB: 8,  DE: 5,  FR: 10,
  DEFAULT: 50,
};

// ---- Industry risk (by SSIC/ISIC first 2 digits) ----
const INDUSTRY_RISK_SCORES: Record<string, number> = {
  '47': 20, '46': 15, '52': 20, '10': 15, '14': 40, // retail, wholesale, storage, food, apparel
  '64': 70, '65': 70, '66': 65,                       // financial services (higher risk)
  '35': 45, '19': 55, '24': 35,                       // energy, oil, chemicals
  DEFAULT: 30,
};

export interface RiskFactor {
  factor:  string;
  score:   number;  // 0-100
  weight:  number;
  detail:  string;
  contribution: number; // weighted contribution
}

export interface RiskScoreResult {
  orgId:          string;
  riskScore:      number;
  riskLevel:      'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  factors:        RiskFactor[];
  lastUpdated:    Date;
  nextReviewDate: Date;
}

const FACTOR_WEIGHTS = {
  COUNTRY_RISK:          0.20,
  SANCTIONS_SCREENING:   0.25,
  KYC_COMPLETENESS:      0.20,
  BUSINESS_AGE:          0.10,
  TRANSACTION_HISTORY:   0.15,
  INDUSTRY_RISK:         0.10,
} as const;

function scoreToLevel(score: number): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
  if (score < 30)  return 'LOW';
  if (score < 60)  return 'MEDIUM';
  if (score < 80)  return 'HIGH';
  return 'CRITICAL';
}

export class RiskScoringService {

  async calculateScore(orgId: string): Promise<RiskScoreResult> {
    const org = await prisma.organization.findUnique({
      where: { id: orgId },
      include: {
        documents:       true,
        kycRecords:      { orderBy: { createdAt: 'desc' }, take: 1 },
        watchlistEntries:{ where: { isActive: true } },
      },
    });

    if (!org) throw new Error(`Organization ${orgId} not found`);

    const factors: RiskFactor[] = [];

    // ---- 1. COUNTRY_RISK ----
    const countryScore = COUNTRY_RISK_SCORES[org.countryCode] ?? COUNTRY_RISK_SCORES.DEFAULT;
    factors.push({
      factor: 'COUNTRY_RISK',
      score:  countryScore,
      weight: FACTOR_WEIGHTS.COUNTRY_RISK,
      detail: `Country: ${org.countryCode} (${countryScore < 20 ? 'Low' : countryScore < 50 ? 'Medium' : 'High'} risk)`,
      contribution: countryScore * FACTOR_WEIGHTS.COUNTRY_RISK,
    });

    // ---- 2. SANCTIONS_SCREENING ----
    const hasWatchlist = org.watchlistEntries.length > 0;
    const sanctionScore = hasWatchlist ? 100 : 0;
    factors.push({
      factor: 'SANCTIONS_SCREENING',
      score:  sanctionScore,
      weight: FACTOR_WEIGHTS.SANCTIONS_SCREENING,
      detail: hasWatchlist
        ? `${org.watchlistEntries.length} active watchlist entry(ies)`
        : 'No watchlist matches found',
      contribution: sanctionScore * FACTOR_WEIGHTS.SANCTIONS_SCREENING,
    });

    // ---- 3. KYC_COMPLETENESS ----
    const totalDocs = org.documents.length;
    const verifiedDocs = org.documents.filter((d) => d.isVerified).length;
    const kycComplete = totalDocs > 0 ? Math.round((verifiedDocs / Math.max(totalDocs, 1)) * 100) : 0;
    // Invert: low completeness = high risk
    const kycRiskScore = 100 - kycComplete;
    factors.push({
      factor: 'KYC_COMPLETENESS',
      score:  kycRiskScore,
      weight: FACTOR_WEIGHTS.KYC_COMPLETENESS,
      detail: `${verifiedDocs}/${totalDocs} documents verified (${kycComplete}% complete)`,
      contribution: kycRiskScore * FACTOR_WEIGHTS.KYC_COMPLETENESS,
    });

    // ---- 4. BUSINESS_AGE ----
    let ageScore = 80; // unknown = medium-high risk
    if (org.incorporationDate) {
      const yearsOld = (Date.now() - org.incorporationDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
      // Newer companies = higher risk
      ageScore = yearsOld >= 10 ? 5 : yearsOld >= 5 ? 15 : yearsOld >= 2 ? 35 : yearsOld >= 1 ? 60 : 85;
    }
    factors.push({
      factor: 'BUSINESS_AGE',
      score:  ageScore,
      weight: FACTOR_WEIGHTS.BUSINESS_AGE,
      detail: org.incorporationDate
        ? `${Math.floor((Date.now() - org.incorporationDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000))} year(s) in operation`
        : 'Incorporation date not provided',
      contribution: ageScore * FACTOR_WEIGHTS.BUSINESS_AGE,
    });

    // ---- 5. TRANSACTION_HISTORY ----
    // Lower score = more history = lower risk
    let txScore = 60; // no history = elevated
    try {
      const cooCount = await prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM "CooApplication" WHERE "orgId" = ${orgId} AND status = 'ISSUED'
      ` as any[];
      const issued = Number(cooCount[0]?.count || 0);
      txScore = issued >= 50 ? 5 : issued >= 20 ? 15 : issued >= 10 ? 30 : issued >= 5 ? 50 : issued > 0 ? 65 : 60;
    } catch {
      // CooApplication table may not exist yet (Module 3)
    }
    factors.push({
      factor: 'TRANSACTION_HISTORY',
      score:  txScore,
      weight: FACTOR_WEIGHTS.TRANSACTION_HISTORY,
      detail: txScore <= 15 ? 'Strong COO transaction history' : txScore <= 50 ? 'Moderate transaction history' : 'Limited transaction history',
      contribution: txScore * FACTOR_WEIGHTS.TRANSACTION_HISTORY,
    });

    // ---- 6. INDUSTRY_RISK ----
    const industryPrefix = (org.industryCode || '').substring(0, 2);
    const industryScore = INDUSTRY_RISK_SCORES[industryPrefix] ?? INDUSTRY_RISK_SCORES.DEFAULT;
    factors.push({
      factor: 'INDUSTRY_RISK',
      score:  industryScore,
      weight: FACTOR_WEIGHTS.INDUSTRY_RISK,
      detail: `Industry code: ${org.industryCode || 'Not specified'} (score: ${industryScore})`,
      contribution: industryScore * FACTOR_WEIGHTS.INDUSTRY_RISK,
    });

    // ---- Composite score ----
    const riskScore = Math.round(factors.reduce((sum, f) => sum + f.contribution, 0));
    const riskLevel = scoreToLevel(riskScore);

    return {
      orgId,
      riskScore,
      riskLevel,
      factors,
      lastUpdated: new Date(),
      nextReviewDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
    };
  }

  async calculateAndPersist(
    orgId: string,
    triggeredBy: string = 'MANUAL',
    actorId?: string,
  ): Promise<RiskScoreResult> {
    const result = await this.calculateScore(orgId);

    const org = await prisma.organization.findUnique({ where: { id: orgId } });

    await prisma.$transaction([
      // Update current score on org
      prisma.organization.update({
        where: { id: orgId },
        data: { riskScore: result.riskScore, riskLevel: result.riskLevel },
      }),
      // Append to history (Gap P2 #9)
      prisma.riskScoreHistory.create({
        data: {
          orgId,
          riskScore:   result.riskScore,
          riskLevel:   result.riskLevel,
          factors:     result.factors as any,
          triggeredBy,
          actorId,
        },
      }),
    ]);

    // Emit event (Gap P1 #5)
    orgEventBus.publish({
      type: 'risk.score.updated',
      payload: { orgId, riskScore: result.riskScore, riskLevel: result.riskLevel },
    });

    // Audit log
    if (org) {
      auditLog({
        tenantId: org.tenantId,
        userId:   actorId,
        action:   'RISK_SCORE_RECALCULATE',
        resource: 'Organization',
        resourceId: orgId,
        metadata: { riskScore: result.riskScore, riskLevel: result.riskLevel, triggeredBy },
      });
    }

    logger.info('Risk score updated', { orgId, score: result.riskScore, level: result.riskLevel, triggeredBy });
    return result;
  }

  /** Retrieve paginated risk score history for RiskHistoryChart (Gap P2 #9) */
  async getRiskHistory(orgId: string, limit = 30) {
    return prisma.riskScoreHistory.findMany({
      where: { orgId },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: {
        id:          true,
        riskScore:   true,
        riskLevel:   true,
        triggeredBy: true,
        createdAt:   true,
      },
    });
  }
}

export const riskScoringService = new RiskScoringService();
