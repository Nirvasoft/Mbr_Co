import { AsyncLocalStorage } from 'async_hooks';

interface TenantStore {
  tenantId: string;
}

/**
 * AsyncLocalStorage-based tenant context.
 *
 * Usage:
 *   // In middleware (once per request):
 *   TenantContext.run(tenantId, () => next());
 *
 *   // Anywhere downstream (service, Prisma extension):
 *   const tenantId = TenantContext.get();
 */
class TenantContextStore {
  private readonly storage = new AsyncLocalStorage<TenantStore>();

  /**
   * Binds tenantId to the current async execution context and runs `fn`.
   * The binding is automatically cleaned up when `fn` completes.
   */
  run<T>(tenantId: string, fn: () => T): T {
    return this.storage.run({ tenantId }, fn);
  }

  /**
   * Returns the tenantId for the current async context, or null if not set.
   */
  get(): string | null {
    return this.storage.getStore()?.tenantId ?? null;
  }
}

export const TenantContext = new TenantContextStore();
