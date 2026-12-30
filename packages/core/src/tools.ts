import type { Feature, ModuleFlags } from "./domain.ts";
import type { Capability } from "./rbac.ts";
import type { MessageKey } from "./i18n.ts";

interface Tool { id: string; label: MessageKey; cap: Capability; /** Shown when the business has any of these. */ features?: Feature[]; module?: keyof ModuleFlags }
/** Every tool beyond orders, chats and stock, in the order they are listed. The website and the phone app both read this. */
export const TOOLS = [
  { id: "growth", label: "growthTitle", cap: "reports.view", module: "insights" },
  { id: "discovery", label: "sw_discovery", cap: "reports.view", module: "discovery" },
  { id: "corporate", label: "sw_corporate", cap: "corporate.use", module: "corporate" },
  { id: "bookings", label: "bookings", cap: "bookings.manage", features: ["bookings", "queue", "tables", "home_visits", "trials"] },
  { id: "dues", label: "sw_dues", cap: "holdings.use", features: ["dues"] },
  { id: "families", label: "sw_holdings", cap: "holdings.use", features: ["holdings"] },
  { id: "applications", label: "sw_applications", cap: "crm.use", features: ["applications"] },
  { id: "products", label: "sw_products", cap: "catalog.edit", features: ["products"] },
  { id: "members", label: "members", cap: "crm.use", features: ["memberships"] },
  { id: "bills", label: "bills", cap: "bills.manage", module: "bills" },
  { id: "files", label: "files", cap: "crm.use", module: "files" },
  { id: "batches", label: "batches", cap: "stock.toggle", features: ["batches"] },
  { id: "campaigns", label: "campaigns", cap: "campaigns.approve", module: "campaigns" },
  { id: "content", label: "content", cap: "campaigns.approve", module: "content" },
  { id: "coupons", label: "coupons", cap: "campaigns.approve", module: "coupons" },
  { id: "sequences", label: "sequences", cap: "campaigns.approve", module: "sequences" },
  { id: "links", label: "links", cap: "campaigns.approve", module: "links" },
  { id: "google", label: "googleTitle", cap: "google.use", module: "google" },
  { id: "reports", label: "reports", cap: "reports.view", module: "insights" },
  { id: "day", label: "staffDay", cap: "staffday.use", module: "staffday" },
  { id: "support", label: "support", cap: "support.use", module: "support" },
  { id: "features", label: "featuresTitle", cap: "profile.edit" },
] as const satisfies readonly Tool[];
export type ToolId = (typeof TOOLS)[number]["id"];
export const toolsFor = (who: { capabilities: Capability[]; features: Feature[]; modules: ModuleFlags | null }) =>
  (TOOLS as readonly Tool[])
  // Nobody orders food for a party from a business that only deals in products of others.
  .map((t) => (t.id === "corporate" && who.features.includes("products") ? { ...t, label: "companiesTitle" as MessageKey } : t)).filter((t) => who.capabilities.includes(t.cap) && (!t.features || t.features.some((f) => who.features.includes(f))) && (!t.module || !!who.modules?.[t.module])) as { id: ToolId; label: MessageKey }[];
