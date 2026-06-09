# COO / eCO Issuance System — Product Development Specification
## Part 3: Public Portal, Payments, Notifications, Admin, Reporting, Integration, Mobile, Multi-tenant & Compliance

---

## Module 9 — Public Verification Portal {#module-9}

### Phase 4

---

### 9.1 DB Schema

```prisma
model PublicVerificationLog {
  id            String   @id @default(uuid())
  certificateNo String
  certificateId String?
  verifiedAt    DateTime @default(now())
  ipAddress     String
  userAgent     String?
  country       String?
  method        VerifyMethod
  result        VerifyResult
  isSuspicious  Boolean  @default(false)
  fraudFlags    String[]

  @@index([certificateNo])
  @@index([ipAddress, verifiedAt])
}

model FraudAlert {
  id            String   @id @default(uuid())
  tenantId      String
  certificateNo String?
  alertType     FraudAlertType
  severity      AlertSeverity
  description   String
  evidenceData  Json
  status        AlertStatus @default(OPEN)
  investigatedBy String?
  resolution    String?
  resolvedAt    DateTime?
  createdAt     DateTime @default(now())
}

enum FraudAlertType { DUPLICATE_CLAIM HIGH_FREQUENCY_SCAN INVALID_QR REVOKED_IN_USE TAMPERED_DATA }
enum AlertSeverity  { LOW MEDIUM HIGH CRITICAL }
enum AlertStatus    { OPEN INVESTIGATING RESOLVED DISMISSED }
```

---

### 9.2 API Contract

#### GET /api/public/v1/verify/:certificateNo

**Public endpoint — no auth required.**

**Request:**
```
GET /api/public/v1/verify/SG-FORM-D-2024-001234
X-Client-IP: (proxied)
```

**Response 200 (Valid):**
```json
{
  "result": "VALID",
  "certificate": {
    "certificateNo": "SG-FORM-D-2024-001234",
    "cooType": "Form D – ASEAN Preferential",
    "status": "ISSUED",
    "issuedBy": "Singapore Customs Authority",
    "issuedDate": "2024-01-15",
    "exporter": {
      "name": "ABC Trading Pte Ltd",
      "country": "Singapore",
      "uen": "201234567A"
    },
    "consignee": {
      "name": "XYZ Import Co.",
      "country": "Malaysia"
    },
    "goods": [
      { "itemNo": 1, "hsCode": "6110.20", "description": "Knitted cotton sweaters", "quantity": "500 PCS", "originCriterion": "RVC 50%" }
    ],
    "shipmentDate": "2024-01-20",
    "transport": "SEA",
    "invoiceNo": "INV-2024-001"
  },
  "verificationId": "verify-uuid",
  "timestamp": "2024-01-20T09:30:00Z",
  "warningMessages": []
}
```

**Response 200 (Revoked):**
```json
{
  "result": "REVOKED",
  "certificate": { "certificateNo": "SG-FORM-D-2024-000999" },
  "revokedAt": "2024-01-16T14:00:00Z",
  "revokeReason": "AMENDMENT",
  "replacedBy": "SG-FORM-D-2024-001000",
  "timestamp": "2024-01-20T09:30:00Z"
}
```

---

#### POST /api/public/v1/verify/qr-scan

**Request:**
```json
{ "qrPayload": "{\"v\":1,\"c\":\"SG-FORM-D-2024-001234\",...}" }
```
Returns same structure as GET verify.

---

#### POST /api/public/v1/fraud-report

**Request:**
```json
{
  "certificateNo": "SG-FORM-D-2024-001234",
  "reporterEmail": "customs@my.gov",
  "reportType": "SUSPECTED_FORGERY",
  "description": "Physical certificate details do not match digital record",
  "evidenceFiles": ["doc-uuid-1"]
}
```

---

### 9.3 Public Verification Portal — React App

```
Components:
├── PublicVerifyApp
│   ├── HeroSection
│   │   ├── SearchBar (cert no. input)
│   │   ├── QrScannerButton → opens camera
│   │   └── VerifyButton
│   ├── VerificationResult
│   │   ├── ValidBadge / InvalidBadge / RevokedBadge
│   │   ├── CertificateSummaryCard
│   │   │   ├── IssuerInfo
│   │   │   ├── ExporterConsigneeBlock
│   │   │   ├── GoodsTable
│   │   │   └── ShipmentDetailsRow
│   │   ├── AuthenticityTimestamp
│   │   └── ReportFraudLink
│   └── QrScannerModal
│       ├── CameraView
│       └── ManualEntryFallback

Mobile-responsive, supports: EN | ZH | MS | TH
```

---

## Module 10 — Payment & Billing {#module-10}

### Phase 4

---

### 10.1 DB Schema

