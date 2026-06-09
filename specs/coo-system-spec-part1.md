# COO / eCO Issuance System — Product Development Specification
## Part 1: Authentication, Organization, Membership & Dynamic Form Engine

**Tech Stack:** Node.js (Express/Fastify) · React · PostgreSQL · Prisma ORM · Flutter (mobile)  
**Architecture:** Multi-tenant, BPMN-driven, event-sourced  
**Version:** 1.0 | Phase-by-Phase Delivery

---

## Table of Contents
1. [Phase Overview](#phase-overview)
2. [Module A — Authentication & Identity](#module-a)
3. [Module B — Organization / Exporter Management](#module-b)
4. [Module C — Membership Management](#module-c)
5. [Module 3 — Dynamic COO Form Engine](#module-3)

---

## Phase Overview

| Phase | Modules | Duration (est.) | Priority |
|-------|---------|-----------------|----------|
| **Phase 1 — Foundation** | Auth, Org/Exporter, Membership | 12 weeks | Critical |
| **Phase 2 — Core Issuance** | COO Form Engine, Workflow, Rules Engine | 14 weeks | Critical |
| **Phase 3 — Document & Certificate** | DMS, Cert Generation, Digital Signature | 10 weeks | High |
| **Phase 4 — Payments & Comms** | Payment, Notifications, Public Portal | 8 weeks | High |
| **Phase 5 — Admin & Reporting** | Admin Portal, Reporting, Audit | 6 weeks | Medium |
| **Phase 6 — Integration & Mobile** | Integration Layer, Mobile App, Multi-tenant | 10 weeks | Medium |

---

## Module A — Authentication & Identity {#module-a}

### Phase 1

---

### A.1 DB Schema (PostgreSQL / Prisma)

```prisma
// schema.prisma (Auth section)

model Tenant {
  id          String   @id @default(uuid())
  code        String   @unique
  name        String
  domain      String?  @unique
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  users       User[]
  organizations Organization[]
  sessions    UserSession[]
  auditLogs   AuditLog[]
}

model User {
  id              String    @id @default(uuid())
  tenantId        String
  email           String
  phone           String?
  passwordHash    String?
  firstName       String
  lastName        String
  displayName     String?
  avatarUrl       String?
  isActive        Boolean   @default(true)
  isEmailVerified Boolean   @default(false)
  isPhoneVerified Boolean   @default(false)
  mfaEnabled      Boolean   @default(false)
  mfaSecret       String?
  mfaMethod       MfaMethod @default(TOTP)
  failedLoginCount Int      @default(0)
  lockedUntil     DateTime?
  lastLoginAt     DateTime?
  lastLoginIp     String?
  passwordChangedAt DateTime?
  mustChangePassword Boolean @default(false)
  ssoProvider     String?
  ssoSubject      String?
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  tenant          Tenant    @relation(fields: [tenantId], references: [id])
  sessions        UserSession[]
  roles           UserRole[]
  mfaTokens       MfaToken[]
  devices         UserDevice[]
  apiKeys         ApiKey[]
  organizations   OrganizationUser[]
  auditLogs       AuditLog[]
  passwordHistory PasswordHistory[]

  @@unique([tenantId, email])
  @@index([email])
  @@index([tenantId])
}

model UserSession {
  id           String    @id @default(uuid())
  userId       String
  tenantId     String
  tokenHash    String    @unique
  refreshTokenHash String? @unique
  deviceId     String?
  ipAddress    String
  userAgent    String?
  geoLocation  Json?
  isActive     Boolean   @default(true)
  expiresAt    DateTime
  refreshExpiresAt DateTime?
  createdAt    DateTime  @default(now())
  lastActivityAt DateTime @default(now())
  revokedAt    DateTime?
  revokedReason String?

  user         User      @relation(fields: [userId], references: [id])
  tenant       Tenant    @relation(fields: [tenantId], references: [id])
  device       UserDevice? @relation(fields: [deviceId], references: [id])

  @@index([tokenHash])
  @@index([userId])
}

model UserDevice {
  id           String    @id @default(uuid())
  userId       String
  deviceFingerprint String
  deviceName   String?
  deviceType   DeviceType
  osName       String?
  osVersion    String?
  browserName  String?
  browserVersion String?
  ipAddress    String
  isTrusted    Boolean   @default(false)
  trustedAt    DateTime?
  lastSeenAt   DateTime  @default(now())
  createdAt    DateTime  @default(now())

  user         User      @relation(fields: [userId], references: [id])
  sessions     UserSession[]

  @@unique([userId, deviceFingerprint])
}

model MfaToken {
  id        String    @id @default(uuid())
  userId    String
  code      String
  type      OtpType
  purpose   OtpPurpose
  isUsed    Boolean   @default(false)
  expiresAt DateTime
  createdAt DateTime  @default(now())
  usedAt    DateTime?
  ipAddress String?

  user      User      @relation(fields: [userId], references: [id])

  @@index([userId, code])
}

model PasswordHistory {
  id           String   @id @default(uuid())
  userId       String
  passwordHash String
  createdAt    DateTime @default(now())

  user         User     @relation(fields: [userId], references: [id])
}

model ApiKey {
  id          String    @id @default(uuid())
  userId      String?
  tenantId    String
  name        String
  keyHash     String    @unique
  keyPrefix   String
  scopes      String[]
  isActive    Boolean   @default(true)
  expiresAt   DateTime?
  lastUsedAt  DateTime?
  createdAt   DateTime  @default(now())
  revokedAt   DateTime?
  ipWhitelist String[]

  user        User?     @relation(fields: [userId], references: [id])
}

model OAuthClient {
  id           String   @id @default(uuid())
  tenantId     String
  clientId     String   @unique
  clientSecret String
  name         String
  redirectUris String[]
  scopes       String[]
  grantTypes   String[]
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
}

enum MfaMethod { TOTP SMS EMAIL WEBAUTHN }
enum DeviceType { DESKTOP MOBILE TABLET API }
enum OtpType { NUMERIC ALPHANUMERIC }
enum OtpPurpose { LOGIN MFA_ENROLL PASSWORD_RESET EMAIL_VERIFY PHONE_VERIFY }
```

---

### A.2 API Contract (OpenAPI-style)

#### POST /api/v1/auth/login

**Request:**
```json
{
  "email": "john@exporter.com",
  "password": "SecureP@ss1!",
  "captchaToken": "hCaptchaTokenHere",
  "deviceFingerprint": "abc123fingerprint",
  "rememberDevice": false
}
```

**Response 200 (no MFA):**
```json
{
  "status": "success",
  "data": {
    "accessToken": "eyJhbGci...",
    "refreshToken": "rt_abc...",
    "expiresIn": 900,
    "tokenType": "Bearer",
    "user": {
      "id": "uuid",
      "email": "john@exporter.com",
      "firstName": "John",
      "lastName": "Doe",
      "mfaEnabled": false,
      "roles": ["EXPORTER"]
    }
  }
}
```

**Response 200 (MFA required):**
```json
{
  "status": "mfa_required",
  "data": {
    "mfaToken": "temp_mfa_token_uuid",
    "mfaMethod": "TOTP",
    "maskedPhone": "+65****7890",
    "expiresIn": 300
  }
}
```

**Response 401:**
```json
{
  "status": "error",
  "code": "INVALID_CREDENTIALS",
  "message": "Invalid email or password",
  "data": { "remainingAttempts": 3 }
}
```

**Response 423:**
```json
{
  "status": "error",
  "code": "ACCOUNT_LOCKED",
  "message": "Account locked. Try again after 30 minutes.",
  "data": { "lockedUntil": "2024-01-15T10:30:00Z" }
}
```

---

#### POST /api/v1/auth/mfa/verify

**Request:**
```json
{
  "mfaToken": "temp_mfa_token_uuid",
  "code": "123456",
  "deviceFingerprint": "abc123fingerprint",
  "trustDevice": true
}
```

**Response 200:**
```json
{
  "status": "success",
  "data": {
    "accessToken": "eyJhbGci...",
    "refreshToken": "rt_abc...",
    "expiresIn": 900
  }
}
```

---

#### POST /api/v1/auth/refresh
**Request:**
```json
{ "refreshToken": "rt_abc..." }
```

---

#### POST /api/v1/auth/logout
**Headers:** `Authorization: Bearer <token>`
```json
{ "allDevices": false }
```

---

#### GET /api/v1/auth/sso/providers

**Response 200:**
```json
{
  "providers": [
    { "id": "google", "name": "Google", "iconUrl": "...", "enabled": true },
    { "id": "microsoft", "name": "Microsoft Entra", "iconUrl": "...", "enabled": true }
  ]
}
```

---

#### GET /api/v1/auth/sso/:provider/redirect
Redirects to OAuth provider authorization URL.

---

#### POST /api/v1/auth/sso/:provider/callback
Handles OAuth callback, returns same token response as login.

---

### A.3 Server-side Architecture

```
src/
├── modules/
│   └── auth/
│       ├── auth.controller.ts       # Route handlers
│       ├── auth.service.ts          # Business logic orchestration
│       ├── auth.module.ts           # Module registration
│       ├── strategies/
│       │   ├── local.strategy.ts    # Username/password
│       │   ├── jwt.strategy.ts      # JWT validation
│       │   ├── oauth.strategy.ts    # Google/Microsoft OIDC
│       │   └── apikey.strategy.ts   # API key authentication
│       ├── services/
│       │   ├── token.service.ts     # JWT/refresh token mgmt
│       │   ├── mfa.service.ts       # TOTP/SMS/Email OTP
│       │   ├── session.service.ts   # Session lifecycle
│       │   ├── device.service.ts    # Device fingerprinting
│       │   ├── password.service.ts  # Hashing, policy, history
│       │   └── captcha.service.ts   # hCaptcha/reCAPTCHA
│       ├── dto/
│       │   ├── login.dto.ts
│       │   ├── mfa-verify.dto.ts
│       │   └── refresh-token.dto.ts
│       ├── guards/
│       │   ├── jwt-auth.guard.ts
│       │   ├── roles.guard.ts
│       │   └── tenant.guard.ts
│       └── decorators/
│           ├── current-user.decorator.ts
│           └── public.decorator.ts
```

---

### A.4 Business Logic & Validation Rules

**Password Policy:**
```typescript
const PASSWORD_POLICY = {
  minLength: 12,
  maxLength: 128,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: true,
  specialChars: '!@#$%^&*()_+-=[]{}|;:,.<>?',
  preventCommonPasswords: true,
  preventPersonalInfo: true,      // email, name in password
  historyCount: 12,               // Cannot reuse last 12 passwords
  maxAgeDays: 90,
  minAgeDays: 1,                  // Cannot change again within 1 day
  lockoutAttempts: 5,
  lockoutDurationMinutes: 30,
};
```

**Session Management Rules:**
- Access token TTL: 15 minutes
- Refresh token TTL: 7 days (30 days if "remember device")
- Maximum concurrent sessions per user: 5
- Session invalidated on: password change, role change, manual logout, security event
- Idle session timeout: 30 minutes
- Absolute session timeout: 8 hours

**MFA Rules:**
- TOTP window: ±30 seconds (1 step before/after)
- SMS/Email OTP: 6 digits, 5 minutes TTL
- Maximum OTP attempts: 3 before lockout
- OTP rate limit: 3 requests per 10 minutes per user

**Rate Limiting:**
```typescript
const RATE_LIMITS = {
  login: { points: 5, duration: 300 },          // 5 attempts / 5 min per IP
  loginPerUser: { points: 10, duration: 900 },   // 10 attempts / 15 min per user
  otpSend: { points: 3, duration: 600 },
  passwordReset: { points: 3, duration: 3600 },
  apiKey: { points: 1000, duration: 60 },         // 1000 req/min per key
};
```

---

### A.5 UI Screens & Component Breakdown

**Screen: Login Page**
```
Components:
├── LoginPage (page)
│   ├── BrandHeader
│   │   ├── TenantLogo
│   │   └── AppTitle
│   ├── LoginForm
│   │   ├── EmailInput (with validation)
│   │   ├── PasswordInput (toggle visibility)
│   │   ├── RememberMeCheckbox
│   │   ├── CaptchaWidget (hCaptcha)
│   │   ├── LoginButton (loading state)
│   │   └── ForgotPasswordLink
│   ├── SsoDivider
│   ├── SsoProviderButtons
│   │   ├── GoogleSsoButton
│   │   └── MicrosoftSsoButton
│   └── FooterLinks
│       ├── PrivacyPolicyLink
│       └── SupportLink

State:
- email: string
- password: string
- isLoading: boolean
- captchaToken: string | null
- errors: Record<string, string>
```

**Screen: MFA Verification**
```
Components:
├── MfaVerifyPage
│   ├── MfaMethodSelector (if multiple methods)
│   ├── OtpInput (6-digit code boxes)
│   ├── ResendCodeButton (with countdown timer)
│   ├── TrustDeviceCheckbox
│   └── SubmitButton

State:
- otpCode: string[6]
- resendCountdown: number
- isTrustedDevice: boolean
- selectedMethod: MfaMethod
```

**Screen: Device Management**
```
Components:
├── DeviceManagementPage
│   ├── PageHeader
│   ├── DeviceList
│   │   └── DeviceCard (per device)
│   │       ├── DeviceIcon
│   │       ├── DeviceInfo (name, OS, browser)
│   │       ├── LastSeenBadge
│   │       ├── TrustedBadge
│   │       └── RevokeButton
│   └── CurrentSessionBadge
```

**State Management (Zustand):**
```typescript
interface AuthStore {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  login: (credentials: LoginDto) => Promise<void>;
  logout: (allDevices?: boolean) => Promise<void>;
  refreshToken: () => Promise<void>;
  verifyMfa: (code: string, trustDevice: boolean) => Promise<void>;
  clearAuth: () => void;
}
```

---

## Module B — Organization / Exporter Management {#module-b}

### Phase 1

---

### B.1 DB Schema

```prisma
model Organization {
  id              String    @id @default(uuid())
  tenantId        String
  parentId        String?   // For branches
  type            OrgType   @default(COMPANY)
  registrationNumber String?
  uen             String?   // Unique Entity Number
  taxId           String?
  legalName       String
  tradeName       String?
  countryCode     String
  incorporationDate DateTime?
  businessType    String?
  industryCode    String?   // SSIC/ISIC code
  status          OrgStatus @default(PENDING_KYC)
  riskScore       Float?    @default(0)
  riskLevel       RiskLevel @default(LOW)
  isBlacklisted   Boolean   @default(false)
  blacklistReason String?
  blacklistedAt   DateTime?
  exportLicenseNo String?
  exportLicenseExpiry DateTime?
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt
  deletedAt       DateTime?

  tenant          Tenant    @relation(fields: [tenantId], references: [id])
  parent          Organization? @relation("BranchTree", fields: [parentId], references: [id])
  branches        Organization[] @relation("BranchTree")
  users           OrganizationUser[]
  addresses       OrgAddress[]
  contactPersons  ContactPerson[]
  signatories     AuthorizedSignatory[]
  documents       OrgDocument[]
  kycRecords      KycRecord[]
  memberships     Membership[]
  cooApplications CooApplication[]
  watchlistEntries WatchlistEntry[]

  @@index([tenantId, uen])
  @@index([tenantId, registrationNumber])
}

model OrgAddress {
  id           String      @id @default(uuid())
  orgId        String
  type         AddressType @default(REGISTERED)
  line1        String
  line2        String?
  city         String
  state        String?
  postalCode   String
  countryCode  String
  isPrimary    Boolean     @default(false)
  createdAt    DateTime    @default(now())
  updatedAt    DateTime    @updatedAt

  organization Organization  @relation(fields: [orgId], references: [id])
}

model ContactPerson {
  id           String    @id @default(uuid())
  orgId        String
  salutation   String?
  firstName    String
  lastName     String
  designation  String?
  email        String
  phone        String?
  mobile       String?
  isPrimary    Boolean   @default(false)
  isActive     Boolean   @default(true)
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  organization Organization @relation(fields: [orgId], references: [id])
}

model AuthorizedSignatory {
  id           String    @id @default(uuid())
  orgId        String
  userId       String?
  firstName    String
  lastName     String
  designation  String
  email        String
  nric         String?
  passportNo   String?
  signatureUrl String?
  isActive     Boolean   @default(true)
  authorizedFrom DateTime?
  authorizedTo   DateTime?
  certificateDn  String?  // PKI certificate DN
  createdAt    DateTime  @default(now())

  organization Organization @relation(fields: [orgId], references: [id])
}

model OrgDocument {
  id           String      @id @default(uuid())
  orgId        String
  type         OrgDocType
  name         String
  fileKey      String      // S3/MinIO key
  mimeType     String
  sizeBytes    Int
  checksum     String
  isVerified   Boolean     @default(false)
  verifiedAt   DateTime?
  verifiedBy   String?
  expiryDate   DateTime?
  ocrData      Json?
  version      Int         @default(1)
  replacedById String?
  uploadedBy   String
  createdAt    DateTime    @default(now())

  organization Organization @relation(fields: [orgId], references: [id])
}

model KycRecord {
  id           String    @id @default(uuid())
  orgId        String
  status       KycStatus @default(PENDING)
  level        Int       @default(1)    // 1=basic, 2=enhanced, 3=full
  reviewedBy   String?
  reviewedAt   DateTime?
  notes        String?
  nextReviewAt DateTime?
  externalRef  String?   // external KYC provider ref
  screeningResult Json?
  amlResult    Json?
  riskAssessment Json?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  organization Organization @relation(fields: [orgId], references: [id])
}

model WatchlistEntry {
  id           String    @id @default(uuid())
  orgId        String?
  userId       String?
  type         WatchlistType
  reason       String
  source       String
  addedBy      String
  isActive     Boolean   @default(true)
  expiresAt    DateTime?
  createdAt    DateTime  @default(now())

  organization Organization? @relation(fields: [orgId], references: [id])
}

model OrganizationUser {
  id       String   @id @default(uuid())
  userId   String
  orgId    String
  roleId   String
  isOwner  Boolean  @default(false)
  joinedAt DateTime @default(now())

  user     User         @relation(fields: [userId], references: [id])
  organization Organization @relation(fields: [orgId], references: [id])

  @@unique([userId, orgId])
}

enum OrgType    { COMPANY BRANCH SUBSIDIARY INDIVIDUAL }
enum OrgStatus  { PENDING_KYC ACTIVE SUSPENDED BLACKLISTED DISSOLVED }
enum RiskLevel  { LOW MEDIUM HIGH CRITICAL }
enum AddressType { REGISTERED MAILING OPERATIONAL }
enum OrgDocType { BIZREG ACRA MOA AOA PASSPORT_IC BANKSTATEMENT FINANCIALS EXPORTLICENCE OTHER }
enum KycStatus  { PENDING IN_REVIEW APPROVED REJECTED EXPIRED }
enum WatchlistType { BLACKLIST WATCHLIST SANCTIONS }
```

---

### B.2 API Contract

#### POST /api/v1/organizations

**Request:**
```json
{
  "legalName": "ABC Trading Pte Ltd",
  "tradeName": "ABC Global",
  "uen": "201234567A",
  "taxId": "S1234567Z",
  "countryCode": "SG",
  "businessType": "TRADING",
  "industryCode": "46900",
  "registrationNumber": "202312345A",
  "incorporationDate": "2020-01-15",
  "address": {
    "line1": "10 Anson Road",
    "line2": "#05-01",
    "city": "Singapore",
    "postalCode": "079903",
    "countryCode": "SG",
    "type": "REGISTERED"
  },
  "contactPerson": {
    "firstName": "John",
    "lastName": "Tan",
    "email": "john@abctrading.com",
    "phone": "+6512345678",
    "designation": "Director",
    "isPrimary": true
  }
}
```

**Response 201:**
```json
{
  "status": "success",
  "data": {
    "id": "org-uuid",
    "legalName": "ABC Trading Pte Ltd",
    "uen": "201234567A",
    "status": "PENDING_KYC",
    "riskLevel": "LOW",
    "createdAt": "2024-01-15T08:00:00Z",
    "kycRequirements": [
      { "type": "BIZREG", "required": true, "description": "Business Registration Certificate" },
      { "type": "MOA", "required": true, "description": "Memorandum of Association" }
    ]
  }
}
```

---

#### GET /api/v1/organizations/:id/risk-score

**Response 200:**
```json
{
  "data": {
    "orgId": "org-uuid",
    "riskScore": 23.5,
    "riskLevel": "LOW",
    "factors": [
      { "factor": "COUNTRY_RISK", "score": 5, "weight": 0.2, "detail": "Low risk country (SG)" },
      { "factor": "BUSINESS_AGE", "score": 8, "weight": 0.15, "detail": "4 years in operation" },
      { "factor": "KYC_COMPLETENESS", "score": 95, "weight": 0.3, "detail": "All documents verified" },
      { "factor": "TRANSACTION_HISTORY", "score": 90, "weight": 0.25, "detail": "48 successful COO applications" },
      { "factor": "SANCTIONS_SCREENING", "score": 100, "weight": 0.1, "detail": "No matches found" }
    ],
    "lastUpdated": "2024-01-15T08:00:00Z",
    "nextReviewDate": "2024-04-15T08:00:00Z"
  }
}
```

---

#### POST /api/v1/organizations/:id/kyc/submit
Submit KYC documents for verification.

#### GET /api/v1/organizations (with pagination/filter)
```
Query: ?tenantId=&status=ACTIVE&riskLevel=HIGH&search=ABC&page=1&limit=20&sortBy=createdAt&order=desc
```

---

### B.3 Server-side Architecture

```
src/modules/organization/
├── organization.controller.ts
├── organization.service.ts
├── organization.module.ts
├── services/
│   ├── kyc.service.ts           # KYC verification orchestration
│   ├── risk-scoring.service.ts  # Risk score calculation
│   ├── watchlist.service.ts     # Blacklist/watchlist checks
│   ├── document-verify.service.ts # OCR + document validation
│   └── sanctions-screening.service.ts
├── dto/
│   ├── create-organization.dto.ts
│   ├── update-organization.dto.ts
│   ├── kyc-submit.dto.ts
│   └── organization-filter.dto.ts
└── events/
    ├── organization-created.event.ts
    ├── kyc-approved.event.ts
    └── risk-score-updated.event.ts
```

**Risk Scoring Logic:**
```typescript
class RiskScoringService {
  private readonly FACTORS = {
    COUNTRY_RISK:         { weight: 0.20 },
    SANCTIONS_SCREENING:  { weight: 0.25 },
    KYC_COMPLETENESS:     { weight: 0.20 },
    BUSINESS_AGE:         { weight: 0.10 },
    TRANSACTION_HISTORY:  { weight: 0.15 },
    INDUSTRY_RISK:        { weight: 0.10 },
  };

  async calculateScore(orgId: string): Promise<RiskScoreResult> {
    // Composite weighted score 0-100
    // Score < 30  → LOW
    // Score 30-60 → MEDIUM
    // Score 60-80 → HIGH
    // Score > 80  → CRITICAL
  }
}
```

---

### B.4 UI Screens

**Screen: Organization Profile**
```
Components:
├── OrgProfilePage
│   ├── OrgHeader
│   │   ├── OrgLogo
│   │   ├── OrgName + UEN
│   │   ├── StatusBadge
│   │   ├── RiskScoreMeter
│   │   └── ActionButtons (Edit / Suspend / View KYC)
│   ├── OrgTabs
│   │   ├── OverviewTab
│   │   │   ├── CompanyDetailsCard
│   │   │   ├── AddressList
│   │   │   └── IndustryCategoryCard
│   │   ├── ContactsTab
│   │   │   ├── ContactPersonList
│   │   │   └── AddContactButton
│   │   ├── SignatoriesTab
│   │   │   └── SignatoryCard (with signature preview)
│   │   ├── DocumentsTab
│   │   │   ├── DocumentGrid
│   │   │   └── UploadDocumentDrawer
│   │   ├── KycTab
│   │   │   ├── KycStatusTimeline
│   │   │   ├── KycDocumentChecklist
│   │   │   └── KycReviewPanel (admin)
│   │   └── BranchesTab
│   │       └── BranchHierarchyTree
│   └── RiskScorePanel
│       ├── RiskFactorBreakdown
│       └── RiskHistoryChart
```

---

## Module C — Membership Management {#module-c}

### Phase 1

---

### C.1 DB Schema

```prisma
model MembershipTier {
  id              String   @id @default(uuid())
  tenantId        String
  code            String
  name            String
  description     String?
  level           Int      // 1=basic, 2=premium, 3=corporate
  annualFee       Decimal  @db.Decimal(12,2)
  currency        String   @default("SGD")
  validityMonths  Int      @default(12)
  maxCooPerMonth  Int?     // null = unlimited
  autoApproval    Boolean  @default(false)
  features        Json     // JSON array of feature codes
  isActive        Boolean  @default(true)
  sortOrder       Int      @default(0)
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  memberships     Membership[]
}

model Membership {
  id              String    @id @default(uuid())
  tenantId        String
  orgId           String
  tierId          String
  memberNo        String    @unique
  status          MemberStatus @default(PENDING)
  appliedAt       DateTime  @default(now())
  approvedAt      DateTime?
  approvedBy      String?
  startDate       DateTime?
  endDate         DateTime?
  autoRenew       Boolean   @default(false)
  renewalReminder Int       @default(30) // days before expiry
  suspendedAt     DateTime?
  suspendReason   String?
  terminatedAt    DateTime?
  terminateReason String?
  certFileKey     String?
  digitalCardData Json?
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  organization    Organization  @relation(fields: [orgId], references: [id])
  tier            MembershipTier @relation(fields: [tierId], references: [id])
  payments        MemberPayment[]
  renewals        MembershipRenewal[]
  certificates    MemberCertificate[]
}

model MembershipRenewal {
  id           String    @id @default(uuid())
  membershipId String
  oldTierId    String?
  newTierId    String
  oldEndDate   DateTime
  newEndDate   DateTime
  feeAmount    Decimal   @db.Decimal(12,2)
  currency     String
  paymentId    String?
  initiatedBy  String
  completedAt  DateTime?
  status       RenewalStatus @default(PENDING)
  createdAt    DateTime  @default(now())

  membership   Membership @relation(fields: [membershipId], references: [id])
}

model MemberCertificate {
  id           String    @id @default(uuid())
  membershipId String
  certificateNo String   @unique
  issuedAt     DateTime  @default(now())
  validFrom    DateTime
  validTo      DateTime
  fileKey      String
  qrCode       String
  isRevoked    Boolean   @default(false)
  revokedAt    DateTime?
  revokedBy    String?
  revokeReason String?

  membership   Membership @relation(fields: [membershipId], references: [id])
}

model MemberPayment {
  id            String    @id @default(uuid())
  membershipId  String
  invoiceNo     String    @unique
  amount        Decimal   @db.Decimal(12,2)
  currency      String
  tax           Decimal   @db.Decimal(12,2) @default(0)
  totalAmount   Decimal   @db.Decimal(12,2)
  purpose       PaymentPurpose
  status        PaymentStatus @default(PENDING)
  gateway       String?
  gatewayRef    String?
  paidAt        DateTime?
  refundedAt    DateTime?
  refundAmount  Decimal?  @db.Decimal(12,2)
  receiptFileKey String?
  createdAt     DateTime  @default(now())

  membership    Membership @relation(fields: [membershipId], references: [id])
}

enum MemberStatus   { PENDING ACTIVE SUSPENDED EXPIRED TERMINATED }
enum RenewalStatus  { PENDING PROCESSING COMPLETED FAILED }
enum PaymentPurpose { NEW_MEMBERSHIP RENEWAL UPGRADE }
enum PaymentStatus  { PENDING PAID FAILED REFUNDED CANCELLED }
```

---

### C.2 API Contract

#### POST /api/v1/memberships/apply

**Request:**
```json
{
  "orgId": "org-uuid",
  "tierId": "tier-uuid",
  "autoRenew": true,
  "contactPersonId": "contact-uuid",
  "remarks": "New member application"
}
```

**Response 201:**
```json
{
  "status": "success",
  "data": {
    "id": "membership-uuid",
    "memberNo": "MBR-2024-000123",
    "status": "PENDING",
    "tier": {
      "id": "tier-uuid",
      "name": "Premium",
      "annualFee": 500.00,
      "currency": "SGD"
    },
    "invoice": {
      "invoiceNo": "INV-2024-000456",
      "amount": 500.00,
      "currency": "SGD",
      "tax": 45.00,
      "totalAmount": 545.00,
      "paymentUrl": "https://pay.gateway.com/checkout/abc123"
    }
  }
}
```

---

#### POST /api/v1/memberships/:id/approve (Admin)

**Request:**
```json
{
  "remarks": "All documents verified",
  "startDate": "2024-01-15",
  "overrideAutoApproval": false
}
```

---

#### GET /api/v1/memberships/:id/status

**Response 200:**
```json
{
  "data": {
    "memberNo": "MBR-2024-000123",
    "status": "ACTIVE",
    "tier": "Premium",
    "startDate": "2024-01-15",
    "endDate": "2025-01-14",
    "daysRemaining": 245,
    "cooIssuedThisMonth": 12,
    "cooLimitPerMonth": 50,
    "isRenewalDue": false,
    "certificate": {
      "certificateNo": "CERT-2024-000789",
      "qrCode": "data:image/png;base64,...",
      "downloadUrl": "/api/v1/memberships/.../certificate/download"
    }
  }
}
```

---

#### POST /api/v1/memberships/:id/renew

**Request:**
```json
{
  "tierId": "tier-uuid",
  "autoRenew": true,
  "paymentMethod": "CARD"
}
```

---

### C.3 Business Logic & Validation Rules

```typescript
class MembershipService {
  // Auto-expiry job (runs daily at 00:00)
  async processExpiredMemberships(): Promise<void> {
    const expired = await this.prisma.membership.findMany({
      where: {
        status: 'ACTIVE',
        endDate: { lte: new Date() }
      }
    });
    for (const m of expired) {
      await this.expireMembership(m.id);
      await this.eventBus.emit('membership.expired', m);
      // Trigger notification: renewal reminder
    }
  }

  // Renewal reminder job (runs daily)
  async sendRenewalReminders(): Promise<void> {
    // Fetch memberships expiring within renewalReminder days
    // Send email/SMS/push notification
    // Update reminder sent timestamp
  }

  // Validation before COO application
  async validateMembershipForCoo(orgId: string): Promise<ValidationResult> {
    const membership = await this.getActiveMembership(orgId);
    if (!membership) throw new MembershipRequiredError();
    if (membership.status !== 'ACTIVE') throw new MembershipInactiveError();

    const tier = membership.tier;
    if (tier.maxCooPerMonth !== null) {
      const thisMonthCount = await this.getCooCountThisMonth(orgId);
      if (thisMonthCount >= tier.maxCooPerMonth) throw new CooLimitExceededError();
    }
    return { valid: true };
  }
}
```

---

## Module 3 — Dynamic COO Form Engine {#module-3}

### Phase 2

---

### 3.1 DB Schema

```prisma
model FormTemplate {
  id              String    @id @default(uuid())
  tenantId        String
  code            String    // e.g. "FORM_D", "FORM_E", "RCEP_COO"
  cooType         CooType
  name            String
  description     String?
  version         Int       @default(1)
  status          FormStatus @default(DRAFT)
  schema          Json      // Full JSON schema of the form
  uiSchema        Json      // UI hints (layout, order, conditional rules)
  defaultValues   Json?
  validationRules Json      // Yup/Zod-compatible rules + custom validators
  i18nKeys        Json?     // Translation key mapping
  publishedAt     DateTime?
  publishedBy     String?
  deprecatedAt    DateTime?
  isDefault       Boolean   @default(false)
  previousVersionId String?
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  fields          FormField[]
  versions        FormTemplateVersion[]
  applications    CooApplication[]

  @@unique([tenantId, code, version])
}

model FormTemplateVersion {
  id              String   @id @default(uuid())
  templateId      String
  version         Int
  schema          Json
  uiSchema        Json
  changedBy       String
  changeNote      String?
  createdAt       DateTime @default(now())

  template        FormTemplate @relation(fields: [templateId], references: [id])
}

model FormField {
  id              String    @id @default(uuid())
  templateId      String
  parentFieldId   String?
  fieldKey        String
  fieldType       FieldType
  label           Json      // { en: "Exporter Name", zh: "出口商名称" }
  placeholder     Json?
  helpText        Json?
  isRequired      Boolean   @default(false)
  isReadOnly      Boolean   @default(false)
  isHidden        Boolean   @default(false)
  sortOrder       Int
  defaultValue    Json?
  options         Json?     // For dropdown/checkbox: [{value, label}]
  validations     Json?     // Field-level validation rules
  conditionalLogic Json?    // Show/hide/require based on other fields
  dataSource      String?   // For HS code selector / dynamic dropdowns
  gridConfig      Json?     // For table/grid fields
  fileConfig      Json?     // For file upload (allowed types, max size)
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  template        FormTemplate @relation(fields: [templateId], references: [id])
  parent          FormField?   @relation("NestedFields", fields: [parentFieldId], references: [id])
  children        FormField[]  @relation("NestedFields")
}

model FieldTemplate {
  id          String    @id @default(uuid())
  tenantId    String
  name        String
  description String?
  fieldType   FieldType
  config      Json      // Reusable field configuration
  tags        String[]
  isGlobal    Boolean   @default(false)
  createdBy   String
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
}

model CooApplication {
  id              String    @id @default(uuid())
  tenantId        String
  orgId           String
  membershipId    String
  templateId      String
  applicationNo   String    @unique
  cooType         CooType
  status          CooStatus @default(DRAFT)
  formData        Json      // Applicant-filled form values
  draftData       Json?     // Auto-saved draft
  draftSavedAt    DateTime?
  submittedAt     DateTime?
  submittedBy     String?
  currentStepId   String?   // Current workflow step
  workflowInstanceId String?
  tradeInfo       Json?     // Computed trade details (RVC, HS rule result, etc.)
  priority        CooAppPriority @default(NORMAL)
  declarationAccepted Boolean @default(false)
  ipAddress       String?
  userAgent       String?
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  organization    Organization   @relation(fields: [orgId], references: [id])
  template        FormTemplate   @relation(fields: [templateId], references: [id])
  documents       ApplicationDocument[]
  workflowSteps   AppWorkflowStep[]
  fees            ApplicationFee[]
  certificate     CooCertificate?

  @@index([tenantId, status])
  @@index([tenantId, orgId])
  @@index([applicationNo])
}

enum CooType {
  FORM_D FORM_E FORM_AK RCEP_COO
  NON_PREFERENTIAL CHAMBER_CERT
  BACK_TO_BACK MOVEMENT_CERT
}

enum FormStatus { DRAFT PUBLISHED DEPRECATED }
enum CooStatus  {
  DRAFT SUBMITTED PENDING_DOCS
  UNDER_REVIEW PENDING_APPROVAL APPROVED
  REJECTED REWORK_REQUIRED ISSUED
  CANCELLED REVOKED AMENDED
}

enum FieldType {
  TEXT TEXTAREA NUMBER EMAIL PHONE DATE DATETIME
  DROPDOWN MULTI_SELECT RADIO CHECKBOX
  FILE_UPLOAD TABLE_GRID HS_CODE_SELECTOR
  ADDRESS_BLOCK COUNTRY_SELECTOR CURRENCY
  DECLARATION SIGNATURE STATIC_TEXT DIVIDER
}

enum CooAppPriority { NORMAL URGENT EXPRESS }
```

---

### 3.2 Form Engine JSON Schema Structure

```json
{
  "code": "FORM_D",
  "version": 3,
  "name": "ASEAN Form D Certificate of Origin",
  "sections": [
    {
      "id": "exporter_info",
      "title": { "en": "Exporter Information", "zh": "出口商信息" },
      "order": 1,
      "fields": [
        {
          "key": "exporter_name",
          "type": "TEXT",
          "label": { "en": "Exporter Name", "zh": "出口商名称" },
          "required": true,
          "validation": { "maxLength": 100, "pattern": "^[A-Za-z0-9 .,&()-]+$" },
          "autoFill": "org.legalName"
        },
        {
          "key": "exporter_address",
          "type": "ADDRESS_BLOCK",
          "label": { "en": "Address", "zh": "地址" },
          "required": true,
          "autoFill": "org.primaryAddress"
        },
        {
          "key": "exporter_uen",
          "type": "TEXT",
          "label": { "en": "UEN / Company No.", "zh": "统一企业编号" },
          "required": true,
          "autoFill": "org.uen"
        }
      ]
    },
    {
      "id": "goods_details",
      "title": { "en": "Description of Goods", "zh": "货物描述" },
      "order": 3,
      "fields": [
        {
          "key": "goods_table",
          "type": "TABLE_GRID",
          "label": { "en": "Goods", "zh": "货物" },
          "required": true,
          "gridConfig": {
            "minRows": 1,
            "maxRows": 20,
            "columns": [
              { "key": "item_no", "label": "Item No.", "type": "NUMBER", "width": 60 },
              { "key": "hs_code", "label": "HS Code", "type": "HS_CODE_SELECTOR", "width": 120 },
              { "key": "description", "label": "Description of Goods", "type": "TEXTAREA", "width": 240 },
              { "key": "quantity", "label": "Quantity", "type": "NUMBER", "width": 80 },
              { "key": "unit", "label": "Unit", "type": "DROPDOWN", "options": "UNITS_OF_MEASURE", "width": 80 },
              { "key": "invoice_value", "label": "Invoice Value", "type": "NUMBER", "width": 120 },
              { "key": "currency", "label": "Currency", "type": "CURRENCY", "width": 80 },
              { "key": "origin_criterion", "label": "Origin Criterion", "type": "DROPDOWN", "options": "ORIGIN_CRITERIA", "width": 120 }
            ]
          }
        }
      ]
    },
    {
      "id": "declaration",
      "title": { "en": "Declaration", "zh": "声明" },
      "order": 6,
      "fields": [
        {
          "key": "declarant_declaration",
          "type": "DECLARATION",
          "label": { "en": "Exporter Declaration" },
          "content": {
            "en": "The undersigned hereby declares that the above details and statements are correct; that all the goods were produced in [COUNTRY] and that they comply with the origin requirements specified for these goods in the [TRADE_AGREEMENT] for goods exported to [DESTINATION].",
            "zh": "..."
          },
          "required": true
        },
        {
          "key": "signatory_signature",
          "type": "SIGNATURE",
          "label": { "en": "Authorized Signature", "zh": "授权签名" },
          "required": true,
          "signatorySource": "org.authorizedSignatories"
        }
      ]
    }
  ],
  "conditionalLogic": [
    {
      "id": "show_transit_fields",
      "trigger": { "field": "transport_type", "operator": "EQUALS", "value": "TRANSIT" },
      "actions": [{ "type": "SHOW", "targets": ["transit_country", "transit_port"] }]
    }
  ],
  "validationRules": [
    {
      "id": "hs_code_required_for_preferential",
      "type": "CROSS_FIELD",
      "message": "HS Code is required for preferential COO",
      "condition": "cooType IN ['FORM_D','FORM_E','RCEP_COO']",
      "rule": "goods_table.every(row => row.hs_code !== null)"
    }
  ]
}
```

---

### 3.3 API Contract

#### GET /api/v1/form-templates
```
Query: ?cooType=FORM_D&status=PUBLISHED&tenantId=&language=en
```

**Response 200:**
```json
{
  "data": [
    {
      "id": "template-uuid",
      "code": "FORM_D",
      "cooType": "FORM_D",
      "name": "ASEAN Form D Certificate of Origin",
      "version": 3,
      "status": "PUBLISHED",
      "publishedAt": "2024-01-01T00:00:00Z",
      "supportedLanguages": ["en", "zh", "ms", "th", "vi"]
    }
  ]
}
```

---

#### GET /api/v1/form-templates/:id/schema?lang=en
Returns full form schema with field definitions.

---

#### POST /api/v1/applications (Create draft / submit)

**Request:**
```json
{
  "orgId": "org-uuid",
  "templateId": "template-uuid",
  "cooType": "FORM_D",
  "action": "SAVE_DRAFT",
  "formData": {
    "exporter_name": "ABC Trading Pte Ltd",
    "exporter_uen": "201234567A",
    "consignee_name": "XYZ Import Co.",
    "destination_country": "MY",
    "goods_table": [
      {
        "item_no": 1,
        "hs_code": "6110.20",
        "description": "Knitted cotton sweaters",
        "quantity": 500,
        "unit": "PCS",
        "invoice_value": 5000.00,
        "currency": "USD",
        "origin_criterion": "WO"
      }
    ],
    "transport_mode": "SEA"
  }
}
```

**Response 201:**
```json
{
  "status": "success",
  "data": {
    "id": "app-uuid",
    "applicationNo": "APP-2024-SG-001234",
    "status": "DRAFT",
    "draftSavedAt": "2024-01-15T10:00:00Z",
    "validationResult": {
      "isValid": true,
      "errors": [],
      "warnings": [
        { "field": "invoice_no", "message": "Invoice number not provided — required for submission" }
      ]
    }
  }
}
```

---

#### POST /api/v1/applications/:id/submit

**Request:**
```json
{
  "formData": { "...complete form data..." },
  "declarationAccepted": true,
  "signatoryId": "signatory-uuid",
  "priority": "NORMAL",
  "documents": [
    { "type": "INVOICE", "fileKey": "uploads/inv-2024-001.pdf" },
    { "type": "PACKING_LIST", "fileKey": "uploads/pl-2024-001.pdf" }
  ]
}
```

---

#### POST /api/v1/form-templates (Admin — create/update form)

**Request:**
```json
{
  "code": "CUSTOM_COO_1",
  "cooType": "NON_PREFERENTIAL",
  "name": "Chamber Non-Preferential COO",
  "schema": { "...JSON schema..." },
  "uiSchema": { "...UI hints..." }
}
```

---

### 3.4 Server-side Architecture

```
src/modules/form-engine/
├── form-engine.controller.ts
├── form-engine.service.ts
├── services/
│   ├── schema-renderer.service.ts    # Resolve schema + i18n
│   ├── form-validator.service.ts     # Server-side validation engine
│   ├── conditional-logic.service.ts  # Apply show/hide/require rules
│   ├── draft-manager.service.ts      # Auto-save draft management
│   ├── hs-code.service.ts           # HS code lookup & validation
│   └── form-versioning.service.ts   # Version management
├── admin/
│   ├── form-builder.controller.ts   # Admin form builder endpoints
│   └── field-library.service.ts     # Reusable field templates
└── dto/
    ├── create-application.dto.ts
    ├── submit-application.dto.ts
    └── form-template.dto.ts
```

---

### 3.5 UI Screens & Component Breakdown

**Screen: Dynamic COO Form (Applicant)**
```
Components:
├── CooApplicationPage
│   ├── ApplicationHeader
│   │   ├── ApplicationNo
│   │   ├── CooTypeBadge
│   │   ├── StatusBadge
│   │   └── SaveDraftButton (auto-save every 30s)
│   ├── FormStepper (section navigator)
│   │   └── StepIndicator × N sections
│   ├── FormRenderer (JSON-schema driven)
│   │   ├── SectionContainer
│   │   │   └── FieldRenderer (dynamic)
│   │   │       ├── TextField
│   │   │       ├── TextareaField
│   │   │       ├── DropdownField (searchable)
│   │   │       ├── MultiSelectField
│   │   │       ├── DateField
│   │   │       ├── HsCodeSelectorField
│   │   │       │   ├── HsCodeSearchInput
│   │   │       │   ├── HsCodeTree
│   │   │       │   └── HsCodeDetailsPanel
│   │   │       ├── TableGridField
│   │   │       │   ├── GridHeaderRow
│   │   │       │   ├── GridDataRow × N
│   │   │       │   ├── AddRowButton
│   │   │       │   └── DeleteRowButton
│   │   │       ├── FileUploadField
│   │   │       │   ├── DropZone
│   │   │       │   ├── UploadProgress
│   │   │       │   └── FilePreviewCard
│   │   │       ├── DeclarationField
│   │   │       │   ├── DeclarationText
│   │   │       │   └── AgreementCheckbox
│   │   │       └── SignatureField
│   │   │           ├── SignatorySelector
│   │   │           └── SignaturePreview
│   │   └── ValidationErrorSummary
│   ├── FormNavigationButtons
│   │   ├── PreviousButton
│   │   ├── NextButton
│   │   └── SubmitButton (final step)
│   └── LanguageSwitcher (EN | ZH | MS | TH)

State (Zustand/React Query):
- currentSection: number
- formValues: Record<string, any>
- validationErrors: Record<string, string[]>
- draftId: string | null
- isDraftSaving: boolean
- lastSavedAt: Date | null
- isSubmitting: boolean
```

**Screen: Admin Form Builder**
```
Components:
├── FormBuilderPage
│   ├── FormBuilderHeader
│   │   ├── FormNameInput
│   │   ├── VersionBadge
│   │   ├── PreviewButton
│   │   └── PublishButton
│   ├── FieldLibrarySidebar
│   │   ├── FieldCategoryTabs
│   │   └── DraggableFieldCard × N
│   ├── FormCanvas (drag-and-drop)
│   │   ├── SectionBlock (droppable)
│   │   │   └── FieldBlock (draggable/editable)
│   │   └── AddSectionButton
│   ├── FieldPropertyPanel (right)
│   │   ├── BasicProperties
│   │   ├── ValidationRules
│   │   ├── ConditionalLogic
│   │   └── I18nLabels
│   └── FormPreviewModal
│       └── FormRenderer (live preview)
```

---

*End of Part 1 — Continues in Part 2 with Workflow Engine, Rules Engine, DMS, Certificate Generation, Digital Signature, Public Verification Portal, Payments, Notifications, Admin Portal, Reporting, Integration Layer, Mobile App, Multi-tenant, and Compliance.*
