import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';

// ============================================================
// RVC Calculation Service
// RVC Build-Down: ((FOB - VNM) / FOB) × 100
// RVC Build-Up:   (OM / FOB) × 100
// ============================================================

export interface RvcInput {
  fobValue:           number;
  nonOriginMaterials: number;   // for BUILD_DOWN
  originMaterials:    number;   // for BUILD_UP
  cifValue?:          number;   // for NET_COST (optional)
}

export interface RvcResult {
  method:          string;
  fobValue:        number;
  nonOrigMaterials:number;
  origMaterials:   number;
  rvcPercentage:   number;
  requiredRvc:     number;
  isPassed:        boolean;
  margin:          number;
  calculationLog:  Record<string, any>;
}

class RvcService {

  // ── Build-Down: RVC = ((FOB - VNM) / FOB) × 100 ─────────────
  calculateBuildDown(input: RvcInput, requiredRvc: number): RvcResult {
    const { fobValue, nonOriginMaterials } = input;
    if (fobValue <= 0) throw Object.assign(new Error('FOB value must be > 0'), { statusCode: 400, code: 'INVALID_FOB' });

    const rvcPct  = ((fobValue - nonOriginMaterials) / fobValue) * 100;
    const isPassed = rvcPct >= requiredRvc;

    return {
      method:          'BUILD_DOWN',
      fobValue,
      nonOrigMaterials: nonOriginMaterials,
      origMaterials:    fobValue - nonOriginMaterials,
      rvcPercentage:    Math.round(rvcPct * 100) / 100,
      requiredRvc,
      isPassed,
      margin:           Math.round((rvcPct - requiredRvc) * 100) / 100,
      calculationLog: {
        formula:       'RVC = ((FOB - VNM) / FOB) × 100',
        fob:           fobValue,
        vnm:           nonOriginMaterials,
        rvcPercentage: rvcPct,
        requiredRvc,
      },
    };
  }

  // ── Build-Up: RVC = (OM / FOB) × 100 ─────────────────────────
  calculateBuildUp(input: RvcInput, requiredRvc: number): RvcResult {
    const { fobValue, originMaterials } = input;
    if (fobValue <= 0) throw Object.assign(new Error('FOB value must be > 0'), { statusCode: 400, code: 'INVALID_FOB' });

    const rvcPct  = (originMaterials / fobValue) * 100;
    const isPassed = rvcPct >= requiredRvc;

    return {
      method:          'BUILD_UP',
      fobValue,
      nonOrigMaterials: fobValue - originMaterials,
      origMaterials:    originMaterials,
      rvcPercentage:    Math.round(rvcPct * 100) / 100,
      requiredRvc,
      isPassed,
      margin:           Math.round((rvcPct - requiredRvc) * 100) / 100,
      calculationLog: {
        formula:       'RVC = (OM / FOB) × 100',
        fob:           fobValue,
        om:            originMaterials,
        rvcPercentage: rvcPct,
        requiredRvc,
      },
    };
  }

  // ── Persist calculation to DB ─────────────────────────────────
  async persist(applicationId: string, itemNo: number, hsCode: string, result: RvcResult) {
    try {
      return await prisma.rvcCalculation.create({
        data: {
          applicationId,
          itemNo,
          hsCode,
          method:          result.method as any,
          fobValue:        result.fobValue.toString() as any,
          nonOrigMaterials:result.nonOrigMaterials.toString() as any,
          origMaterials:   result.origMaterials.toString() as any,
          rvcPercentage:   result.rvcPercentage.toString() as any,
          requiredRvc:     result.requiredRvc.toString() as any,
          isPassed:        result.isPassed,
          calculationLog:  result.calculationLog,
        },
      });
    } catch (err) {
      logger.warn('Failed to persist RVC calculation', { applicationId, itemNo, err });
      return null;
    }
  }

  // ── Get calculations for an application ──────────────────────
  async getByApplication(applicationId: string) {
    return prisma.rvcCalculation.findMany({
      where:   { applicationId },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const rvcService = new RvcService();
