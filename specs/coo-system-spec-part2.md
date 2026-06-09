# COO / eCO Issuance System — Product Development Specification
## Part 2: Workflow Engine, Rules Engine, DMS, Certificate Generation & Digital Signature

---

## Module 4 — Workflow / BPMN Engine {#module-4}

### Phase 2

---

### 4.1 DB Schema

```prisma
model WorkflowDefinition {
  id              String   @id @default(uuid())
  tenantId        String
  code            String
  name            String
  description     String?
  version         Int      @default(1)
  cooType         CooType?
  bpmnXml         String   // BPMN 2.0 XML definition
  bpmnJson        Json     // Parsed BPMN for engine consumption
  status          WfStatus @default(DRAFT)
  isDefault       Boolean  @default(false)
  slaConfig       Json?    // SLA per step configuration
  escalationConfig Json?   // Escalation rules
  publishedAt     DateTime?
  publishedBy     String?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  steps           WorkflowStep[]
  instances       WorkflowInstance[]
  versions        WorkflowDefinitionVersion[]

  @@unique([tenantId, code, version])
}

model WorkflowStep {
  id              String    @id @default(uuid())
  definitionId    String
  stepKey         String
  stepType        StepType
  name            String
  description     String?
  roleIds         String[]  // Roles that can action this step
  isParallel      Boolean   @default(false)
  isOptional      Boolean   @default(false)
  slaHours        Int?      // SLA in hours (null = no SLA)
  escalationHours Int?      // Hours before escalation
  escalateToRoles String[]
  allowDelegation Boolean   @default(true)
  formSchema      Json?     // Additional fields for this step
  sortOrder       Int
  bpmnElementId   String    // Reference to BPMN element ID

  definition      WorkflowDefinition @relation(fields: [definitionId], references: [id])
}

model WorkflowInstance {
  id              String   @id @default(uuid())
  tenantId        String
  definitionId    String
  entityType      String   // "COO_APPLICATION"
  entityId        String
  status          WfInstanceStatus @default(ACTIVE)
  currentStepId   String?
  startedAt       DateTime @default(now())
  completedAt     DateTime?
  duration        Int?     // minutes
  variables       Json     @default("{}")  // Process variables
  history         Json     @default("[]")  // Step history log

  definition      WorkflowDefinition @relation(fields: [definitionId], references: [id])
  tasks           WorkflowTask[]
  transitions     WorkflowTransition[]
}

model WorkflowTask {
  id              String    @id @default(uuid())
  instanceId      String
  stepKey         String
  stepName        String
  stepType        StepType
  assigneeId      String?
  assigneeType    AssigneeType @default(USER)
  roleIds         String[]
  status          TaskStatus @default(PENDING)
  priority        TaskPriority @default(NORMAL)
  dueAt           DateTime?
  slaBreachedAt   DateTime?
  isSlaBreached   Boolean   @default(false)
  startedAt       DateTime?
  completedAt     DateTime?
  completedBy     String?
  action          TaskAction?
  remarks         String?
  delegatedTo     String?
  delegatedAt     DateTime?
  delegateReason  String?
  formData        Json?     // Step-specific form data
  metadata        Json?
  createdAt       DateTime  @default(now())

  instance        WorkflowInstance @relation(fields: [instanceId], references: [id])
  transitions     WorkflowTransition[]
}

model WorkflowTransition {
  id           String   @id @default(uuid())
  instanceId   String
  fromTaskId   String?
  toStepKey    String?
  action       TaskAction
  performedBy  String
  remarks      String?
  ruleResults  Json?    // Rule engine evaluation results
  createdAt    DateTime @default(now())

  instance     WorkflowInstance @relation(fields: [instanceId], references: [id])
  fromTask     WorkflowTask? @relation(fields: [fromTaskId], references: [id])
}

model DelegationRule {
  id            String   @id @default(uuid())
  tenantId      String
  userId        String   // Delegator
  delegateeId   String   // Who receives tasks
  roleIds       String[]
  startAt       DateTime
  endAt         DateTime
  reason        String?
  isActive      Boolean  @default(true)
  createdAt     DateTime @default(now())
}

enum WfStatus         { DRAFT PUBLISHED DEPRECATED }
enum WfInstanceStatus { ACTIVE COMPLETED CANCELLED SUSPENDED }
enum StepType         {
  START END REVIEW APPROVAL REJECTION REWORK
  PARALLEL_GATEWAY EXCLUSIVE_GATEWAY
  SYSTEM_TASK NOTIFICATION TIMER
}
enum TaskStatus       { PENDING ACTIVE IN_PROGRESS COMPLETED SKIPPED ESCALATED }
enum TaskPriority     { LOW NORMAL HIGH URGENT }
enum TaskAction       { APPROVE REJECT REWORK REQUEST_INFO DELEGATE ESCALATE REASSIGN }
enum AssigneeType     { USER ROLE QUEUE }
```

