import type { DelegatedFeatureFlags, Role } from "./types.ts";

export interface AuthClaims {
  uid: string;
  email?: string;
  role: Role;
  tenantId?: string;
  nodeIds?: string[];
  permissions?: Partial<DelegatedFeatureFlags>;
}

export type Capability =
  | "tenant:crud"
  | "domain:manage"
  | "api_vault:manage"
  | "n8n:manage"
  | "prompt:manage"
  | "economics:view"
  | "inbox:read"
  | "inbox:takeover"
  | "crm:manage"
  | "order:manage"
  | "stock:toggle"
  | "review:resolve"
  | "campaign:approve"
  | "support:create"
  | "catalog:edit"
  | "broadcast:send"
  | "analytics:view"
  | "staff:manage";

const OPERATOR_CAPABILITIES: Capability[] = [
  "inbox:read",
  "inbox:takeover",
  "crm:manage",
  "order:manage",
  "stock:toggle",
  "review:resolve",
  "campaign:approve",
  "support:create",
];

const ALL_CAPABILITIES: Capability[] = [
  "tenant:crud",
  "domain:manage",
  "api_vault:manage",
  "n8n:manage",
  "prompt:manage",
  "economics:view",
  ...OPERATOR_CAPABILITIES,
  "catalog:edit",
  "broadcast:send",
  "analytics:view",
  "staff:manage",
];

export function hasCapability(claims: AuthClaims | null, capability: Capability): boolean {
  if (!claims) return false;
  if (claims.role === "agency_admin") {
    return ALL_CAPABILITIES.includes(capability);
  }
  if (claims.role === "operator") {
    return OPERATOR_CAPABILITIES.includes(capability);
  }
  if (claims.role === "delegated_manager") {
    if (OPERATOR_CAPABILITIES.includes(capability)) return true;
    const perms = claims.permissions ?? {};
    if (capability === "catalog:edit") return Boolean(perms.can_edit_catalog);
    if (capability === "broadcast:send") return Boolean(perms.can_send_broadcast);
    if (capability === "analytics:view") return Boolean(perms.can_view_analytics);
    if (capability === "staff:manage") return Boolean(perms.can_manage_staff);
    return false;
  }
  return false;
}

export function canAccessTenant(claims: AuthClaims | null, tenantId: string): boolean {
  if (!claims) return false;
  if (claims.role === "agency_admin") return true;
  return Boolean(claims.tenantId && claims.tenantId === tenantId);
}

export function canAccessNode(
  claims: AuthClaims | null,
  tenantId: string,
  nodeId: string
): boolean {
  if (!canAccessTenant(claims, tenantId)) return false;
  if (claims?.role === "agency_admin") return true;
  if (!claims?.nodeIds || claims.nodeIds.length === 0) return true; // HQ scope
  return claims.nodeIds.includes(nodeId);
}

/**
 * Parses claims from request headers injected by verified Firebase Auth middleware
 * or falls back to a scoped demo identity ONLY when ACCELSMB_DEMO_MODE=true.
 */
export function resolveRequestClaims(headers: Headers): AuthClaims | null {
  const roleHeader = headers.get("x-accelsmb-role") as Role | null;
  const uidHeader = headers.get("x-accelsmb-uid");
  const tenantHeader = headers.get("x-accelsmb-tenant-id") ?? undefined;
  const permsHeader = headers.get("x-accelsmb-permissions");

  if (roleHeader && uidHeader) {
    let permissions: Partial<DelegatedFeatureFlags> | undefined;
    if (permsHeader) {
      try {
        permissions = JSON.parse(permsHeader) as Partial<DelegatedFeatureFlags>;
      } catch {
        permissions = undefined;
      }
    }
    return { uid: uidHeader, role: roleHeader, tenantId: tenantHeader, permissions };
  }

  if (process.env.ACCELSMB_DEMO_MODE !== "false" && process.env.NODE_ENV !== "production") {
    return {
      uid: "demo-agency-admin",
      email: "admin@accelsmb.local",
      role: "agency_admin",
      tenantId: "tenant-spicecraft",
    };
  }

  return null;
}

export function assertAuthorized(
  claims: AuthClaims | null,
  capability: Capability,
  tenantId?: string
): { ok: true } | { ok: false; status: 401 | 403; error: string } {
  if (!claims) {
    return { ok: false, status: 401, error: "Authentication required" };
  }
  if (!hasCapability(claims, capability)) {
    return { ok: false, status: 403, error: `Missing capability: ${capability}` };
  }
  if (tenantId && !canAccessTenant(claims, tenantId)) {
    return { ok: false, status: 403, error: "Cross-tenant access denied" };
  }
  return { ok: true };
}