```prisma
model FeeSchedule {
  id          String    @id @default(uuid())
  tenantId    String
  code        String
  name        String
  cooType     CooType?
  tierLevel   Int?
  baseAmount  Decimal   @db.Decimal(12,2)
  currency    String    @default("SGD")
  taxRate     Decimal   @db.Decimal(5,4) @default(0.09)
  isActive    Boolean   @default(true)
  effectiveFrom DateTime
  effectiveTo   DateTime?
  rules       Json?     // Tiered/conditional pricing rules
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  @@unique([tenantId, code])
}

model Invoice {
  id              String    @id @default(uuid())
  tenantId        String
  orgId           String
  invoiceNo       String    @unique
  type            InvoiceType
  referenceId     String    // membershipId or applicationId
  referenceType   String
  lineItems       Json      // Array of {description, qty, unitPrice, amount}
  subtotal        Decimal   @db.Decimal(12,2)
  taxAmount       Decimal   @db.Decimal(12,2)
  discountAmount  Decimal   @db.Decimal(12,2) @default(0)
  totalAmount     Decimal   @db.Decimal(12,2)
  currency        String    @default("SGD")
  status          InvoiceStatus @default(PENDING)
  dueDate         DateTime
  paidAt          DateTime?
  paymentId       String?
  notes           String?
  pdfFileKey      String?
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  payments        Payment[]
  creditNotes     CreditNote[]
}

model Payment {
  id              String    @id @default(uuid())
  tenantId        String
  orgId           String
  invoiceId       String?
  paymentNo       String    @unique
  amount          Decimal   @db.Decimal(12,2)
  currency        String
  method          PaymentMethod
  gateway         String    // "STRIPE" | "PAYNOW" | "GIRO" | "CREDIT_ACCOUNT"
  gatewayTxnId    String?
  gatewayRef      String?
  gatewayResponse Json?
  status          PaymentStatus @default(PENDING)
  paidAt          DateTime?
  failureReason   String?
  receiptNo       String?
  receiptFileKey  String?
  refunds         Refund[]
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  invoice         Invoice?  @relation(fields: [invoiceId], references: [id])
}

model Refund {
  id           String   @id @default(uuid())
  paymentId    String
  refundNo     String   @unique
  amount       Decimal  @db.Decimal(12,2)
  reason       String
  status       RefundStatus @default(PENDING)
  gatewayRef   String?
  approvedBy   String?
  processedAt  DateTime?
  createdAt    DateTime @default(now())

  payment      Payment  @relation(fields: [paymentId], references: [id])
}

model CreditNote {
  id           String   @id @default(uuid())
  invoiceId    String
  orgId        String
  creditNoteNo String   @unique
  amount       Decimal  @db.Decimal(12,2)
  reason       String
  issuedAt     DateTime @default(now())
  expiresAt    DateTime?
  isUsed       Boolean  @default(false)
  usedAmount   Decimal  @db.Decimal(12,2) @default(0)
  usedAt       DateTime?

  invoice      Invoice  @relation(fields: [invoiceId], references: [id])
}

model CreditAccount {
  id           String   @id @default(uuid())
  tenantId     String
  orgId        String   @unique
  balance      Decimal  @db.Decimal(15,2) @default(0)
  currency     String   @default("SGD")
  creditLimit  Decimal  @db.Decimal(15,2) @default(0)
  transactions CreditTransaction[]
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
}

model CreditTransaction {
  id          String    @id @default(uuid())
  accountId   String
  type        CreditTxType
  amount      Decimal   @db.Decimal(15,2)
  balance     Decimal   @db.Decimal(15,2)
  reference   String?
  description String
  createdAt   DateTime  @default(now())

  account     CreditAccount @relation(fields: [accountId], references: [id])
}

enum InvoiceType   { MEMBERSHIP COO_APPLICATION AMENDMENT REINSTATEMENT }
enum InvoiceStatus { PENDING PAID OVERDUE CANCELLED VOIDED }
enum PaymentMethod { CARD PAYNOW GIRO BANK_TRANSFER CREDIT_ACCOUNT CHEQUE }
enum RefundStatus  { PENDING APPROVED PROCESSED REJECTED }
enum CreditTxType  { DEPOSIT WITHDRAWAL ADJUSTMENT REVERSAL }
```

---

### 10.2 API Contract

#### POST /api/v1/payments/initiate

**Request:**
```json
{
  "invoiceId": "inv-uuid",
  "paymentMethod": "CARD",
  "gateway": "STRIPE",
  "returnUrl": "https://app.coo.system/payment/return",
  "cancelUrl": "https://app.coo.system/payment/cancel"
}
```

**Response 200:**
```json
{
  "data": {
    "paymentId": "pay-uuid",
    "checkoutUrl": "https://checkout.stripe.com/pay/cs_live_abc...",
    "expiresAt": "2024-01-15T11:00:00Z"
  }
}
```

---

#### POST /api/v1/payments/webhook/:gateway

Internal webhook endpoint for payment gateway callbacks. Validates signature, updates payment status, triggers downstream events (membership activation, COO release).

---