---

### 4.2 BPMN Workflow Example — Standard COO Approval

```xml
<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
             id="StandardCooApproval" targetNamespace="coo-system">
  <process id="coo_approval_process" isExecutable="true">

    <startEvent id="start" name="Application Submitted"/>

    <sequenceFlow id="sf1" sourceRef="start" targetRef="doc_check"/>

    <userTask id="doc_check" name="Document Verification"
              camunda:candidateGroups="DOCUMENT_OFFICER">
      <extensionElements>
        <camunda:taskListener event="create" class="SlaStartListener"/>
        <camunda:properties>
          <camunda:property name="slaHours" value="4"/>
          <camunda:property name="escalateToRole" value="SUPERVISOR"/>
        </camunda:properties>
      </extensionElements>
    </userTask>

    <sequenceFlow id="sf2" sourceRef="doc_check" targetRef="doc_gateway"/>

    <exclusiveGateway id="doc_gateway" name="Documents Complete?"/>
    <sequenceFlow id="sf3" sourceRef="doc_gateway" targetRef="request_docs">
      <conditionExpression>${documentCheck == 'INCOMPLETE'}</conditionExpression>
    </sequenceFlow>
    <sequenceFlow id="sf4" sourceRef="doc_gateway" targetRef="rules_check">
      <conditionExpression>${documentCheck == 'COMPLETE'}</conditionExpression>
    </sequenceFlow>

    <serviceTask id="rules_check" name="Origin Rules Validation"
                 camunda:class="OriginRulesEngineTask"/>

    <exclusiveGateway id="rules_gateway" name="Rules Passed?"/>
    <sequenceFlow sourceRef="rules_gateway" targetRef="ccb_review">
      <conditionExpression>${rulesResult == 'PASS'}</conditionExpression>
    </sequenceFlow>
    <sequenceFlow sourceRef="rules_gateway" targetRef="reject_task">
      <conditionExpression>${rulesResult == 'FAIL'}</conditionExpression>
    </sequenceFlow>

    <userTask id="ccb_review" name="CCB Review &amp; Approval"
              camunda:candidateGroups="CCB_OFFICER">
      <extensionElements>
        <camunda:properties>
          <camunda:property name="slaHours" value="8"/>
        </camunda:properties>
      </extensionElements>
    </userTask>

    <exclusiveGateway id="ccb_gateway" name="CCB Decision"/>
    <sequenceFlow sourceRef="ccb_gateway" targetRef="cert_generation">
      <conditionExpression>${ccbDecision == 'APPROVE'}</conditionExpression>
    </sequenceFlow>
    <sequenceFlow sourceRef="ccb_gateway" targetRef="rework_task">
      <conditionExpression>${ccbDecision == 'REWORK'}</conditionExpression>
    </sequenceFlow>
    <sequenceFlow sourceRef="ccb_gateway" targetRef="reject_task">
      <conditionExpression>${ccbDecision == 'REJECT'}</conditionExpression>
    </sequenceFlow>

    <serviceTask id="cert_generation" name="Certificate Generation"
                 camunda:class="CertificateGenerationTask"/>

    <serviceTask id="notify_issued" name="Notify Applicant — Issued"
                 camunda:class="NotificationTask"/>

    <endEvent id="end_approved" name="COO Issued"/>
    <endEvent id="end_rejected" name="Application Rejected"/>

  </process>
</definitions>
```

---

### 4.3 API Contract

#### GET /api/v1/tasks/my-queue

**Response 200:**
```json
{
  "data": {
    "total": 5,
    "items": [
      {
        "id": "task-uuid",
        "stepName": "Document Verification",
        "applicationNo": "APP-2024-SG-001234",
        "cooType": "FORM_D",
        "orgName": "ABC Trading Pte Ltd",
        "priority": "URGENT",
        "assignedAt": "2024-01-15T09:00:00Z",
        "dueAt": "2024-01-15T13:00:00Z",
        "isSlaBreached": false,
        "slaRemainingMinutes": 180,
        "availableActions": ["APPROVE", "REJECT", "REQUEST_INFO", "DELEGATE"]
      }
    ]
  }
}
```

