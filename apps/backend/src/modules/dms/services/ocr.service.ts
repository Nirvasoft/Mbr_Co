import { prisma } from '../../../common/prisma/prisma.service';
import { logger } from '../../../common/utils/logger';
import { auditLog } from '../../../common/audit/audit.logger'; // §17.1 G8

// ============================================================
// OCR Service — STUB
// Replace body with Tesseract.js, Google Cloud Vision, or AWS Textract
// ============================================================

class OcrService {

  async process(documentId: string, _mimeType: string): Promise<void> {
    try {
      // STUB: only PDF/image types would run OCR in production
      // Skip for now — set status to SKIPPED
      logger.info('OCR stub invoked (SKIPPED)', { documentId });

      const doc = await prisma.document.findUnique({
        where:  { id: documentId },
        select: { tenantId: true },
      });

      await prisma.document.update({
        where: { id: documentId },
        data:  {
          ocrStatus:    'SKIPPED',
          ocrText:      null,
          ocrData:      null,
          ocrConfidence:null,
        },
      });

      // §17.1 G8 — audit OCR result so document processing events are traceable
      if (doc?.tenantId) {
        auditLog({ tenantId: doc.tenantId, action: 'DOCUMENT_OCR_RESULT',
          entityType: 'Document', entityId: documentId,
          metadata: { ocrStatus: 'SKIPPED', mimeType: _mimeType } });
      }
    } catch (err) {
      logger.warn('OCR stub failed', { documentId, err });
    }
  }

  // Returns OCR result for a document
  async getResult(documentId: string) {
    const doc = await prisma.document.findUnique({
      where:  { id: documentId },
      select: { ocrStatus: true, ocrText: true, ocrData: true, ocrConfidence: true, updatedAt: true },
    });
    if (!doc) throw Object.assign(new Error('Document not found'), { statusCode: 404, code: 'NOT_FOUND' });

    return {
      documentId,
      ocrStatus:       doc.ocrStatus,
      confidence:      doc.ocrConfidence,
      extractedFields: doc.ocrData,
      rawText:         doc.ocrText,
      pages:           (doc.ocrData as any)?.pages ?? null,  // G3: spec-required field
      processedAt:     doc.updatedAt,
    };
  }
}

export const ocrService = new OcrService();
