import { prisma } from '../../../common/prisma/prisma.service';

// ============================================================
// Serial Number Service
// Generates unique, human-readable COO certificate numbers
//
// Format:
//   certificateNo : {TENANT_CODE}-{COO_TYPE_SHORT}-{YEAR}-{SEQ6}
//   Example       : SG-FORM-D-2024-001234
//
//   serialNo      : {TENANT_CODE}-{YEAR}-{SEQ9}
//   Example       : SG-2024-000001234
// ============================================================

const COO_TYPE_CODES: Record<string, string> = {
  FORM_A:   'FORM-A',
  FORM_D:   'FORM-D',
  FORM_E:   'FORM-E',
  FORM_AI:  'FORM-AI',
  CO_ASFTA: 'ASFTA',
  CO_ACFTA: 'ACFTA',
  CO_RCEP:  'RCEP',
  CO_GSP:   'GSP',
  CO_ICO:   'ICO',
  NON_PREF: 'NONPREF',
  OTHER:    'OTHER',
};

async function getTenantCode(tenantId: string): Promise<string> {
  const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { code: true } });
  return (t?.code ?? 'XX').toUpperCase().slice(0, 4);
}

class SerialNumberService {

  // ── Generate next sequence for tenant + cooType + year ─────────
  private async nextSeq(tenantId: string, cooType: string, year: number): Promise<number> {
    // Upsert counter row; increment atomically
    const counter = await prisma.$transaction(async (tx) => {
      const existing = await tx.certificateCounter.findUnique({
        where: { tenantId_cooType_year: { tenantId, cooType, year } },
      });
      if (existing) {
        return tx.certificateCounter.update({
          where: { tenantId_cooType_year: { tenantId, cooType, year } },
          data:  { lastSeq: { increment: 1 } },
        });
      } else {
        return tx.certificateCounter.create({
          data: { tenantId, cooType, year, lastSeq: 1 },
        });
      }
    });
    return counter.lastSeq;
  }

  // ── Generate certificateNo + serialNo pair ─────────────────────
  async generate(cooType: string, tenantId: string): Promise<{ certificateNo: string; serialNo: string }> {
    const year      = new Date().getFullYear();
    const seq       = await this.nextSeq(tenantId, cooType, year);
    const tenantCode = await getTenantCode(tenantId);
    const typeCode  = COO_TYPE_CODES[cooType] ?? cooType.replace(/_/g, '-');

    const certificateNo = `${tenantCode}-${typeCode}-${year}-${String(seq).padStart(6, '0')}`;
    const serialNo      = `${tenantCode}-${year}-${String(seq).padStart(9, '0')}`;

    return { certificateNo, serialNo };
  }
}

export const serialNumberService = new SerialNumberService();