---

#### POST /api/v1/tasks/:id/action

**Request:**
```json
{
  "action": "APPROVE",
  "remarks": "All documents verified. Goods comply with ASEAN origin rules.",
  "formData": {
    "verificationNotes": "Invoice and packing list match declared goods",
    "originComplianceConfirmed": true
  }
}
```

**Response 200:**
```json
{
  "status": "success",
  "data": {
    "taskId": "task-uuid",
    "action": "APPROVE",
    "nextStep": {
      "stepName": "CCB Review & Approval",
      "assignedTo": "Role: CCB_OFFICER",
      "dueAt": "2024-01-15T21:00:00Z"
    },
    "applicationStatus": "UNDER_REVIEW"
  }
}
```

---

#### POST /api/v1/tasks/:id/delegate

**Request:**
```json
{
  "delegateToUserId": "user-uuid",
  "reason": "Out of office — covering officer",
  "expiresAt": "2024-01-20T17:00:00Z"
}
```

---

#### GET /api/v1/applications/:id/workflow-history

**Response 200:**
```json
{
  "data": {
    "applicationNo": "APP-2024-SG-001234",
    "workflowDefinition": "Standard COO Approval v2",
    "status": "UNDER_REVIEW",
    "timeline": [
      {
        "step": "Application Submitted",
        "completedAt": "2024-01-15T08:00:00Z",
        "performedBy": { "name": "John Tan", "role": "EXPORTER" },
        "action": null,
        "duration": null
      },
      {
        "step": "Document Verification",
        "completedAt": "2024-01-15T10:30:00Z",
        "performedBy": { "name": "Mary Lim", "role": "DOCUMENT_OFFICER" },
        "action": "APPROVE",
        "remarks": "All supporting documents verified",
        "duration": "2h 30m",
        "slaMet": true
      },
      {
        "step": "Origin Rules Validation",
        "completedAt": "2024-01-15T10:31:00Z",
        "performedBy": { "name": "System", "role": "SYSTEM" },
        "action": "PASS",
        "ruleResults": { "rvcResult": "PASS", "ctcResult": "PASS" },
        "duration": "1m"
      }
    ]
  }
}
```

---

### 4.4 SLA Timer & Escalation Logic

```typescript
// Runs every 15 minutes
class SlaMonitorJob {
  async run(): Promise<void> {
    const breachedTasks = await this.prisma.workflowTask.findMany({
      where: {
        status: { in: ['PENDING', 'ACTIVE', 'IN_PROGRESS'] },
        dueAt: { lte: new Date() },
        isSlaBreached: false,
      },
    });

    for (const task of breachedTasks) {
      await this.prisma.workflowTask.update({
        where: { id: task.id },
        data: { isSlaBreached: true, slaBreachedAt: new Date() },
      });

      // Escalate: notify supervisor, change priority to URGENT
      await this.escalationService.escalate(task);
      await this.notificationService.sendSlaBreachAlert(task);
    }
  }
}
```

---

## Module 5 — Rules Engine {#module-5}

### Phase 2

---

### 5.1 DB Schema

