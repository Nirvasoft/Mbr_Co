import { PrismaClient } from '@prisma/client';
import { TenantContext } from './tenant-context';

// ── Tenant-scoped models (auto-inject tenantId on read/create) ─────────────
const TENANT_SCOPED_MODELS = new Set([
  'User',
  'Organization',
  'Membership',
  'CooApplication',
  'CooCertificate',
  'WorkflowDefinition',
  'FormTemplate',
  'Notification',
  'AuditLog',
  'Invoice',
]);

// ── Prisma client with $extends tenant isolation (Prisma v5) ───────────────
function buildPrismaClient() {
  const base = new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['warn', 'error'] // remove 'query' to reduce noise; re-add if debugging
        : ['warn', 'error'],
  });

  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          // Only inject on tenant-scoped models
          if (!model || !TENANT_SCOPED_MODELS.has(model)) {
            return query(args);
          }

          const tenantId = TenantContext.get();

          // If no tenant context (e.g. startup jobs, seeding), pass through
          if (!tenantId) {
            return query(args);
          }

          // Auto-inject tenantId WHERE clause for read operations
          if (
            operation === 'findMany'   ||
            operation === 'findFirst'  ||
            operation === 'findFirstOrThrow' ||
            operation === 'count'      ||
            operation === 'aggregate'
          ) {
            args = {
              ...args,
              where: { ...((args as any).where ?? {}), tenantId },
            };
          }

          // Auto-inject tenantId in data for write operations
          if (operation === 'create') {
            (args as any).data = { ...((args as any).data ?? {}), tenantId };
          }

          if (operation === 'createMany') {
            const data = (args as any).data;
            if (Array.isArray(data)) {
              (args as any).data = data.map((d: any) => ({ ...d, tenantId }));
            }
          }

          return query(args);
        },
      },
    },
  });
}

type ExtendedPrismaClient = ReturnType<typeof buildPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prisma: ExtendedPrismaClient;
};

export const prisma: ExtendedPrismaClient =
  globalForPrisma.prisma ?? buildPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export async function connectDatabase(): Promise<void> {
  await (prisma as any).$connect();
}

export async function disconnectDatabase(): Promise<void> {
  await (prisma as any).$disconnect();
}
