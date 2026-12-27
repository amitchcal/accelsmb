import type { Feature, ModuleFlags } from "./domain.ts";
import type { Capability } from "./rbac.ts";
import type { MessageKey } from "./i18n.ts";

interface Tool { id: string; label: MessageKey; cap: Capability; /** Shown when the business has any of these. */ features?: Feature[]; module?: keyof ModuleFlags }
/** Every tool beyond orders, chats and stock, in the order they are listed. The website and the phone app both read this. */
export const TOOLS = [
  { id: "bookings", label: "bookings", cap: "bookings.manage", features: ["bookings", "queue", "tables", "home_visits", "trials"] },
  { id: "members", label: "members", cap: "crm.use", features: ["memberships"] },
  { id: "bills", label: "bills", cap: "bills.manage" },
  { id: "files", label: "files", cap: "crm.use" },
  { id: "batches", label: "batches", cap: "stock.toggle", features: ["batches"] },
  { id: "campaigns", label: "campaigns", cap: "campaigns.approve", module: "campaigns" },
  { id: "content", label: "content", cap: "campaigns.approve", module: "content" },
  { id: "coupons", label: "coupons", cap: "campaigns.approve" },
  { id: "sequences", label: "sequences", cap: "campaigns.approve" },
  { id: "links", label: "links", cap: "campaigns.approve" },
  { id: "google", label: "googleTitle", cap: "google.use" },
  { id: "reports", label: "reports", cap: "reports.view" },
  { id: "day", label: "staffDay", cap: "staffday.use" },
  { id: "support", label: "support", cap: "support.use" },
] as const satisfies readonly Tool[];
export type ToolId = (typeof TOOLS)[number]["id"];
export const toolsFor = (who: { capabilities: Capability[]; features: Feature[]; modules: ModuleFlags | null }) =>
  (TOOLS as readonly Tool[]).filter((t) => who.capabilities.includes(t.cap) && (!t.features || t.features.some((f) => who.features.includes(f))) && (!t.module || !!who.modules?.[t.module])) as { id: ToolId; label: MessageKey }[];