```prisma
model RuleSet {
  id          String    @id @default(uuid())
  tenantId    String
  code        String
  name        String
  description String?
  type        RuleSetType
  version     Int       @default(1)
  status      RuleStatus @default(DRAFT)
  dmnXml      String?   // DMN XML for visual rules
  rules       Json      // Rule definitions array
  publishedAt DateTime?
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  ruleEntries RuleEntry[]

  @@unique([tenantId, code, version])
}

model RuleEntry {
  id          String   @id @default(uuid())
  ruleSetId   String
  priority    Int      // Lower = higher priority
  name        String
  description String?
  conditions  Json     // Array of condition objects
  actions     Json     // Array of action objects
  isActive    Boolean  @default(true)
  metadata    Json?

  ruleSet     RuleSet  @relation(fields: [ruleSetId], references: [id])
}

model HsCodeRule {
  id              String   @id @default(uuid())
  tenantId        String
  tradeAgreement  String   // "ASEAN", "RCEP", "CSFTA", etc.
  hsChapter       String
  hsCode          String?  // Specific HS code (null = chapter-level)
  originCriteria  String[] // ["WO", "CTC", "RVC"]
  rvcThreshold    Float?   // Min RVC % required
  ctcLevel        CtcLevel?
  psrRule         String?  // Product Specific Rule text
  exceptionRule   String?
  effectiveFrom   DateTime
  effectiveTo     DateTime?
  sourceDocument  String?  // Reference to official rule document
  createdAt       DateTime @default(now())

  @@index([tradeAgreement, hsCode])
}

model CountryRule {
  id            String   @id @default(uuid())
  tenantId      String
  fromCountry   String
  toCountry     String
  tradeAgreement String?
  status        CountryRuleStatus
  restrictions  Json?   // Embargo, sanctions details
  preferentialRate Decimal? @db.Decimal(6,4)
  effectiveFrom DateTime
  effectiveTo   DateTime?
  createdAt     DateTime @default(now())
}

model RvcCalculation {
  id            String   @id @default(uuid())
  applicationId String
  hsCode        String
  method        RvcMethod  // BUILD_DOWN or BUILD_UP
  fobValue      Decimal    @db.Decimal(15,2)
  cifValue      Decimal?   @db.Decimal(15,2)
  nonOrigMaterials Decimal @db.Decimal(15,2)
  origMaterials Decimal    @db.Decimal(15,2)
  rvcPercentage Decimal    @db.Decimal(6,4)
  requiredRvc   Decimal    @db.Decimal(6,4)
  isPassed      Boolean
  calculationLog Json
  createdAt     DateTime   @default(now())

  @@index([applicationId])
}

enum RuleSetType    { ORIGIN_VALIDATION RVC_CALCULATION AUTO_APPROVAL FEE_CALCULATION ROUTING }
enum RuleStatus     { DRAFT ACTIVE DEPRECATED }
enum CtcLevel       { CC CS CH }
enum RvcMethod      { BUILD_DOWN BUILD_UP NET_COST }
enum CountryRuleStatus { OPEN RESTRICTED EMBARGO SUSPENDED }
```

---

### 5.2 Rules Engine Core Logic

```typescript
// Rule evaluation engine using JSON Logic
class RulesEngineService {
  async evaluateOriginCompliance(
    applicationId: string,
    formData: CooFormData
  ): Promise<OriginRuleResult> {
    const results: ItemRuleResult[] = [];

    for (const item of formData.goods_table) {
      const hsRule = await this.getHsCodeRule(
        item.hs_code,
        formData.destination_country,
        formData.trade_agreement
      );

      if (!hsRule) {
        results.push({ itemNo: item.item_no, status: 'NO_RULE', message: 'No rule found for HS code' });
        continue;
      }

      // Check applicable criteria
      const criteriaResults = await Promise.all([
        this.checkWhollyObtained(item, formData.origin_country),
        this.checkCtcRule(item, hsRule),
        this.calculateRvc(item, hsRule),
      ]);

      const passed = criteriaResults.some(r => r.passed);
      results.push({
        itemNo: item.item_no,
        hsCode: item.hs_code,
        status: passed ? 'PASS' : 'FAIL',
        criteria: criteriaResults,
        applicableCriterion: criteriaResults.find(r => r.passed)?.type || null,
        message: passed ? 'Complies with origin rules' : 'Does not satisfy any origin criteria',
      });
    }

    return {
      applicationId,
      overallStatus: results.every(r => r.status === 'PASS') ? 'PASS' : 'FAIL',
      items: results,
      evaluatedAt: new Date(),
    };
  }

  // RVC Build-Down Method
  // RVC = ((FOB - VNM) / FOB) × 100
  async calculateRvcBuildDown(item: GoodsItem): Promise<RvcResult> {
    const fob = item.invoice_value;
    const vnm = await this.getVerifiedNonOriginatingMaterials(item);
    const rvc = ((fob - vnm) / fob) * 100;
    return { method: 'BUILD_DOWN', rvc, fob, vnm };
  }
}
```

---

### 5.3 API Contract

#### POST /api/v1/rules/evaluate-origin

**Request:**
```json
{
  "applicationId": "app-uuid",
  "tradeAgreement": "ASEAN_ATIGA",
  "originCountry": "SG",
  "destinationCountry": "MY",
  "goods": [
    {
      "itemNo": 1,
      "hsCode": "6110.20",
      "description": "Knitted cotton sweaters",
      "fobValue": 5000.00,
      "currency": "USD",
      "declaredCriterion": "RVC_40"
    }
  ]
}
```