#### GET /api/v1/invoices/:id

Returns full invoice details including line items, payment status, PDF download URL.

---

### 10.3 Fee Calculation Engine

```typescript
class FeeCalculationService {
  async calculateCooFee(
    cooType: CooType,
    orgId: string,
    goods: GoodsItem[]
  ): Promise<FeeCalculation> {
    const membership = await this.getMembership(orgId);
    const schedule = await this.getFeeSchedule(cooType, membership.tierLevel);

    let baseAmount = schedule.baseAmount;

    // Apply tiered pricing rules
    const goodsValue = goods.reduce((sum, g) => sum + g.invoice_value, 0);
    if (schedule.rules?.tiered) {
      baseAmount = this.applyTieredPricing(schedule.rules.tiered, goodsValue);
    }

    // Apply membership discount
    const discount = membership.tier.features?.cooDiscount || 0;
    const discountAmount = baseAmount * discount;

    const subtotal = baseAmount - discountAmount;
    const taxAmount = subtotal * schedule.taxRate;
    const total = subtotal + taxAmount;

    return { baseAmount, discountAmount, subtotal, taxAmount, total, currency: schedule.currency };
  }
}
```

---

## Module 11 — Notifications & Communication {#module-11}

### Phase 4

---

### 11.1 DB Schema

```prisma
model NotificationTemplate {
  id          String    @id @default(uuid())
  tenantId    String
  code        String
  event       NotificationEvent
  channel     NotifChannel
  subject     Json?     // { en: "...", zh: "..." }
  bodyHtml    Json?     // { en: "Handlebars HTML", zh: "..." }
  bodySms     Json?
  bodyPush    Json?
  isActive    Boolean   @default(true)
  variables   String[]  // Expected template variables
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  @@unique([tenantId, code, channel])
}

model Notification {
  id          String    @id @default(uuid())
  tenantId    String
  userId      String?
  orgId       String?
  channel     NotifChannel
  event       NotificationEvent
  recipient   String    // email / phone / device token
  subject     String?
  body        String    @db.Text
  status      NotifStatus @default(PENDING)
  attempts    Int       @default(0)
  sentAt      DateTime?
  readAt      DateTime?
  failureReason String?
  metadata    Json?
  externalId  String?   // Provider message ID
  createdAt   DateTime  @default(now())

  @@index([userId, status])
  @@index([createdAt, status])
}

enum NotificationEvent {
  USER_REGISTERED USER_MFA_OTP PASSWORD_RESET
  MEMBERSHIP_APPLIED MEMBERSHIP_APPROVED MEMBERSHIP_REJECTED
  MEMBERSHIP_EXPIRY_REMINDER MEMBERSHIP_EXPIRED
  COO_SUBMITTED COO_APPROVED COO_REJECTED COO_ISSUED
  COO_REWORK_REQUIRED PAYMENT_RECEIVED PAYMENT_FAILED
  DOCUMENT_REQUIRED SLA_BREACHED TASK_ASSIGNED
  CERTIFICATE_REVOKED KYC_APPROVED KYC_REJECTED
}

enum NotifChannel { EMAIL SMS PUSH IN_APP WHATSAPP }
enum NotifStatus  { PENDING SENT READ FAILED CANCELLED }
```

---

### 11.2 Notification Service Architecture

```typescript
// Event-driven notification system
class NotificationService {
  // Subscribe to application events via EventEmitter2 / BullMQ
  @OnEvent('coo.issued')
  async handleCooIssued(event: CooIssuedEvent): Promise<void> {
    const channels: NotifChannel[] = ['EMAIL', 'IN_APP', 'PUSH'];
    const templateCode = 'COO_ISSUED';

    for (const channel of channels) {
      await this.queue.add('send-notification', {
        event: 'COO_ISSUED',
        channel,
        userId: event.userId,
        orgId: event.orgId,
        data: {
          applicantName: event.applicantName,
          applicationNo: event.applicationNo,
          certificateNo: event.certificateNo,
          downloadUrl: event.downloadUrl,
          cooType: event.cooType,
        }
      });
    }
  }

  @OnEvent('sla.breached')
  async handleSlaBreached(event: SlaBreachedEvent): Promise<void> {
    // Notify supervisors + escalation chain
    await this.sendToRoles(['SUPERVISOR', 'MANAGER'], 'SLA_BREACHED', event);
  }
}

// Channel-specific senders
class EmailSender {
  async send(notif: Notification): Promise<void> {
    await this.ses.sendEmail({
      from: 'noreply@coo.system',
      to: notif.recipient,
      subject: notif.subject,
      html: notif.body,
    });
  }
}

class SmsSender {
  async send(notif: Notification): Promise<void> {
    await this.twilio.messages.create({
      to: notif.recipient,
      from: process.env.TWILIO_FROM,
      body: notif.body,
    });
  }
}

class PushSender {
  async send(notif: Notification): Promise<void> {
    await this.fcm.send({
      token: notif.recipient,
      notification: { title: notif.subject, body: notif.body },
      data: notif.metadata,
    });
  }
}
```

