import { logger } from '../../../common/utils/logger';

// ============================================================
// Sanctions Screening Service
//
// Performs name + registration screening against:
//   1. Internal watchlist DB (always active)
//   2. External providers: UN, OFAC, EU, WorldCheck
//      → Configure via SANCTIONS_PROVIDER env var
//
// Replace stub with real API calls in Phase 6 Integration.
// ============================================================

export type SanctionsProvider = 'internal' | 'un' | 'ofac' | 'eu' | 'worldcheck' | 'stub';

export interface SanctionsMatch {
  source:      string;
  matchType:   'EXACT' | 'FUZZY' | 'ALIAS';
  confidence:  number;           // 0–100
  matchedName: string;
  listedReason?: string;
  listedSince?:  string;
  reference?:    string;
}

export interface SanctionsScreeningResult {
  isMatch:    boolean;
  matches:    SanctionsMatch[];
  screenedAt: string;
  provider:   SanctionsProvider;
  queryRef:   string;
}

export interface ScreeningTarget {
  legalName:          string;
  tradeName?:         string;
  countryCode?:       string;
  registrationNumber?: string;
  uen?:               string;
}

class SanctionsScreeningService {

  private readonly provider: SanctionsProvider =
    (process.env.SANCTIONS_PROVIDER as SanctionsProvider) ?? 'stub';

  // ---- Internal fuzzy name matching (Levenshtein distance) ----
  private levenshtein(a: string, b: string): number {
    const m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    return dp[m][n];
  }

  private fuzzyConfidence(query: string, candidate: string): number {
    const q = query.toLowerCase().trim();
    const c = candidate.toLowerCase().trim();
    if (q === c) return 100;
    const dist = this.levenshtein(q, c);
    const maxLen = Math.max(q.length, c.length);
    return Math.max(0, Math.round((1 - dist / maxLen) * 100));
  }

  /**
   * Screen against internal watchlist entries stored in the DB.
   * Imported inline to avoid circular deps — prisma is lightweight.
   */
  private async screenInternal(target: ScreeningTarget): Promise<SanctionsMatch[]> {
    const { prisma } = await import('../../../common/prisma/prisma.service');
    const entries = await prisma.watchlistEntry.findMany({
      where: { isActive: true, type: { in: ['SANCTIONS', 'BLACKLIST'] } },
    });

    const matches: SanctionsMatch[] = [];
    for (const entry of entries) {
      // The `reason` field contains the listed entity name by convention
      const confidence = this.fuzzyConfidence(target.legalName, entry.reason);
      if (confidence >= 80) {
        matches.push({
          source:      'INTERNAL_WATCHLIST',
          matchType:   confidence === 100 ? 'EXACT' : 'FUZZY',
          confidence,
          matchedName: entry.reason,
          listedReason: entry.reason,
          reference:   entry.id,
        });
      }
    }
    return matches;
  }

  /**
   * Screen against UN Consolidated Sanctions List.
   * Stub: returns empty — implement with real API endpoint.
   */
  private async screenUN(_target: ScreeningTarget): Promise<SanctionsMatch[]> {
    // TODO: GET https://scsanctions.un.org/resources/xml/en/consolidated.xml
    // Parse XML, build local index, check against target names
    logger.debug('UN sanctions screening: stub — no matches returned');
    return [];
  }

  /**
   * Screen against OFAC SDN list.
   * Stub: returns empty — implement with OFAC API or local SDN download.
   */
  private async screenOFAC(_target: ScreeningTarget): Promise<SanctionsMatch[]> {
    // TODO: GET https://www.treasury.gov/ofac/downloads/sdn.xml
    logger.debug('OFAC screening: stub — no matches returned');
    return [];
  }

  /**
   * Main screening entry point.
   * Always runs internal DB check; adds external provider if configured.
   */
  async screen(target: ScreeningTarget): Promise<SanctionsScreeningResult> {
    const queryRef = `SCR-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    logger.info('Sanctions screening started', { legalName: target.legalName, provider: this.provider, queryRef });

    const matches: SanctionsMatch[] = [];

    // ---- Internal always runs ----
    const internalMatches = await this.screenInternal(target);
    matches.push(...internalMatches);

    // ---- External provider ----
    if (this.provider === 'un') {
      matches.push(...await this.screenUN(target));
    } else if (this.provider === 'ofac') {
      matches.push(...await this.screenOFAC(target));
    } else if (this.provider === 'worldcheck') {
      // TODO: integrate Refinitiv World-Check API
      logger.warn('SANCTIONS_PROVIDER=worldcheck set but not yet implemented');
    }

    const result: SanctionsScreeningResult = {
      isMatch:    matches.length > 0,
      matches,
      screenedAt: new Date().toISOString(),
      provider:   this.provider,
      queryRef,
    };

    logger.info('Sanctions screening complete', {
      legalName: target.legalName,
      isMatch:   result.isMatch,
      matchCount: matches.length,
      queryRef,
    });

    return result;
  }
}

export const sanctionsScreeningService = new SanctionsScreeningService();