**Response 200:**
```json
{
  "data": {
    "overallStatus": "PASS",
    "tradeAgreement": "ASEAN_ATIGA",
    "items": [
      {
        "itemNo": 1,
        "hsCode": "6110.20",
        "status": "PASS",
        "applicableCriterion": "RVC_40",
        "criteria": {
          "whollyObtained": { "applicable": false, "reason": "Contains imported materials" },
          "ctc": { "applicable": true, "level": "CS", "result": "PASS", "detail": "Change in HS subheading" },
          "rvc": {
            "applicable": true,
            "method": "BUILD_DOWN",
            "fobValue": 5000.00,
            "nonOriginMaterials": 2500.00,
            "calculatedRvc": 50.0,
            "requiredRvc": 40.0,
            "result": "PASS",
            "margin": 10.0
          }
        },
        "psrRule": "CC or RVC 40%"
      }
    ],
    "evaluatedAt": "2024-01-15T10:00:00Z",
    "ruleSetVersion": "ATIGA_2024_v3"
  }
}
```

---

#### GET /api/v1/rules/hs-codes/search?q=6110&chapter=61&lang=en

**Response 200:**
```json
{
  "data": [
    {
      "hsCode": "6110.20",
      "description": "Of cotton",
      "parentCode": "6110",
      "level": 4,
      "rules": {
        "ASEAN_ATIGA": { "criteria": "CC or RVC 40%", "rvcThreshold": 40 },
        "RCEP": { "criteria": "CC or RVC 40% or CTH", "rvcThreshold": 40 }
      }
    }
  ]
}
```

---

## Module 6 — Document Management System {#module-6}

### Phase 3

---

### 6.1 DB Schema

```prisma
model Document {
  id              String    @id @default(uuid())
  tenantId        String
  orgId           String?
  applicationId   String?
  type            DocType
  subType         String?
  name            String
  originalName    String
  description     String?
  fileKey         String    // Object storage key
  fileUrl         String?   // Signed URL (computed, not stored)
  mimeType        String
  sizeBytes       BigInt
  checksum        String    // SHA-256
  isEncrypted     Boolean   @default(true)
  encryptionKeyId String?
  version         Int       @default(1)
  status          DocStatus @default(ACTIVE)
  isVirusSafe     Boolean?
  virusScanAt     DateTime?
  virusScanResult Json?
  ocrStatus       OcrStatus @default(PENDING)
  ocrText         String?   @db.Text
  ocrData         Json?     // Structured extracted fields
  ocrConfidence   Float?
  aiClassification String?
  duplicateOf     String?
  tags            String[]
  metadata        Json      @default("{}")
  retentionPolicy String?
  retainUntil     DateTime?
  uploadedBy      String
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt
  deletedAt       DateTime?

  application     CooApplication? @relation(fields: [applicationId], references: [id])
  versions        DocumentVersion[]
  accessLogs      DocumentAccess[]
}

model DocumentVersion {
  id          String   @id @default(uuid())
  documentId  String
  version     Int
  fileKey     String
  sizeBytes   BigInt
  checksum    String
  uploadedBy  String
  changeNote  String?
  createdAt   DateTime @default(now())

  document    Document @relation(fields: [documentId], references: [id])
}

model DocumentAccess {
  id          String   @id @default(uuid())
  documentId  String
  userId      String
  action      DocAction
  ipAddress   String?
  userAgent   String?
  createdAt   DateTime @default(now())

  document    Document @relation(fields: [documentId], references: [id])
}

enum DocType {
  INVOICE PACKING_LIST BL_AWB CUSTOMS_DECL
  MANUFACTURING_DECL SUPPLIER_DECL IMPORT_PERMIT
  EXPORT_LICENSE TEST_REPORT CERTIFICATE_ANALYSIS
  BUSINESS_REG MEMBERSHIP_CERT COO_CERT
  OTHER
}

enum DocStatus { ACTIVE ARCHIVED DELETED REPLACED }
enum OcrStatus { PENDING PROCESSING COMPLETED FAILED SKIPPED }
enum DocAction { VIEW DOWNLOAD UPLOAD REPLACE DELETE SHARE }
```