---

## Module 12 — Admin Portal {#module-12}

### Phase 5

---

### 12.1 DB Schema (RBAC)

```prisma
model Role {
  id          String   @id @default(uuid())
  tenantId    String
  code        String
  name        String
  description String?
  level       Int      @default(0)     // 0=lowest, 100=admin
  isSystem    Boolean  @default(false) // Cannot be deleted
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  users       UserRole[]
  permissions RolePermission[]

  @@unique([tenantId, code])
}

model Permission {
  id          String   @id @default(uuid())
  tenantId    String
  code        String   // e.g. "applications.approve", "certs.revoke"
  module      String   // e.g. "APPLICATIONS", "CERTIFICATES"
  action      String   // e.g. "READ", "CREATE", "UPDATE", "DELETE", "APPROVE"
  description String?
  isSystem    Boolean  @default(true)

  roles       RolePermission[]

  @@unique([tenantId, code])
}

model RolePermission {
  roleId       String
  permissionId String

  role         Role       @relation(fields: [roleId], references: [id])
  permission   Permission @relation(fields: [permissionId], references: [id])

  @@id([roleId, permissionId])
}

model UserRole {
  userId       String
  roleId       String
  tenantId     String
  orgId        String?
  assignedBy   String
  assignedAt   DateTime @default(now())
  expiresAt    DateTime?

  user         User     @relation(fields: [userId], references: [id])
  role         Role     @relation(fields: [roleId], references: [id])

  @@id([userId, roleId, tenantId])
}

model AuditLog {
  id          String   @id @default(uuid())
  tenantId    String
  userId      String?
  orgId       String?
  action      String   // e.g. "APPLICATION_APPROVED"
  entityType  String
  entityId    String
  oldValues   Json?
  newValues   Json?
  metadata    Json?
  ipAddress   String?
  userAgent   String?
  sessionId   String?
  createdAt   DateTime @default(now())

  user        User?    @relation(fields: [userId], references: [id])
  tenant      Tenant   @relation(fields: [tenantId], references: [id])

  @@index([tenantId, entityType, entityId])
  @@index([tenantId, userId, createdAt])
  @@index([createdAt])
}

// Predefined system roles
// SUPER_ADMIN     - Full system access
// TENANT_ADMIN    - Full tenant access
// CCB_OFFICER     - COO approval authority
// DOCUMENT_OFFICER - Document verification
// EXPORTER        - Submit applications
// SIGNATORY       - Sign declarations
// APPROVER        - Approve workflows
// VIEWER          - Read-only
// API_USER        - API integration access
```

---

### 12.2 Admin Portal UI Screens

**Screen: Role & Permission Matrix**
```
Components:
├── RoleManagementPage
│   ├── RoleList (left panel)
│   │   ├── SystemRoleGroup
│   │   └── CustomRoleGroup
│   ├── PermissionMatrix (right panel)
│   │   ├── ModuleAccordion × N modules
│   │   │   └── PermissionRow × N permissions
│   │   │       └── RoleCheckbox × N roles
│   └── CreateRoleModal
│       ├── RoleNameInput
│       ├── RoleLevelSelector
│       └── BaseRoleSelector (clone from)
```

**Screen: Audit Log Explorer**
```
Components:
├── AuditLogPage
│   ├── FilterBar
│   │   ├── DateRangePicker
│   │   ├── UserSearchInput
│   │   ├── ActionTypeMultiSelect
│   │   ├── ModuleFilter
│   │   └── ExportCsvButton
│   ├── AuditLogTable
│   │   └── AuditLogRow
│   │       ├── Timestamp
│   │       ├── UserBadge
│   │       ├── ActionBadge
│   │       ├── EntityLink
│   │       ├── IpAddress
│   │       └── DiffViewButton → shows old/new values
│   └── AuditLogDetailDrawer
│       ├── JsonDiffView
│       └── UserSessionInfo
```

**Screen: Dashboard**
```
Components:
├── AdminDashboard
│   ├── KpiCards (row)
│   │   ├── ApplicationsToday
│   │   ├── PendingApprovals
│   │   ├── SlaBreaches
│   │   └── RevenueToday
│   ├── TaskQueueWidget
│   │   └── PriorityQueueList
│   ├── ActivityFeed
│   │   └── RecentAuditItems
│   ├── ApplicationStatusChart (donut)
│   └── SlaPerformanceGauge
```

---

## Module 13 — Reporting & Analytics {#module-13}

### Phase 5

---

### 13.1 API Contract

#### GET /api/v1/reports/coo-issuance-summary

```
Query: ?from=2024-01-01&to=2024-12-31&groupBy=month&cooType=FORM_D&tenantId=
```

