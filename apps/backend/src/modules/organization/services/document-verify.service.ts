import { logger } from '../../../common/utils/logger';
import { OrgDocType } from '@prisma/client';

// ============================================================
// Document Verification Service
//
// Currently runs rule-based local validation.
// Plug in an OCR provider (Textract, Google Vision, etc.) 
// by implementing the extractOcrData method.
// ============================================================

export interface OcrExtractionResult {
  success:        boolean;
  extractedText?: string;
  structuredData?: Record<string, string>;
  confidence?:    number;
  error?:         string;
}

export interface DocumentValidationResult {
  isValid:        boolean;
  errors:         string[];
  warnings:       string[];
  ocrData?:       Record<string, any>;
}

/** Document type → expected MIME types */
const ALLOWED_MIME_TYPES: Record<string, string[]> = {
  BIZREG:      ['application/pdf', 'image/jpeg', 'image/png'],
  ACRA:        ['application/pdf', 'image/jpeg', 'image/png'],
  DICA:        ['application/pdf', 'image/jpeg', 'image/png'],
  MYCO:        ['application/pdf', 'image/jpeg', 'image/png'],
  MOA:         ['application/pdf'],
  AOA:         ['application/pdf'],
  PASSPORT_IC: ['application/pdf', 'image/jpeg', 'image/png'],
  BANKSTATEMENT: ['application/pdf'],
  FINANCIALS:  ['application/pdf'],
  EXPORTLICENCE: ['application/pdf', 'image/jpeg'],
  TAX_COMPLIANCE: ['application/pdf'],
  OTHER:       ['application/pdf', 'image/jpeg', 'image/png', 'application/msword'],
};

/** Max file sizes in bytes per doc type */
const MAX_FILE_SIZES: Record<string, number> = {
  PASSPORT_IC: 5  * 1024 * 1024,  // 5 MB
  default:     15 * 1024 * 1024,  // 15 MB
};

export class DocumentVerifyService {

  /**
   * Validate a document before accepting the upload.
   * Checks MIME type, file size, and checksum format.
   */
  async validateDocument(params: {
    docType:   OrgDocType;
    mimeType:  string;
    sizeBytes: number;
    checksum:  string;
    expiryDate?: Date | null;
  }): Promise<DocumentValidationResult> {
    const errors:   string[] = [];
    const warnings: string[] = [];

    // ---- MIME type check ----
    const allowed = ALLOWED_MIME_TYPES[params.docType] ?? ALLOWED_MIME_TYPES.OTHER;
    if (!allowed.includes(params.mimeType)) {
      errors.push(`Document type ${params.docType} does not accept ${params.mimeType}. Allowed: ${allowed.join(', ')}`);
    }

    // ---- File size check ----
    const maxSize = MAX_FILE_SIZES[params.docType] ?? MAX_FILE_SIZES.default;
    if (params.sizeBytes > maxSize) {
      errors.push(`File size ${(params.sizeBytes / 1024 / 1024).toFixed(1)}MB exceeds maximum ${(maxSize / 1024 / 1024).toFixed(0)}MB for ${params.docType}`);
    }
    if (params.sizeBytes < 1024) {
      errors.push('File appears to be empty or corrupt (< 1KB)');
    }

    // ---- Checksum format check (SHA-256 = 64 hex chars, MD5 = 32) ----
    if (!/^[a-f0-9]{32,64}$/i.test(params.checksum)) {
      warnings.push('Checksum format unrecognised — expected MD5 or SHA-256 hex string');
    }

    // ---- Expiry date checks ----
    if (params.expiryDate) {
      const daysUntilExpiry = (params.expiryDate.getTime() - Date.now()) / (86400 * 1000);
      if (daysUntilExpiry < 0) {
        errors.push(`Document has expired on ${params.expiryDate.toISOString().split('T')[0]}`);
      } else if (daysUntilExpiry < 30) {
        warnings.push(`Document expires in ${Math.round(daysUntilExpiry)} day(s) — consider renewing soon`);
      }
    }

    return { isValid: errors.length === 0, errors, warnings };
  }

  /**
   * Extract OCR data from document.
   * Stub: returns placeholder structure.
   * TODO: integrate AWS Textract / Google Vision / Azure Form Recognizer.
   */
  async extractOcrData(params: {
    fileKey:  string;
    docType:  OrgDocType;
    mimeType: string;
  }): Promise<OcrExtractionResult> {
    if (process.env.OCR_PROVIDER === 'textract') {
      // TODO: call AWS Textract
      // const textract = new TextractClient({ region: process.env.AWS_REGION });
      // const result = await textract.send(new StartDocumentTextDetectionCommand({ ... }));
      logger.warn('OCR_PROVIDER=textract set but not yet implemented — returning stub');
    }

    if (process.env.OCR_PROVIDER === 'vision') {
      // TODO: call Google Vision
      logger.warn('OCR_PROVIDER=vision set but not yet implemented — returning stub');
    }

    // Stub response
    logger.debug('OCR extraction stub called', { fileKey: params.fileKey, docType: params.docType });
    return {
      success:       true,
      extractedText: '[OCR not configured — stub response]',
      structuredData: {
        note: 'Configure OCR_PROVIDER env var to enable: textract | vision | azure',
        docType: params.docType,
        fileKey: params.fileKey,
      },
      confidence: 0,
    };
  }

  /**
   * Full document processing pipeline:
   * validate → extract OCR → return combined result.
   */
  async processDocument(params: {
    docType:   OrgDocType;
    fileKey:   string;
    mimeType:  string;
    sizeBytes: number;
    checksum:  string;
    expiryDate?: Date | null;
  }): Promise<{ validation: DocumentValidationResult; ocr: OcrExtractionResult | null }> {
    const validation = await this.validateDocument(params);

    let ocr: OcrExtractionResult | null = null;
    if (validation.isValid && ['application/pdf', 'image/jpeg', 'image/png'].includes(params.mimeType)) {
      ocr = await this.extractOcrData({
        fileKey:  params.fileKey,
        docType:  params.docType,
        mimeType: params.mimeType,
      });
    }

    return { validation, ocr };
  }
}

export const documentVerifyService = new DocumentVerifyService();
