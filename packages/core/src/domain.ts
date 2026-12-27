export const LOCALES = ["en", "hi", "bn", "hinglish"] as const;
export type Locale = (typeof LOCALES)[number];

export const ROLES = ["agency_admin", "operator", "delegated_manager"] as const;
export type Role = (typeof ROLES)[number];

export const TENANT_STATUSES = ["trial", "active", "suspended"] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export const MODULE_FLAGS = ["website", "chatbot", "voice", "crm", "reviews", "ordering", "campaigns", "payments", "content", "content_social", "content_google_posts", "content_articles", "content_areas", "content_search_results"] as const;
export type ModuleFlag = (typeof MODULE_FLAGS)[number];
export type ModuleFlags = Record<ModuleFlag, boolean>;

export type InventoryMode = "toggle" | "counted";
export type FulfillmentMode = "instant" | "slot" | "pickup" | "home_visit" | "appointment";

/** What a kind of business needs beyond the common parts. Screens and rules look at these, never at the business type itself. */
export const FEATURES = ["bookings", "queue", "tables", "home_visits", "trials", "memberships", "progress", "batches", "prescriptions", "lists", "reports", "doubts", "catering", "gifting", "bridal", "tests", "till", "preorder", "refills", "revisit"] as const;
export type Feature = (typeof FEATURES)[number];

/** One row of the blueprint's "Zero-Code Vertical Configuration Matrix". */
export interface VerticalPreset {
  label: string;
  /** The schema.org type search engines are told. */
  schemaType: string;
  inventoryMode: InventoryMode;
  fulfillmentModes: FulfillmentMode[];
  prepSlaMinutes: number | null;
  orderAttachments: boolean;
  modules: ModuleFlags;
  features: Feature[];
}

const base: ModuleFlags = { website: true, chatbot: true, voice: true, crm: true, reviews: true, ordering: false, campaigns: false, payments: false, content: false, content_social: false, content_google_posts: false, content_articles: false, content_areas: false, content_search_results: false };
const shop: ModuleFlags = { ...base, ordering: true, payments: true };

/** Adding a vertical means adding an entry here. Nothing else in the code may branch on the vertical's name. */
export const VERTICAL_PRESETS = {
  food_chain: { label: "Food chain", schemaType: "Restaurant", inventoryMode: "toggle", fulfillmentModes: ["instant", "pickup"], prepSlaMinutes: 45, orderAttachments: false, modules: shop, features: ["catering", "till", "tables"] },
  restaurant: { label: "Restaurant", schemaType: "Restaurant", inventoryMode: "toggle", fulfillmentModes: ["instant", "pickup"], prepSlaMinutes: 45, orderAttachments: false, modules: shop, features: ["tables", "bookings", "catering", "till"] },
  sweet_shop: { label: "Sweet shop", schemaType: "Bakery", inventoryMode: "toggle", fulfillmentModes: ["instant", "slot", "pickup"], prepSlaMinutes: 30, orderAttachments: true, modules: shop, features: ["preorder", "gifting"] },
  grocery: { label: "Grocery", schemaType: "GroceryStore", inventoryMode: "counted", fulfillmentModes: ["instant", "slot", "pickup"], prepSlaMinutes: 20, orderAttachments: true, modules: shop, features: ["batches", "lists", "refills"] },
  pharmacy: { label: "Pharmacy", schemaType: "Pharmacy", inventoryMode: "counted", fulfillmentModes: ["instant", "pickup"], prepSlaMinutes: 30, orderAttachments: true, modules: shop, features: ["batches", "prescriptions", "refills"] },
  gym: { label: "Gym", schemaType: "ExerciseGym", inventoryMode: "toggle", fulfillmentModes: ["appointment"], prepSlaMinutes: null, orderAttachments: false, modules: base, features: ["memberships", "trials", "bookings"] },
  salon: { label: "Salon", schemaType: "BeautySalon", inventoryMode: "toggle", fulfillmentModes: ["appointment", "home_visit"], prepSlaMinutes: null, orderAttachments: true, modules: base, features: ["bookings", "home_visits", "bridal", "revisit"] },
  clinic: { label: "Clinic", schemaType: "MedicalClinic", inventoryMode: "toggle", fulfillmentModes: ["appointment", "home_visit"], prepSlaMinutes: null, orderAttachments: true, modules: base, features: ["queue", "bookings", "home_visits", "prescriptions", "revisit"] },
  coaching: { label: "Coaching institute", schemaType: "EducationalOrganization", inventoryMode: "toggle", fulfillmentModes: ["appointment"], prepSlaMinutes: null, orderAttachments: false, modules: base, features: ["trials", "bookings", "progress", "doubts", "memberships"] },
  lab: { label: "Clinical lab", schemaType: "MedicalClinic", inventoryMode: "toggle", fulfillmentModes: ["appointment", "home_visit"], prepSlaMinutes: null, orderAttachments: true, modules: base, features: ["home_visits", "bookings", "tests", "prescriptions", "reports"] },
} satisfies Record<string, VerticalPreset>;
export type Vertical = keyof typeof VERTICAL_PRESETS;
export const hasFeature = (v: Vertical, f: Feature) => (VERTICAL_PRESETS[v].features as Feature[]).includes(f);
export const VERTICALS = Object.keys(VERTICAL_PRESETS) as [Vertical, ...Vertical[]];

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];

export const LEAD_STAGES = ["new", "contacted", "booked", "won", "lost"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

/** Money is always whole paise. Rupees exist only at the edges: input boxes and display. */
export const rupeesToPaise = (rupees: number) => Math.round(rupees * 100);
export const formatPaise = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: paise % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(paise / 100);

/** Accepts 98300 11223, 09830011223, +91 98300 11223 and returns +919830011223, or null. Other countries need a leading +. */
export function normalisePhone(input: string): string | null {
  const s = input.replace(/[\s().-]/g, "");
  if (/^\+91/.test(s)) return /^\+91[6-9]\d{9}$/.test(s) ? s : null;
  if (/^\+[1-9]\d{7,14}$/.test(s)) return s;
  const m = /^(?:0|91)?([6-9]\d{9})$/.exec(s);
  return m ? `+91${m[1]}` : null;
}