**Response 200:**
```json
{
  "data": {
    "period": { "from": "2024-01-01", "to": "2024-12-31" },
    "summary": {
      "totalApplications": 1250,
      "totalIssued": 1180,
      "totalRejected": 45,
      "totalRevoked": 12,
      "approvalRate": 94.4,
      "avgProcessingHours": 6.2
    },
    "byMonth": [
      { "month": "2024-01", "submitted": 95, "issued": 88, "rejected": 4, "revenue": 12500.00 },
      { "month": "2024-02", "submitted": 102, "issued": 97, "rejected": 3, "revenue": 13200.00 }
    ],
    "byCooType": [
      { "cooType": "FORM_D", "count": 480, "percent": 40.7 },
      { "cooType": "RCEP_COO", "count": 380, "percent": 32.2 }
    ],
    "byDestination": [
      { "country": "MY", "countryName": "Malaysia", "count": 320 },
      { "country": "TH", "countryName": "Thailand", "count": 210 }
    ],
    "topHsCodes": [
      { "hsCode": "6110.20", "description": "Knitted cotton", "count": 145 }
    ]
  }
}
```

---

#### GET /api/v1/reports/sla-performance

```
Query: ?from=2024-01-01&to=2024-01-31&stepType=CCB_REVIEW
```

**Response 200:**
```json
{
  "data": {
    "steps": [
      {
        "stepName": "Document Verification",
        "slaHours": 4,
        "totalTasks": 520,
        "withinSla": 490,
        "breached": 30,
        "slaComplianceRate": 94.2,
        "avgDurationHours": 2.8
      }
    ]
  }
}
```

---

### 13.2 Report Types

| Report | Description | Frequency |
|--------|-------------|-----------|
| COO Issuance Volume | Total COOs by type, month, destination | Daily/Monthly |
| SLA Performance | Per-step compliance rates | Weekly |
| Revenue Report | Fees collected, outstanding, refunds | Monthly |
| Approval Performance | Approval rates, rejection reasons | Weekly |
| HS Code Trends | Most used HS codes, origin criteria | Monthly |
| Member Analytics | Active/expired members, tier distribution | Monthly |
| Fraud & Revocation | Revoked certs, fraud alerts | As needed |
| Customs Integration | API usage, error rates | Daily |

---

## Module 14 — Integration Layer {#module-14}

### Phase 6

---

### 14.1 DB Schema

```prisma
model WebhookEndpoint {
  id          String   @id @default(uuid())
  tenantId    String
  url         String
  events      NotificationEvent[]
  secret      String   // HMAC signing secret
  isActive    Boolean  @default(true)
  headers     Json?    // Custom headers
  retryPolicy Json     @default("{\"maxAttempts\":3,\"backoffSeconds\":60}")
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  deliveries  WebhookDelivery[]
}

model WebhookDelivery {
  id           String   @id @default(uuid())
  endpointId   String
  event        String
  payload      Json
  httpStatus   Int?
  response     String?  @db.Text
  attempt      Int      @default(1)
  deliveredAt  DateTime?
  nextRetryAt  DateTime?
  status       DeliveryStatus @default(PENDING)
  createdAt    DateTime @default(now())

  endpoint     WebhookEndpoint @relation(fields: [endpointId], references: [id])
}

model IntegrationConfig {
  id          String   @id @default(uuid())
  tenantId    String
  type        IntegrationType
  name        String
  config      Json     // Encrypted connection config
  isActive    Boolean  @default(true)
  lastSyncAt  DateTime?
  syncStatus  String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model BatchJob {
  id          String    @id @default(uuid())
  tenantId    String
  type        BatchJobType
  status      BatchJobStatus @default(QUEUED}
  inputKey    String?   // S3 key of input file
  outputKey   String?   // S3 key of output file
  totalRecords Int?
  processed   Int       @default(0)
  succeeded   Int       @default(0)
  failed      Int       @default(0)
  errors      Json?
  startedAt   DateTime?
  completedAt DateTime?
  createdBy   String
  createdAt   DateTime  @default(now())
}

enum IntegrationType { CUSTOMS_SYSTEM ERP_SAP ERP_ORACLE SHIPPING_SYSTEM BANKING ASEAN_SW TRADE_MINISTRY }
enum BatchJobType    { IMPORT_APPLICATIONS EXPORT_CERTIFICATES IMPORT_HS_CODES EXPORT_REPORT }
enum BatchJobStatus  { QUEUED RUNNING COMPLETED FAILED CANCELLED }
enum DeliveryStatus  { PENDING DELIVERED FAILED }
```

---

### 14.2 Integration API Contract

#### Customs System Integration

**POST /api/integration/v1/customs/certificate-verification**
```json
{
  "certificateNo": "SG-FORM-D-2024-001234",
  "requestId": "CUSTOMS-REQ-001",
  "requestingAuthority": "MY_CUSTOMS",
  "timestamp": "2024-01-20T09:00:00Z"
}
```

