// lib/modules/compliance/retention-policy.ts
// §17.2 — Data Retention Policies (exact spec constants)
// ============================================================

export interface RetentionPolicy {
  days?: number;
  years?: number;
  reason: string;
}

export const RETENTION_POLICIES: Record<string, RetentionPolicy> = {
  COO_CERTIFICATES:   { years: 7,   reason: 'Trade compliance' },
  AUDIT_LOGS:         { years: 7,   reason: 'Legal requirement' },
  APPLICATIONS:       { years: 7,   reason: 'Customs audit' },
  MEMBERSHIP_RECORDS: { years: 5,   reason: 'Business records' },
  PAYMENTS:           { years: 7,   reason: 'Financial audit' },
  DOCUMENTS:          { years: 7,   reason: 'Documentary evidence' },
  SESSIONS:           { days:  90,  reason: 'Security review' },
  NOTIFICATIONS:      { days:  365, reason: 'Communication log' },
  VERIFICATION_LOGS:  { years: 3,   reason: 'Usage analytics' },
};

/** Convert a RetentionPolicy to milliseconds. */
export function policyToMs(policy: RetentionPolicy): number {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  if (policy.days)  return policy.days * MS_PER_DAY;
  if (policy.years) return policy.years * 365 * MS_PER_DAY;
  return 0;
}

/** Return the cutoff Date before which records are past their retention window. */
export function retentionCutoff(policyKey: keyof typeof RETENTION_POLICIES): Date {
  const policy = RETENTION_POLICIES[policyKey];
  if (!policy) throw new Error(`Unknown retention policy: ${policyKey}`);
  return new Date(Date.now() - policyToMs(policy));
}
