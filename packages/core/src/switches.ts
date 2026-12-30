import { FEATURES, MODULE_FLAGS, VERTICAL_PRESETS, type Feature, type ModuleFlag, type ModuleFlags, type Vertical } from "./domain.ts";

/** Everything that can be switched on or off for one business. The names of modules and features never overlap, so one list of keys is enough. */
export type SwitchKey = ModuleFlag | Feature;
export type SwitchGroup = "found" | "content" | "talk" | "sell" | "visit" | "return" | "advice" | "papers" | "run";
export const SWITCH_GROUPS: { id: SwitchGroup; keys: SwitchKey[] }[] = [
  { id: "found", keys: ["website", "discovery", "corporate", "links", "google"] },
  { id: "content", keys: ["content", "content_social", "content_google_posts", "content_articles", "content_areas", "content_search_results"] },
  { id: "talk", keys: ["chatbot", "voice", "crm", "reviews"] },
  { id: "sell", keys: ["ordering", "payments", "bills", "till", "preorder", "catering", "gifting", "bridal", "tests"] },
  { id: "visit", keys: ["bookings", "queue", "tables", "home_visits", "trials", "memberships", "progress"] },
  { id: "return", keys: ["campaigns", "coupons", "sequences", "club", "refills", "revisit"] },
  { id: "advice", keys: ["products", "holdings", "dues", "applications", "careful_chat"] },
  { id: "papers", keys: ["files", "lists", "prescriptions", "reports", "doubts"] },
  { id: "run", keys: ["insights", "staffday", "batches", "support"] },
];
export const SWITCH_KEYS = SWITCH_GROUPS.flatMap((g) => g.keys);
/** A switch does nothing while the one it depends on is off. */
export const SWITCH_NEEDS: Partial<Record<SwitchKey, SwitchKey>> = {
  preorder: "ordering", catering: "bills", gifting: "bills", bridal: "bills", tests: "bills",
  corporate: "crm", campaigns: "crm", sequences: "crm", club: "crm", refills: "crm", revisit: "crm", memberships: "crm", progress: "crm",
  content_social: "content", content_google_posts: "content", content_articles: "content", content_areas: "content", content_search_results: "content",
  holdings: "crm", dues: "holdings", applications: "crm", careful_chat: "chatbot",
  lists: "files", prescriptions: "files", reports: "files", doubts: "files",
};

export type FeatureChanges = Partial<Record<Feature, boolean>>;
export const isModule = (k: SwitchKey): k is ModuleFlag => (MODULE_FLAGS as readonly string[]).includes(k);

/** What is set for a business: its stored modules, and its kind of business with this client's own changes on top. */
export function chosen(vertical: Vertical, modules: Partial<ModuleFlags>, changes: FeatureChanges): Set<SwitchKey> {
  const usual = VERTICAL_PRESETS[vertical].features as Feature[];
  return new Set<SwitchKey>([...MODULE_FLAGS.filter((m) => modules[m] === true), ...FEATURES.filter((f) => changes[f] ?? usual.includes(f))]);
}
/** What really works: a switch whose parent is off counts as off. */
export function effective(vertical: Vertical, modules: Partial<ModuleFlags>, changes: FeatureChanges): { modules: ModuleFlags; features: Feature[] } {
  const set = chosen(vertical, modules, changes), on = (k: SwitchKey): boolean => set.has(k) && (!SWITCH_NEEDS[k] || on(SWITCH_NEEDS[k]));
  return { modules: Object.fromEntries(MODULE_FLAGS.map((m) => [m, on(m)])) as ModuleFlags, features: FEATURES.filter(on) };
}
/** The usual set for this kind of business. */
export const usualSwitches = (vertical: Vertical) => chosen(vertical, VERTICAL_PRESETS[vertical].modules, {});

/** Asking for a price: the four pages a business can offer. */
export const ESTIMATE_FEATURES = ["catering", "gifting", "bridal", "tests"] as const satisfies readonly Feature[];