**Response:**
```json
{
  "requestId": "CUSTOMS-REQ-001",
  "certificateNo": "SG-FORM-D-2024-001234",
  "status": "VALID",
  "cooType": "FORM_D",
  "exporter": { "name": "ABC Trading Pte Ltd", "country": "SG", "uen": "201234567A" },
  "goods": [{ "hsCode": "6110.20", "originCriterion": "RVC40", "quantity": "500 PCS" }],
  "issuedDate": "2024-01-15",
  "signatureValid": true,
  "responseTime": "2024-01-20T09:00:01Z"
}
```

---

#### Webhook Event Payload Format

```json
{
  "id": "evt-uuid",
  "tenantId": "tenant-uuid",
  "event": "coo.issued",
  "timestamp": "2024-01-15T11:00:00Z",
  "apiVersion": "2024-01-01",
  "data": {
    "applicationId": "app-uuid",
    "applicationNo": "APP-2024-SG-001234",
    "certificateNo": "SG-FORM-D-2024-001234",
    "orgId": "org-uuid",
    "cooType": "FORM_D"
  },
  "signature": "sha256=abc123..."
}
```

---

#### SFTP Batch Export

Certificates exported daily as ISO 17715-compliant XML:
```
/sftp/outbound/certs/YYYYMMDD/SG_CERTS_YYYYMMDD_001.xml
/sftp/outbound/certs/YYYYMMDD/SG_CERTS_YYYYMMDD_001.xml.sig
```

---

## Module 15 — Mobile Application (Flutter) {#module-15}

### Phase 6

---

### 15.1 Flutter App Architecture

```
lib/
├── main.dart
├── app.dart                         # MaterialApp + routing
├── core/
│   ├── api/
│   │   ├── api_client.dart          # Dio HTTP client with interceptors
│   │   ├── auth_interceptor.dart    # JWT refresh logic
│   │   └── endpoints.dart
│   ├── storage/
│   │   ├── secure_storage.dart      # flutter_secure_storage for tokens
│   │   └── local_db.dart            # Drift (SQLite) for offline drafts
│   ├── theme/
│   │   └── app_theme.dart
│   └── utils/
│       ├── qr_scanner.dart          # mobile_scanner
│       └── pdf_viewer.dart
├── features/
│   ├── auth/
│   │   ├── screens/
│   │   │   ├── login_screen.dart
│   │   │   └── mfa_screen.dart
│   │   ├── blocs/
│   │   │   └── auth_bloc.dart
│   │   └── repositories/
│   │       └── auth_repository.dart
│   ├── applications/
│   │   ├── screens/
│   │   │   ├── application_list_screen.dart
│   │   │   ├── application_detail_screen.dart
│   │   │   └── application_form_screen.dart   # Dynamic form renderer
│   │   └── blocs/
│   │       └── application_bloc.dart
│   ├── approvals/
│   │   ├── screens/
│   │   │   ├── task_queue_screen.dart
│   │   │   └── task_detail_screen.dart
│   │   └── blocs/
│   │       └── task_bloc.dart
│   ├── certificates/
│   │   ├── screens/
│   │   │   ├── certificate_list_screen.dart
│   │   │   └── certificate_detail_screen.dart
│   │   └── blocs/
│   │       └── certificate_bloc.dart
│   ├── verify/
│   │   ├── screens/
│   │   │   ├── qr_scan_screen.dart
│   │   │   └── verification_result_screen.dart
│   │   └── blocs/
│   │       └── verify_bloc.dart
│   └── notifications/
│       ├── screens/
│       │   └── notification_list_screen.dart
│       └── services/
│           └── push_notification_service.dart  # FCM
├── shared/
│   ├── widgets/
│   │   ├── status_badge.dart
│   │   ├── timeline_widget.dart
│   │   ├── document_uploader.dart
│   │   └── pdf_viewer_widget.dart
│   └── models/           # Freezed data classes
│       ├── application.dart
│       ├── certificate.dart
│       └── task.dart
└── l10n/
    ├── app_en.arb
    ├── app_zh.arb
    └── app_ms.arb
```

---

### 15.2 Offline Draft Support

```dart
// Drift local database for offline drafts
@DriftDatabase(tables: [LocalDrafts, LocalAttachments])
class LocalDatabase extends _$LocalDatabase {
  // ...
}

@DataClassName('LocalDraft')
class LocalDrafts extends Table {
  TextColumn get id => text()();
  TextColumn get templateId => text()();
  TextColumn get cooType => text()();
  TextColumn get formDataJson => text()();
  DateTimeColumn get lastModified => dateTime()();
  BoolColumn get isSynced => boolean().withDefault(const Constant(false))();
  DateTimeColumn get createdAt => dateTime()();
}
```

---

### 15.3 Push Notification Setup