---

### 6.2 API Contract

#### POST /api/v1/documents/upload

**Request (multipart/form-data):**
```
file: [binary]
type: INVOICE
applicationId: app-uuid
orgId: org-uuid
name: Invoice INV-2024-001
description: Commercial invoice for shipment
```

**Response 201:**
```json
{
  "status": "success",
  "data": {
    "id": "doc-uuid",
    "name": "Invoice INV-2024-001",
    "type": "INVOICE",
    "fileKey": "tenants/sg/docs/2024/01/abc123.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 245678,
    "checksum": "sha256:abc...",
    "status": "ACTIVE",
    "virusScanStatus": "PENDING",
    "ocrStatus": "PENDING",
    "viewUrl": "https://storage.coo.system/signed-url/abc?expires=1234567890"
  }
}
```

---

#### GET /api/v1/documents/:id/ocr-result

**Response 200:**
```json
{
  "data": {
    "documentId": "doc-uuid",
    "ocrStatus": "COMPLETED",
    "confidence": 0.94,
    "extractedFields": {
      "invoice_number": "INV-2024-001",
      "invoice_date": "2024-01-10",
      "seller_name": "ABC Trading Pte Ltd",
      "buyer_name": "XYZ Import Co.",
      "total_amount": 5000.00,
      "currency": "USD",
      "goods": [
        { "description": "Knitted cotton sweaters", "quantity": 500, "unit_price": 10.00 }
      ]
    },
    "rawText": "COMMERCIAL INVOICE\nInvoice No: INV-2024-001...",
    "pages": 2,
    "processedAt": "2024-01-15T10:05:00Z"
  }
}
```

---

### 6.3 Server-side Architecture

```
src/modules/dms/
├── dms.controller.ts
├── dms.service.ts
├── services/
│   ├── storage.service.ts       # MinIO/S3 adapter
│   ├── virus-scan.service.ts    # ClamAV integration
│   ├── ocr.service.ts           # Tesseract/Google Vision/AWS Textract
│   ├── ai-classifier.service.ts # Document type auto-detection
│   ├── pdf-merge.service.ts     # PDF manipulation
│   ├── duplicate-detect.service.ts # Perceptual hash comparison
│   └── retention.service.ts     # Retention policy enforcement
└── processors/
    ├── document-upload.processor.ts  # BullMQ queue processor
    ├── virus-scan.processor.ts
    └── ocr.processor.ts
```

---

## Module 7 — COO Certificate Generation Engine {#module-7}

### Phase 3

---

### 7.1 DB Schema

```prisma
model CertificateTemplate {
  id              String    @id @default(uuid())
  tenantId        String
  cooType         CooType
  name            String
  description     String?
  version         Int       @default(1)
  status          TemplateStatus @default(DRAFT)
  htmlTemplate    String    @db.Text   // Handlebars HTML template
  cssStyles       String    @db.Text
  pageConfig      Json      // Paper size, orientation, margins
  qrConfig        Json      // QR placement, size, data format
  barcodeConfig   Json?
  watermarkConfig Json?
  sealConfig      Json?     // Digital seal placement
  signatoryConfig Json      // Signatory block config
  i18nSupport     Boolean   @default(false)
  languages       String[]  @default(["en"])
  isDefault       Boolean   @default(false)
  publishedAt     DateTime?
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt
}

model CooCertificate {
  id              String    @id @default(uuid())
  tenantId        String
  applicationId   String    @unique
  templateId      String
  certificateNo   String    @unique
  serialNo        String    @unique
  status          CertStatus @default(ISSUED)
  issuedAt        DateTime  @default(now())
  issuedBy        String
  validFrom       DateTime
  validTo         DateTime?
  fileKey         String    // Generated PDF key
  fileKeyStamped  String?   // Signed/stamped version
  thumbnailKey    String?
  qrCodeData      String    // QR payload
  qrCodeKey       String    // QR image key
  barcodeValue    String?
  digitalSignatureId String?
  isAmended       Boolean   @default(false)
  amendmentOf     String?
  amendmentReason String?
  isRevoked       Boolean   @default(false)
  revokedAt       DateTime?
  revokedBy       String?
  revokeReason    String?
  printCount      Int       @default(0)
  downloadCount   Int       @default(0)
  verificationCount Int     @default(0)
  language        String    @default("en")
  createdAt       DateTime  @default(now())

  application     CooApplication @relation(fields: [applicationId], references: [id])
  template        CertificateTemplate @relation(fields: [templateId], references: [id])
  verifications   CertVerification[]
  printJobs       PrintJob[]
}

model CertVerification {
  id            String   @id @default(uuid())
  certificateId String?
  certificateNo String
  verifiedAt    DateTime @default(now())
  verifierIp    String
  verifierAgent String?
  method        VerifyMethod
  result        VerifyResult
  resultDetail  Json?
  isPublic      Boolean  @default(true)
}

model PrintJob {
  id            String    @id @default(uuid())
  certificateId String
  requestedBy   String
  copies        Int       @default(1)
  purpose       String?
  status        PrintStatus @default(QUEUED)
  printedAt     DateTime?
  createdAt     DateTime  @default(now())
}

enum CertStatus    { ISSUED AMENDED REVOKED EXPIRED }
enum TemplateStatus { DRAFT PUBLISHED DEPRECATED }
enum VerifyMethod  { QR_SCAN CERT_NO_LOOKUP API }
enum VerifyResult  { VALID INVALID REVOKED EXPIRED NOT_FOUND }
enum PrintStatus   { QUEUED PRINTING DONE FAILED }
```

