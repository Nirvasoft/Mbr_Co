import { z } from 'zod';
import { CooType, CooAppPriority } from '@prisma/client';

// ── Application DTOs ─────────────────────────────────────────

export const CreateApplicationDto = z.object({
  orgId:      z.string().uuid(),
  templateId: z.string().uuid(),
  cooType:    z.nativeEnum(CooType),
  action:     z.enum(['SAVE_DRAFT', 'SUBMIT']).default('SAVE_DRAFT'),
  formData:   z.record(z.any()).default({}),
  priority:   z.nativeEnum(CooAppPriority).default('NORMAL'),
});
export type CreateApplicationDto = z.infer<typeof CreateApplicationDto>;

export const UpdateApplicationDto = z.object({
  action:   z.enum(['SAVE_DRAFT', 'SUBMIT']).default('SAVE_DRAFT'),
  formData: z.record(z.any()),
  priority: z.nativeEnum(CooAppPriority).optional(),
});
export type UpdateApplicationDto = z.infer<typeof UpdateApplicationDto>;

export const SubmitApplicationDto = z.object({
  formData:            z.record(z.any()),
  declarationAccepted: z.boolean().refine(v => v === true, { message: 'Declaration must be accepted' }),
  signatoryId:         z.string().uuid().optional(),
  priority:            z.nativeEnum(CooAppPriority).default('NORMAL'),
  documents: z.array(z.object({
    type:    z.string(),
    fileKey: z.string(),
  })).default([]),
});
export type SubmitApplicationDto = z.infer<typeof SubmitApplicationDto>;

export const ApplicationFilterDto = z.object({
  orgId:    z.string().uuid().optional(),
  status:   z.string().optional(),
  cooType:  z.nativeEnum(CooType).optional(),
  search:   z.string().optional(),
  page:     z.coerce.number().int().min(1).default(1),
  limit:    z.coerce.number().int().min(1).max(100).default(20),
});
export type ApplicationFilterDto = z.infer<typeof ApplicationFilterDto>;

export const UploadDocumentDto = z.object({
  docType: z.enum(['INVOICE', 'PACKING_LIST', 'BILL_OF_LADING', 'CERTIFICATE_OF_ANALYSIS', 'OTHER']),
});
export type UploadDocumentDto = z.infer<typeof UploadDocumentDto>;