```dart
class PushNotificationService {
  Future<void> initialize() async {
    final fcm = FirebaseMessaging.instance;
    await fcm.requestPermission(alert: true, badge: true, sound: true);

    // Handle background messages
    FirebaseMessaging.onBackgroundMessage(_handleBackgroundMessage);

    // Handle foreground messages
    FirebaseMessaging.onMessage.listen((message) {
      _showLocalNotification(message);
    });

    // Deep link handling
    FirebaseMessaging.onMessageOpenedApp.listen((message) {
      _navigateToDeepLink(message.data['deep_link']);
    });
  }
}
```

---

### 15.4 Mobile Screens

| Screen | Description |
|--------|-------------|
| Login / MFA | Biometric unlock + TOTP/OTP |
| Dashboard | Pending tasks, recent applications, notifications |
| Application List | Filterable COO application list |
| New Application | JSON-schema-driven dynamic form (offline capable) |
| Task Queue | Approval queue with swipe actions |
| Task Detail | Review application, approve/reject/rework |
| Certificate List | Issued certificates with search |
| Certificate Detail | View PDF, download, share |
| QR Scanner | Scan COO QR code for public verification |
| Verification Result | Display cert validity with visual status |
| Notifications | In-app notification feed |
| Profile / Settings | MFA settings, language, push prefs |

---

## Module 16 — Multi-Tenant / Federation Support {#module-16}

### Phase 6

---

### 16.1 DB Schema

```prisma
model TenantConfig {
  id              String   @id @default(uuid())
  tenantId        String   @unique
  branding        Json     // { logo, primaryColor, appName, domain }
  features        Json     // Feature flags per tenant
  cooTypes        CooType[]
  defaultLanguage String   @default("en")
  supportedLang   String[] @default(["en"])
  timeZone        String   @default("Asia/Singapore")
  currency        String   @default("SGD")
  country         String   @default("SG")
  subscriptionPlan String
  subscriptionExpiry DateTime?
  customDomain    String?
  ssoConfig       Json?    // SSO provider configuration
  emailConfig     Json?    // SMTP config override
  paymentConfig   Json?    // Payment gateway config
  apiRateLimit    Int      @default(1000)
  storageQuotaGb  Int      @default(50)
  updatedAt       DateTime @updatedAt
}

model Federation {
  id           String   @id @default(uuid())
  name         String
  code         String   @unique
  type         FederationType
  isActive     Boolean  @default(true)
  config       Json
  createdAt    DateTime @default(now())

  tenants      FederationTenant[]
}

model FederationTenant {
  federationId String
  tenantId     String
  role         FederationRole @default(MEMBER)
  joinedAt     DateTime @default(now())

  federation   Federation @relation(fields: [federationId], references: [id])

  @@id([federationId, tenantId])
}

enum FederationType { ASEAN_SINGLE_WINDOW NATIONAL_PLATFORM CHAMBER_NETWORK }
enum FederationRole { ADMIN MEMBER OBSERVER }
```

---

### 16.2 Tenant Isolation Strategy

```typescript
// Prisma middleware — auto-inject tenantId filter
prisma.$use(async (params, next) => {
  const tenantId = AsyncLocalStorage.getStore()?.tenantId;
  if (!tenantId) throw new Error('Tenant context missing');

  const TENANT_SCOPED_MODELS = [
    'User', 'Organization', 'Membership', 'CooApplication',
    'CooCertificate', 'WorkflowDefinition', 'FormTemplate',
    'Notification', 'AuditLog', 'Invoice',
  ];

  if (TENANT_SCOPED_MODELS.includes(params.model)) {
    if (params.action === 'findMany' || params.action === 'findFirst') {
      params.args.where = { ...params.args.where, tenantId };
    }
    if (params.action === 'create') {
      params.args.data = { ...params.args.data, tenantId };
    }
  }

  return next(params);
});
```

---

## Module 17 — Compliance & Audit {#module-17}

### Phase 5

---

### 17.1 Audit Trail Coverage

Every state-changing action writes to `AuditLog`:

| Module | Audited Actions |
|--------|----------------|
| Auth | Login, logout, failed login, MFA enroll, password change |
| Organizations | Create, update, KYC status change, blacklist |
| Memberships | Apply, approve, reject, suspend, expire, renew |
| Applications | Create, submit, approve, reject, rework, issue |
| Certificates | Generate, revoke, amend, print, download |
| Payments | Invoice create, payment, refund |
| Admin | User create/edit, role assign, config change |
| Documents | Upload, download, delete, OCR result |
| Workflow | Step transition, SLA breach, delegation |

---

### 17.2 Data Retention Policy

```typescript
const RETENTION_POLICIES = {
  COO_CERTIFICATES:     { years: 7,  reason: 'Trade compliance' },
  AUDIT_LOGS:           { years: 7,  reason: 'Legal requirement' },
  APPLICATIONS:         { years: 7,  reason: 'Customs audit' },
  MEMBERSHIP_RECORDS:   { years: 5,  reason: 'Business records' },
  PAYMENTS:             { years: 7,  reason: 'Financial audit' },
  DOCUMENTS:            { years: 7,  reason: 'Documentary evidence' },
  SESSIONS:             { days: 90,  reason: 'Security review' },
  NOTIFICATIONS:        { days: 365, reason: 'Communication log' },
  VERIFICATION_LOGS:    { years: 3,  reason: 'Usage analytics' },
};
```

