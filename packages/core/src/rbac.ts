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
  | "campaigns.approve" | "reports.view" | "google.use" | "corporate.use" | "content.prepare" | "holdings.use"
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

/** The person in the shop: today's work, and nothing about how the business is doing. */
const SHOP: Capability[] = ["profile.view", "catalog.view", "stock.toggle", "inbox.use", "crm.use", "orders.manage", "bookings.manage", "bills.manage", "staffday.use"];
/** A manager does all of that and also deals with Google, companies and us. */
const MANAGER: Capability[] = [...SHOP, "google.use", "support.use", "corporate.use", "holdings.use"];
/** Decisions for the whole business. Someone tied to one outlet does not make them. */
const HEAD_OFFICE: Capability[] = ["campaigns.approve", "reports.view", "analytics.view", "google.use", "corporate.use", "bills.manage", "broadcast.send", "content.prepare"];
/** Our own work, which no client sees, not even the owner. */
const AGENCY_ONLY: Capability[] = ["tenants.manage", "health.view"];

const TOGGLE_GRANTS: Record<Toggle, Capability[]> = {
  can_edit_catalog: ["catalog.edit"],
  can_send_broadcast: ["broadcast.send", "campaigns.approve", "content.prepare"],
  can_view_analytics: ["analytics.view", "reports.view"],
  can_manage_staff: ["staff.view", "staff.manage"],
};

export function can(p: Pick<Principal, "role" | "toggles"> & { nodeId?: string | null }, cap: Capability): boolean {
  if (p.role === "agency_admin") return true;
  if (AGENCY_ONLY.includes(cap)) return false;
  // The owner is never tied to one outlet and has the whole business. Posts are the one exception: someone else prepares them, so that the owner reads only checked words before saying yes (ORG-04).
  if (p.role === "owner") return cap !== "content.prepare";
  if (p.nodeId && HEAD_OFFICE.includes(cap)) return false;
  if ((p.role === "delegated_manager" ? MANAGER : SHOP).includes(cap)) return true;
  // The four toggles belong to delegated managers only; an operator row carrying one gains nothing.
  if (p.role !== "delegated_manager") return false;
  return TOGGLES.some((t) => p.toggles[t] === true && TOGGLE_GRANTS[t].includes(cap));
}

/** Who may add or change whom. Only the agency makes owners, and a manager never reaches another manager. */
export const canManageRole = (me: Role, other: Role) =>
  me === "agency_admin" ? other !== "agency_admin" : me === "owner" ? other === "operator" || other === "delegated_manager" : me === "delegated_manager" && other === "operator";

export const canAccessTenant = (p: Pick<Principal, "role" | "tenantId">, tenantId: string) =>
  p.role === "agency_admin" || p.tenantId === tenantId;
