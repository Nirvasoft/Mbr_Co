import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';

// ============================================================
// Virus Scan Service — STUB
// Replace body with ClamAV (node-clam) or VirusTotal API integration
// ============================================================

class VirusScanService {

  async scan(documentId: string, _fileBuffer: Buffer): Promise<void> {
    try {
      // STUB: simulate async scan — always marks safe
      // In production: pipe buffer to ClamAV daemon and check result
      logger.info('Virus scan stub invoked (always SAFE)', { documentId });

      await prisma.document.update({
        where: { id: documentId },
        data:  {
          isVirusSafe:    true,
          virusScanAt:    new Date(),
          virusScanResult: { engine: 'stub', result: 'CLEAN', scannedAt: new Date().toISOString() },
        },
      });
    } catch (err) {
      logger.warn('Virus scan stub failed', { documentId, err });
    }
  }
}

export const virusScanService = new VirusScanService();
