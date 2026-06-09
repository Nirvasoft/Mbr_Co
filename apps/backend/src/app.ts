import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './common/config/auth.config';
import { tenantResolveMiddleware } from './common/middleware/tenant-resolve.middleware';
import { authRouter } from './modules/auth/auth.controller';
import { orgRouter } from './modules/organization/organization.controller';
import { membershipRouter } from './modules/membership/membership.controller';
import { formTemplateRouter, applicationRouter, fieldLibraryRouter } from './modules/form-engine/form-engine.controller';
import { taskRouter, workflowRouter, applicationWorkflowRouter, delegationRouter } from './modules/workflow/workflow.controller';
import { rulesRouter } from './modules/rules/rules.controller';
import { dmsRouter } from './modules/dms/dms.controller';
import { certificatesRouter } from './modules/certificates/certificate.controller';
import { signaturesRouter } from './modules/signatures/signatures.controller';
import { publicVerifyRouter, fraudAlertAdminRouter } from './modules/public-verify/public-verify.controller'; // Module 9
import { billingRouter, webhookRouter } from './modules/billing/billing.controller'; // Module 10
import { notificationsRouter } from './modules/notifications/notifications.controller'; // Module 11
import { adminRouter } from './modules/admin/admin.controller';                         // Module 12
import { reportsRouter } from './modules/reports/reports.controller';                   // Module 13
import { integrationRouter, customsIntegrationRouter } from './modules/integration/integration.controller'; // Module 14
import { tenantRouter, federationRouter } from './modules/tenant/tenant.controller';                       // Module 16
import { complianceRouter } from './modules/compliance/compliance.controller';                             // Module 17
import { logger } from './common/utils/logger';

export function createApp() {
  const app = express();

  // ---- Security ----
  app.use(helmet());
  app.set('trust proxy', 1); // Required for correct IP behind reverse proxy

  // ---- CORS ----
  app.use(
    cors({
      origin: config.frontendUrl,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-tenant-id', 'x-tenant-code'],
    }),
  );

  // ---- Body parsing ----
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  // ---- Logging ----
  app.use(
    morgan('combined', {
      stream: { write: (msg) => logger.info(msg.trim()) },
      skip: (req) => req.url === '/health',
    }),
  );

  // ---- Tenant resolution ----
  app.use(tenantResolveMiddleware);

  // ---- Health check ----
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // ---- Routes ----
  const prefix = config.apiPrefix;
  app.use(`${prefix}/auth`, authRouter);
  app.use(`${prefix}/organizations`, orgRouter);
  app.use(`${prefix}/memberships`, membershipRouter);
  app.use(`${prefix}/form-templates`, formTemplateRouter);
  app.use(`${prefix}/applications`, applicationRouter);
  app.use(`${prefix}/applications/:id`, applicationWorkflowRouter); // Module 4: workflow history
  app.use(`${prefix}/tasks`, taskRouter);                           // Module 4: task queue
  app.use(`${prefix}/workflows`, workflowRouter);                   // Module 4: workflow definitions
  app.use(`${prefix}/delegation-rules`, delegationRouter);          // Module 4: OOO delegation rules
  app.use(`${prefix}/rules`, rulesRouter);                          // Module 5: Rules Engine
  app.use(`${prefix}/documents`, dmsRouter);                        // Module 6: Document Management
  app.use(`${prefix}/certificates`, certificatesRouter);             // Module 7: Certificate Generation
  app.use(`${prefix}/signatures`,   signaturesRouter);               // Module 8: Digital Signature
  app.use(`${prefix}/field-library`, fieldLibraryRouter);           // P2-4
  app.use('/api/public/v1',          publicVerifyRouter);            // Module 9: Public Verification (no auth)
  app.use(`${prefix}/fraud-alerts`,  fraudAlertAdminRouter);         // Module 9: Fraud Alert Admin
  app.use(prefix,                    billingRouter);                  // Module 10: Billing + webhook at /api/v1/payments/webhook/:gateway
  app.use(`${prefix}/notifications`, notificationsRouter);           // Module 11: Notifications & Communication
  app.use(`${prefix}/admin`,         adminRouter);                   // Module 12: Admin Portal (RBAC + Audit)
  app.use(`${prefix}/reports`,       reportsRouter);                 // Module 13: Reporting & Analytics
  app.use('/api/integration/v1',     customsIntegrationRouter);       // Module 14: Customs B2B API (API key auth)
  app.use(`${prefix}/integration`,   integrationRouter);              // Module 14: Webhook + Config + Batch Jobs
  app.use(`${prefix}/tenant`,        tenantRouter);                   // Module 16: Tenant Config
  app.use(`${prefix}/federations`,   federationRouter);               // Module 16: Federation
  app.use(`${prefix}/compliance`,    complianceRouter);               // Module 17: Compliance & Audit

  // ---- 404 handler ----
  app.use((_req, res) => {
    res.status(404).json({ status: 'error', code: 'NOT_FOUND', message: 'Route not found.' });
  });

  // ---- Global error handler ----
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error('Unhandled error', { message: err.message, stack: err.stack });
    res.status(500).json({ status: 'error', code: 'INTERNAL_ERROR', message: 'Internal server error.' });
  });

  return app;
}