---

### 7.2 Certificate Generation Logic

```typescript
class CertificateGenerationService {
  async generateCertificate(applicationId: string): Promise<CooCertificate> {
    const application = await this.getApplicationWithDetails(applicationId);
    const template = await this.getTemplate(application.templateId);

    // 1. Generate unique certificate/serial number
    const certificateNo = await this.serialNumberService.generate(
      application.cooType,
      application.tenantId
    );
    // Format: SG-FORM-D-2024-001234 or SG-RCEP-2024-001235

    // 2. Prepare template data
    const templateData = this.mapFormDataToTemplate(application.formData, certificateNo);

    // 3. Render HTML via Handlebars
    const html = await this.handlebars.compile(template.htmlTemplate)(templateData);

    // 4. Generate PDF via Puppeteer
    const pdfBuffer = await this.puppeteer.generatePdf(html, {
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' },
    });

    // 5. Generate QR code
    const qrPayload = this.buildQrPayload(certificateNo, application);
    const qrBuffer = await QRCode.toBuffer(qrPayload, { width: 150, errorCorrectionLevel: 'H' });

    // 6. Embed QR code into PDF
    const pdfWithQr = await this.pdfService.embedImage(pdfBuffer, qrBuffer, template.qrConfig);

    // 7. Apply watermark if configured
    const finalPdf = template.watermarkConfig
      ? await this.pdfService.addWatermark(pdfWithQr, template.watermarkConfig)
      : pdfWithQr;

    // 8. Store PDF
    const fileKey = await this.storageService.upload(finalPdf, `certs/${certificateNo}.pdf`);

    // 9. Create certificate record
    return this.prisma.cooCertificate.create({ data: { ... } });
  }

  private buildQrPayload(certNo: string, app: CooApplication): string {
    // Compact, tamper-evident payload
    return JSON.stringify({
      v: 1,                          // payload version
      c: certNo,                     // certificate number
      t: app.cooType,                // COO type
      o: app.formData.origin_country,
      d: app.formData.destination_country,
      dt: app.formData.shipment_date,
      h: this.hash(certNo + app.id), // integrity hash
    });
  }
}
```

---

### 7.3 API Contract

#### POST /api/v1/certificates/generate (System/Admin)

**Request:**
```json
{ "applicationId": "app-uuid" }
```

**Response 201:**
```json
{
  "data": {
    "id": "cert-uuid",
    "certificateNo": "SG-FORM-D-2024-001234",
    "serialNo": "SG-2024-000001234",
    "status": "ISSUED",
    "issuedAt": "2024-01-15T11:00:00Z",
    "downloadUrl": "/api/v1/certificates/cert-uuid/download",
    "qrCodeUrl": "/api/v1/certificates/cert-uuid/qr",
    "verifyUrl": "https://verify.coo.system/SG-FORM-D-2024-001234"
  }
}
```

---

#### GET /api/v1/certificates/:certNo/verify (Public)

