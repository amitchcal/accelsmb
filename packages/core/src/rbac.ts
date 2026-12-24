import type { Role } from "./domain.ts";

export const TOGGLES = ["can_edit_catalog", "can_send_broadcast", "can_view_analytics", "can_manage_staff"] as const;
export type Toggle = (typeof TOGGLES)[number];
export type Toggles = Partial<Record<Toggle, boolean>>;

export type Capability =
  | "tenants.manage" | "health.view"
  | "profile.view" | "profile.edit"
  | "catalog.view" | "catalog.edit" | "stock.toggle"
  | "staff.view" | "staff.manage"
  | "inbox.use" | "crm.use" | "orders.manage"
  | "bookings.manage" | "bills.manage" | "staffday.use" | "support.use"
  | "campaigns.approve" | "reports.view" | "google.use"
  | "broadcast.send" | "analytics.view";

export interface Principal {
  userId: string;
  sessionId: string;
  name: string;
  phone: string;
  role: Role;
  /** null only for agency_admin */
  tenantId: string | null;
  /** Set for staff who work at one outlet: they see only its orders and stock. */
  nodeId: string | null;
  toggles: Toggles;
  locale: string;
}

/** Blueprint section 1: operators are strictly operational. */
const OPERATIONAL: Capability[] = ["profile.view", "catalog.view", "stock.toggle", "inbox.use", "crm.use", "orders.manage", "bookings.manage", "bills.manage", "staffday.use", "support.use", "campaigns.approve", "reports.view", "google.use"];
/** Decisions for the whole business. Someone tied to one outlet does not make them. */
const HEAD_OFFICE: Capability[] = ["campaigns.approve", "reports.view", "google.use", "bills.manage", "broadcast.send"];

const TOGGLE_GRANTS: Record<Toggle, Capability[]> = {
  can_edit_catalog: ["catalog.edit"],
  can_send_broadcast: ["broadcast.send"],
  can_view_analytics: ["analytics.view"],
  can_manage_staff: ["staff.view", "staff.manage"],
};

export function can(p: Pick<Principal, "role" | "toggles"> & { nodeId?: string | null }, cap: Capability): boolean {
  if (p.role === "agency_admin") return true;
  if (p.nodeId && HEAD_OFFICE.includes(cap)) return false;
  if (OPERATIONAL.includes(cap)) return true;
  // The four toggles belong to delegated managers only; an operator row carrying one gains nothing.
  if (p.role !== "delegated_manager") return false;
  return TOGGLES.some((t) => p.toggles[t] === true && TOGGLE_GRANTS[t].includes(cap));
}

export const canAccessTenant = (p: Pick<Principal, "role" | "tenantId">, tenantId: string) =>
  p.role === "agency_admin" || p.tenantId === tenantId;
