import { z } from 'zod';
import { CooType } from '@prisma/client';

// ── Form Template DTOs ────────────────────────────────────────

export const TemplateFilterDto = z.object({
  cooType:  z.nativeEnum(CooType).optional(),
  status:   z.enum(['DRAFT', 'PUBLISHED', 'DEPRECATED']).optional(),
  language: z.string().default('en'),
  page:     z.coerce.number().int().min(1).default(1),
  limit:    z.coerce.number().int().min(1).max(100).default(20),
});
export type TemplateFilterDto = z.infer<typeof TemplateFilterDto>;

export const CreateFormTemplateDto = z.object({
  code:            z.string().min(2).max(50).toUpperCase(),
  cooType:         z.nativeEnum(CooType),
  name:            z.string().min(2).max(200),
  description:     z.string().max(500).optional(),
  schema:          z.record(z.any()),          // Full JSON schema (sections array)
  uiSchema:        z.record(z.any()).default({}),
  defaultValues:   z.record(z.any()).optional(),
  validationRules: z.array(z.record(z.any())).default([]),
  i18nKeys:        z.record(z.any()).optional(),
  isDefault:       z.boolean().default(false),
});
export type CreateFormTemplateDto = z.infer<typeof CreateFormTemplateDto>;

export const UpdateFormTemplateDto = CreateFormTemplateDto.partial();
export type UpdateFormTemplateDto = z.infer<typeof UpdateFormTemplateDto>;

export const PublishTemplateDto = z.object({
  changeNote: z.string().max(500).optional(),
});
export type PublishTemplateDto = z.infer<typeof PublishTemplateDto>;