**Response 200:**
```json
{
  "data": {
    "certificateNo": "SG-FORM-D-2024-001234",
    "result": "VALID",
    "cooType": "FORM_D",
    "issuer": "Singapore Customs",
    "issuedAt": "2024-01-15T11:00:00Z",
    "exporter": "ABC Trading Pte Ltd",
    "consignee": "XYZ Import Co.",
    "originCountry": "SG",
    "destinationCountry": "MY",
    "goods": [
      { "hsCode": "6110.20", "description": "Knitted cotton sweaters", "quantity": "500 PCS" }
    ],
    "verifiedAt": "2024-01-16T08:00:00Z"
  }
}
```

---

## Module 8 — Digital Signature & Security {#module-8}

### Phase 3

---

### 8.1 DB Schema

```prisma
model DigitalSignature {
  id              String    @id @default(uuid())
  tenantId        String
  entityType      String    // "COO_CERTIFICATE" | "MEMBERSHIP_CERT"
  entityId        String
  signerUserId    String?
  signerOrgId     String?
  signerName      String
  signerDn        String    // X.509 DN
  certificateSerial String
  issuerDn        String
  algorithm       String    // "SHA256withRSA"
  signatureValue  String    @db.Text  // Base64 encoded
  signatureHash   String
  timestamp       DateTime
  timestampToken  String?   @db.Text  // RFC 3161 TST
  timestampSource String?   // TSA URL
  pdfSignedKey    String?   // Signed PDF location
  isValid         Boolean   @default(true)
  verifiedAt      DateTime?
  verificationResult Json?
  revokedAt       DateTime?
  revokeReason    String?
  ltvData         Json?     // Long-term validation data (OCSP, CRL)
  createdAt       DateTime  @default(now())

  @@index([entityType, entityId])
}

model SigningCertificate {
  id              String   @id @default(uuid())
  tenantId        String
  orgId           String?
  userId          String?
  type            CertType
  subjectDn       String
  issuerDn        String
  serialNumber    String
  algorithm       String
  publicKeyPem    String   @db.Text
  thumbprint      String   @unique
  validFrom       DateTime
  validTo         DateTime
  isRevoked       Boolean  @default(false)
  ocspUrl         String?
  crlUrl          String?
  issuedBy        String   // CA name
  createdAt       DateTime @default(now())

  @@index([tenantId, thumbprint])
}

enum CertType { PERSONAL_SIGNING ORG_SIGNING ESEAL SERVER }
```

---

### 8.2 Digital Signing Service

```typescript
class DigitalSigningService {
  // Sign a COO certificate PDF using HSM or software key
  async signCertificate(certId: string, signatoryId: string): Promise<DigitalSignature> {
    const cert = await this.getCertificate(certId);
    const pdfBuffer = await this.storageService.get(cert.fileKey);
    const signingKey = await this.keyService.getSigningKey(signatoryId);

    // 1. Create PDF signature (PAdES-LTV)
    const signedPdf = await this.pdfSigner.sign(pdfBuffer, {
      p12: signingKey.p12Buffer,
      passphrase: signingKey.passphrase,
      reason: `Certificate of Origin ${cert.certificateNo}`,
      location: 'Singapore',
      signingTime: new Date(),
      tsa: process.env.TSA_URL,       // RFC 3161 timestamp
      ltv: true,                       // Long-term validation
    });

    // 2. Get RFC 3161 timestamp token
    const tsToken = await this.timestampService.getToken(signedPdf);

    // 3. Store signed PDF
    const signedKey = await this.storageService.upload(signedPdf, `certs/signed/${cert.certificateNo}.pdf`);

    // 4. Record signature
    const sigRecord = await this.prisma.digitalSignature.create({ ... });

    // 5. Update certificate record
    await this.prisma.cooCertificate.update({
      where: { id: certId },
      data: { fileKeyStamped: signedKey, digitalSignatureId: sigRecord.id }
    });

    return sigRecord;
  }

  async verifySignature(certId: string): Promise<VerificationResult> {
    const cert = await this.getCertificate(certId);
    const signedPdf = await this.storageService.get(cert.fileKeyStamped);

    return this.pdfSigner.verify(signedPdf, {
      checkRevocation: true,     // OCSP check
      checkTimestamp: true,
      checkTrustChain: true,
      trustedCAs: this.config.trustedCAs,
    });
  }
}
```

---

*End of Part 2 — Continues in Part 3 with Public Verification Portal, Payment & Billing, Notifications, Admin Portal, Reporting, Integration Layer, Mobile App, Multi-tenant, and Compliance & Audit.*
