import type { Locale, ModuleFlags, Role, TenantStatus, Vertical } from "./domain.ts";
import type { QuotaLevel } from "./metering.ts";
import type { Capability, Toggles } from "./rbac.ts";
import type { BusinessProfile } from "./schemas.ts";

export interface Me { userId: string; name: string; phone: string; role: Role; tenantId: string | null; tenantName: string | null; modules: ModuleFlags | null; locale: Locale; capabilities: Capability[] }
export interface TenantSummary { id: string; slug: string; name: string; vertical: Vertical; status: TenantStatus; customDomain: string | null }
export interface TenantDetail extends TenantSummary { defaultLocale: Locale; modules: ModuleFlags; profile: BusinessProfile; monthlyBudgetPaise: number; retainerPaise: number }
export interface TenantHealth extends TenantSummary {
  whatsapp: "connected" | "not_connected" | "error"; lastWebhookAt: string | null; failedWebhooks24h: number;
  leadsToday: number; leads7d: number; spentPaise: number; budgetPaise: number; quotaPercent: number; quotaLevel: QuotaLevel;
}
export interface CatalogItem { id: string; name: string; category: string; description: string; pricePaise: number; isActive: boolean; inStock: boolean }
export interface StaffMember { id: string; name: string; phone: string; role: Role; toggles: Toggles; isActive: boolean }
export interface AppHome { tenantName: string; leadsToday: number; openOrders: number; outOfStock: number; itemCount: number }

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

/** The one client used by both the website and the phone app. */
export function createApi(opts: { baseUrl: string; token?: () => Promise<string | null>; onUnauthorised?: () => void }) {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await opts.token?.();
    let res: Response;
    try {
      res = await fetch(`${opts.baseUrl}/api/v1${path}`, {
        method,
        headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch { throw new ApiError(0, "offline", "No connection"); }
    const data = (await res.json().catch(() => null)) as { error?: { code: string; message: string } } | null;
    if (!res.ok) {
      if (res.status === 401) opts.onUnauthorised?.();
      throw new ApiError(res.status, data?.error?.code ?? "error", data?.error?.message ?? "Something went wrong");
    }
    return data as T;
  }
  return {
    requestCode: (phone: string) => call<{ ok: true }>("POST", "/auth/code", { phone }),
    verifyCode: (phone: string, code: string, client: "web" | "mobile") => call<{ me: Me; token?: string }>("POST", "/auth/verify", { phone, code, client }),
    logout: () => call<{ ok: true }>("POST", "/auth/logout", {}),
    me: () => call<Me>("GET", "/me"),
    setLocale: (locale: Locale) => call<{ ok: true }>("PATCH", "/me", { locale }),
    home: () => call<AppHome>("GET", "/home"),
    health: () => call<TenantHealth[]>("GET", "/health/tenants"),
    createTenant: (input: unknown) => call<{ id: string }>("POST", "/tenants", input),
    updateTenant: (id: string, input: unknown) => call<{ ok: true }>("PATCH", `/tenants/${id}`, input),
    saveProfile: (id: string, input: unknown) => call<{ ok: true }>("PUT", `/tenants/${id}/profile`, input),
    catalog: (id: string) => call<CatalogItem[]>("GET", `/tenants/${id}/catalog`),
    createItem: (id: string, input: unknown) => call<{ id: string }>("POST", `/tenants/${id}/catalog`, input),
    updateItem: (id: string, itemId: string, input: unknown) => call<{ ok: true }>("PATCH", `/tenants/${id}/catalog/${itemId}`, input),
    setStock: (id: string, itemId: string, inStock: boolean) => call<{ ok: true }>("PUT", `/tenants/${id}/catalog/${itemId}/stock`, { inStock }),
    staff: (id: string) => call<StaffMember[]>("GET", `/tenants/${id}/staff`),
    createStaff: (id: string, input: unknown) => call<{ id: string }>("POST", `/tenants/${id}/staff`, input),
    updateStaff: (id: string, userId: string, input: unknown) => call<{ ok: true }>("PATCH", `/tenants/${id}/staff/${userId}`, input),
    testPush: () => call<{ sent: number }>("POST", "/push/test", {}),
    subscribePush: (sub: unknown) => call<{ ok: true }>("POST", "/push", sub),
  };
}
export type Api = ReturnType<typeof createApi>;
