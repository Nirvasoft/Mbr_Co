import { z } from 'zod';

// ---- Create Organization ----
export const CreateOrganizationDto = z.object({
  legalName:          z.string().min(2).max(255),
  tradeName:          z.string().max(255).optional(),
  uen:                z.string().max(50).optional(),
  taxId:              z.string().max(50).optional(),
  registrationNumber: z.string().max(100).optional(),
  countryCode:        z.string().length(2).toUpperCase(),
  businessType:       z.string().max(100).optional(),
  industryCode:       z.string().max(20).optional(),
  type:               z.enum(['COMPANY','BRANCH','SUBSIDIARY','INDIVIDUAL']).default('COMPANY'),
  incorporationDate:  z.coerce.date().optional(),
  exportLicenseNo:    z.string().optional(),
  exportLicenseExpiry: z.coerce.date().optional(),
  parentId:           z.string().uuid().optional(),
  address: z.object({
    type:        z.enum(['REGISTERED','MAILING','OPERATIONAL']).default('REGISTERED'),
    line1:       z.string().min(1).max(255),
    line2:       z.string().max(255).optional(),
    city:        z.string().min(1).max(100),
    state:       z.string().max(100).optional(),
    postalCode:  z.string().max(20),
    countryCode: z.string().length(2).toUpperCase(),
  }).optional(),
  contactPerson: z.object({
    salutation:  z.string().optional(),
    firstName:   z.string().min(1).max(100),
    lastName:    z.string().min(1).max(100),
    designation: z.string().max(100).optional(),
    email:       z.string().email(),
    phone:       z.string().max(30).optional(),
    mobile:      z.string().max(30).optional(),
    isPrimary:   z.boolean().default(true),
  }).optional(),
});
export type CreateOrganizationDto = z.infer<typeof CreateOrganizationDto>;

// ---- Update Organization ----
export const UpdateOrganizationDto = z.object({
  legalName:          z.string().min(2).max(255).optional(),
  tradeName:          z.string().max(255).optional(),
  uen:                z.string().max(50).optional(),
  taxId:              z.string().max(50).optional(),
  registrationNumber: z.string().max(100).optional(),
  businessType:       z.string().max(100).optional(),
  industryCode:       z.string().max(20).optional(),
  incorporationDate:  z.coerce.date().optional(),
  exportLicenseNo:    z.string().optional(),
  exportLicenseExpiry: z.coerce.date().optional(),
});
export type UpdateOrganizationDto = z.infer<typeof UpdateOrganizationDto>;

// ---- Org List Filters ----
export const OrgFilterDto = z.object({
  search:    z.string().optional(),
  status:    z.enum(['PENDING_KYC','ACTIVE','SUSPENDED','BLACKLISTED','DISSOLVED']).optional(),
  riskLevel: z.enum(['LOW','MEDIUM','HIGH','CRITICAL']).optional(),
  countryCode: z.string().length(2).optional(),
  page:      z.coerce.number().int().min(1).default(1),
  limit:     z.coerce.number().int().min(1).max(100).default(20),
  sortBy:    z.enum(['createdAt','legalName','status','riskScore','riskLevel']).default('createdAt'),
  order:     z.enum(['asc','desc']).default('desc'),
});
export type OrgFilterDto = z.infer<typeof OrgFilterDto>;

// ---- KYC Submit ----
export const KycDocumentDto = z.object({
  docType:   z.enum(['BIZREG','ACRA','MOA','AOA','PASSPORT_IC','BANKSTATEMENT','FINANCIALS','EXPORTLICENCE','DICA','MYCO','TAX_COMPLIANCE','OTHER']),
  name:      z.string().min(1).max(255),
  fileKey:   z.string().min(1),
  mimeType:  z.string().min(1),
  sizeBytes: z.number().int().positive(),
  checksum:  z.string().min(1),
  expiryDate: z.coerce.date().optional(),
});
export const KycSubmitDto = z.object({
  documents: z.array(KycDocumentDto).min(1),
});
export type KycSubmitDto = z.infer<typeof KycSubmitDto>;

export const KycReviewDto = z.object({
  notes:       z.string().optional(),
  nextReviewAt: z.coerce.date().optional(),
});
export type KycReviewDto = z.infer<typeof KycReviewDto>;

// ---- Contact Person ----
export const AddContactDto = z.object({
  salutation:  z.string().optional(),
  firstName:   z.string().min(1).max(100),
  lastName:    z.string().min(1).max(100),
  designation: z.string().max(100).optional(),
  email:       z.string().email(),
  phone:       z.string().max(30).optional(),
  mobile:      z.string().max(30).optional(),
  isPrimary:   z.boolean().default(false),
});
export type AddContactDto = z.infer<typeof AddContactDto>;
export const UpdateContactDto = AddContactDto.partial();
export type UpdateContactDto = z.infer<typeof UpdateContactDto>;

// ---- Signatory ----
export const AddSignatoryDto = z.object({
  firstName:      z.string().min(1).max(100),
  lastName:       z.string().min(1).max(100),
  designation:    z.string().min(1).max(100),
  email:          z.string().email(),
  nric:           z.string().max(20).optional(),
  passportNo:     z.string().max(30).optional(),
  authorizedFrom: z.coerce.date().optional(),
  authorizedTo:   z.coerce.date().optional(),
  certificateDn:  z.string().optional(),
  userId:         z.string().uuid().optional(),
});
export type AddSignatoryDto = z.infer<typeof AddSignatoryDto>;
export const UpdateSignatoryDto = AddSignatoryDto.partial();
export type UpdateSignatoryDto = z.infer<typeof UpdateSignatoryDto>;

// ---- Watchlist ----
export const AddWatchlistDto = z.object({
  type:      z.enum(['BLACKLIST','WATCHLIST','SANCTIONS']),
  reason:    z.string().min(1).max(500),
  source:    z.string().min(1).max(100),
  expiresAt: z.coerce.date().optional(),
});
export type AddWatchlistDto = z.infer<typeof AddWatchlistDto>;

// ---- Org Member ----
export const AddOrgMemberDto = z.object({
  userId:  z.string().uuid(),
  orgRole: z.enum(['ORG_OWNER','ORG_ADMIN','ORG_MEMBER','ORG_VIEWER']).default('ORG_MEMBER'),
});
export type AddOrgMemberDto = z.infer<typeof AddOrgMemberDto>;

// ---- Suspend / Blacklist ----
export const StatusChangeDto = z.object({
  reason: z.string().min(1).max(500),
});
export type StatusChangeDto = z.infer<typeof StatusChangeDto>;
