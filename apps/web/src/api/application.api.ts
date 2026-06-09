import { apiClient as api } from './auth.api';

// ── Types ──────────────────────────────────────────────────────

export type CooType = 'FORM_D' | 'FORM_E' | 'FORM_AK' | 'RCEP_COO' | 'NON_PREFERENTIAL' | 'CHAMBER_CERT' | 'BACK_TO_BACK' | 'MOVEMENT_CERT';
export type FormStatus = 'DRAFT' | 'PUBLISHED' | 'DEPRECATED';
export type CooStatus = 'DRAFT' | 'SUBMITTED' | 'PENDING_DOCS' | 'UNDER_REVIEW' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'REWORK_REQUIRED' | 'ISSUED' | 'CANCELLED' | 'REVOKED' | 'AMENDED';
export type FieldType = 'TEXT' | 'TEXTAREA' | 'NUMBER' | 'EMAIL' | 'PHONE' | 'DATE' | 'DATETIME' | 'DROPDOWN' | 'MULTI_SELECT' | 'RADIO' | 'CHECKBOX' | 'FILE_UPLOAD' | 'TABLE_GRID' | 'HS_CODE_SELECTOR' | 'ADDRESS_BLOCK' | 'COUNTRY_SELECTOR' | 'CURRENCY' | 'DECLARATION' | 'SIGNATURE' | 'STATIC_TEXT' | 'DIVIDER';
export type CooAppPriority = 'NORMAL' | 'URGENT' | 'EXPRESS';

export interface FormTemplateField {
  key:             string;
  type:            FieldType;
  label:           string | Record<string, string>;
  placeholder?:    string | Record<string, string>;
  helpText?:       string | Record<string, string>;
  required?:       boolean;
  isReadOnly?:     boolean;
  isHidden?:       boolean;
  defaultValue?:   any;
  options?:        { value: string; label: string }[] | string;
  validation?:     Record<string, any>;
  conditionalLogic?: any[];
  gridConfig?:     { minRows: number; maxRows: number; columns: GridColumn[] };
  fileConfig?:     { allowedTypes: string[]; maxSizeMb: number };
  autoFill?:       string;
  content?:        Record<string, string>;
  signatorySource?: string;
}

export interface GridColumn {
  key:      string;
  label:    string;
  type:     FieldType;
  width?:   number;
  required?: boolean;
  options?: any;
}

export interface FormSection {
  id:     string;
  title:  string | Record<string, string>;
  order:  number;
  fields: FormTemplateField[];
}

export interface FormSchema {
  sections:         FormSection[];
  conditionalLogic: ConditionalRule[];
  validationRules:  ValidationRule[];
}

export interface ConditionalRule {
  id:      string;
  trigger: { field: string; operator: string; value: any };
  actions: { type: string; targets: string[] }[];
}

export interface ValidationRule {
  id:        string;
  type:      string;
  message:   string;
  rule:      string;
}

export interface FormTemplate {
  id:              string;
  code:            string;
  cooType:         CooType;
  name:            string;
  description?:    string;
  version:         number;
  status:          FormStatus;
  publishedAt?:    string;
  isDefault:       boolean;
  schema:          FormSchema;
  uiSchema:        Record<string, any>;
  validationRules: ValidationRule[];
  fieldCount?:     number;
  supportedLanguages: string[];
}

export interface CooApplication {
  id:            string;
  applicationNo: string;
  cooType:       CooType;
  status:        CooStatus;
  priority:      CooAppPriority;
  orgId:         string;
  membershipId?: string;
  formData:      Record<string, any>;
  draftData?:    Record<string, any>;
  draftSavedAt?: string;
  submittedAt?:  string;
  createdAt:     string;
  updatedAt:     string;
  organization:  { id: string; legalName: string; uen: string };
  membership?:   { id: string; memberNo: string; status: string; tier: { id: string; name: string; code: string } };  // P1-5
  template:      { id: string; code: string; name: string; cooType: CooType; schema?: FormSchema; fields?: FormTemplateField[] };
  documents?:    ApplicationDocument[];
  workflowSteps?: { id: string; stepCode: string; stepName: string; status: string; notes?: string; createdAt: string }[];
  certificate?:  CooCertificate;
}

export interface ApplicationDocument {
  id:           string;
  docType:      string;
  fileKey:      string;
  fileName:     string;
  fileSize?:    number;
  mimeType?:    string;
  uploadedAt:   string;
}

export interface CooCertificate {
  id:            string;
  certificateNo: string;
  issuedAt:      string;
  fileKey?:      string;
  qrCode?:       string;
  isRevoked:     boolean;
}

export interface HsCode {
  code:        string;
  description: string;
  chapter:     string;
  section:     string;
  unit?:       string;
}

export interface ValidationResult {
  isValid:  boolean;
  errors:   { field: string; message: string }[];
  warnings: { field: string; message: string }[];
}

// ── API client ─────────────────────────────────────────────────

export const formTemplateApi = {
  list:       (params?: Record<string, any>) => api.get<{ status: string; data: FormTemplate[]; meta: any }>('/form-templates', { params }),
  getById:    (id: string, lang = 'en')       => api.get<{ status: string; data: FormTemplate }>(`/form-templates/${id}`, { params: { lang } }),
  getVersions:(id: string)                    => api.get<{ status: string; data: any[] }>(`/form-templates/${id}/versions`),
  create:     (data: any)                     => api.post<{ status: string; data: FormTemplate }>('/form-templates', data),
  update:     (id: string, data: any)         => api.patch<{ status: string; data: FormTemplate }>(`/form-templates/${id}`, data),
  publish:    (id: string, data?: any)        => api.post<{ status: string; data: FormTemplate }>(`/form-templates/${id}/publish`, data ?? {}),
  newVersion: (id: string)                    => api.post<{ status: string; data: FormTemplate }>(`/form-templates/${id}/new-version`),
  deprecate:  (id: string)                    => api.delete<{ status: string; data: FormTemplate }>(`/form-templates/${id}`),
};

export const hsCodeApi = {
  search:    (q: string, limit = 20) => api.get<{ status: string; data: HsCode[] }>('/form-templates/hs-codes/search', { params: { q, limit } }),
  getByCode: (code: string)           => api.get<{ status: string; data: HsCode }>(`/form-templates/hs-codes/${code}`),
  chapters:  ()                       => api.get<{ status: string; data: any[] }>('/form-templates/hs-codes/chapters'),
};

export const applicationApi = {
  list:         (params?: Record<string, any>)              => api.get<{ status: string; data: CooApplication[]; meta: any }>('/applications', { params }),
  getById:      (id: string)                                => api.get<{ status: string; data: CooApplication }>(`/applications/${id}`),
  create:       (data: any)                                 => api.post<{ status: string; data: any }>('/applications', data),
  update:       (id: string, data: any)                     => api.put<{ status: string; data: any }>(`/applications/${id}`, data),
  submit:       (id: string, data: any)                     => api.post<{ status: string; data: any }>(`/applications/${id}/submit`, data),
  saveDraft:    (id: string, draftData: Record<string, any>)=> api.post<{ status: string; data: any }>(`/applications/${id}/draft`, draftData),
  cancel:       (id: string, reason: string)                => api.post<{ status: string; data: any }>(`/applications/${id}/cancel`, { reason }),
  validate:     (templateId: string, formData: any)         => api.post<{ status: string; data: ValidationResult }>('/applications/validate', { templateId, formData }),
};