---

### 17.3 Compliance Report API

#### GET /api/v1/compliance/audit-summary

```json
{
  "period": { "from": "2024-01-01", "to": "2024-01-31" },
  "summary": {
    "totalActions": 15420,
    "uniqueUsers": 89,
    "failedLogins": 23,
    "suspiciousActivity": 2,
    "dataExports": 12,
    "configChanges": 8,
    "privilegeEscalations": 0
  },
  "topActions": [
    { "action": "COO_SUBMITTED", "count": 420 },
    { "action": "TASK_COMPLETED", "count": 380 }
  ]
}
```

---

## System Architecture Overview

```
                           ┌─────────────────────────────────────────┐
                           │           API Gateway (Kong/Nginx)       │
                           │    Rate limiting · Auth · Routing        │
                           └────────────┬──────────────┬─────────────┘
                                        │              │
                    ┌───────────────────┴──┐     ┌─────┴──────────────────┐
                    │    Web App (React)   │     │  Mobile App (Flutter)  │
                    │  Admin + Exporter    │     │   iOS + Android        │
                    └──────────────────────┘     └────────────────────────┘
                                        │
                    ┌───────────────────────────────────────────────────┐
                    │              Node.js Microservices                 │
                    │                                                    │
                    │  ┌──────────┐ ┌──────────┐ ┌─────────────────┐  │
                    │  │   Auth   │ │   Org    │ │   COO Issuance  │  │
                    │  │ Service  │ │ Service  │ │     Service     │  │
                    │  └──────────┘ └──────────┘ └─────────────────┘  │
                    │  ┌──────────┐ ┌──────────┐ ┌─────────────────┐  │
                    │  │ Workflow │ │  Rules   │ │  Notification   │  │
                    │  │ Service  │ │  Engine  │ │    Service      │  │
                    │  └──────────┘ └──────────┘ └─────────────────┘  │
                    │  ┌──────────┐ ┌──────────┐ ┌─────────────────┐  │
                    │  │   DMS    │ │   Cert   │ │    Payment      │  │
                    │  │ Service  │ │   Gen    │ │    Service      │  │
                    │  └──────────┘ └──────────┘ └─────────────────┘  │
                    └─────────────────────┬─────────────────────────────┘
                                          │
                    ┌─────────────────────┼─────────────────────────────┐
                    │                Infrastructure                      │
                    │                                                    │
                    │  ┌──────────┐ ┌──────────┐ ┌─────────────────┐  │
                    │  │PostgreSQL│ │  Redis   │ │  Object Store   │  │
                    │  │  Prisma  │ │  Cache   │ │  (MinIO/S3)     │  │
                    │  └──────────┘ └──────────┘ └─────────────────┘  │
                    │  ┌──────────┐ ┌──────────┐ ┌─────────────────┐  │
                    │  │ BullMQ   │ │Elasticsearch│ │    HSM/PKI    │  │
                    │  │  Queues  │ │  Search  │ │   Signing Key  │  │
                    │  └──────────┘ └──────────┘ └─────────────────┘  │
                    └────────────────────────────────────────────────────┘
```

---

## Appendix: Key Dependencies

| Layer | Package | Purpose |
|-------|---------|---------|
| API Framework | Fastify + @fastify/swagger | REST API + OpenAPI docs |
| ORM | Prisma | Database access + migrations |
| Authentication | passport-jwt, passport-local, passport-google-oauth20 | Auth strategies |
| Queue | BullMQ + Redis | Async job processing |
| PDF Generation | Puppeteer + html-pdf-node | Certificate PDF |
| QR Code | qrcode | QR generation |
| OCR | AWS Textract / Google Vision | Document OCR |
| Digital Signing | node-signpdf / @signpdf/signpdf | PDF signing (PAdES) |
| Validation | class-validator + Zod | DTO + runtime validation |
| Events | EventEmitter2 | Domain events |
| Email | AWS SES / Nodemailer | Transactional email |
| SMS | Twilio | SMS notifications |
| Push | firebase-admin (FCM) | Push notifications |
| File Storage | @aws-sdk/client-s3 / MinIO | Object storage |
| Virus Scan | ClamAV (node-clam) | Document scanning |
| BPMN Engine | Camunda Platform / Flowable (embedded) | Workflow execution |
| Rules Engine | json-rules-engine / Drools via REST | Origin rule evaluation |
| Flutter | flutter_bloc, dio, drift, mobile_scanner | Mobile app |
| Testing | Jest + Supertest + Playwright | Unit/E2E tests |

---

*End of Specification — Version 1.0*
*Total Phases: 6 | Estimated Duration: 60 weeks*
