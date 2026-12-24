import { z } from "zod";
import { DAYS, LEAD_STAGES, LOCALES, MODULE_FLAGS, TENANT_STATUSES, VERTICALS, normalisePhone } from "./domain.ts";
import { TOGGLES } from "./rbac.ts";

const RESERVED_SLUGS = new Set(["admin", "app", "api", "login", "dispatch", "www", "static", "offline"]);
export const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/, "Use 2 to 40 lowercase letters, numbers or hyphens")
  .refine((s) => !RESERVED_SLUGS.has(s), "This address is reserved");
export const phoneSchema = z.string().transform((v, ctx) => {
  const phone = normalisePhone(v);
  if (!phone) { ctx.addIssue({ code: "custom", message: "Enter a valid phone number" }); return z.NEVER; }
  return phone;
});
export const domainSchema = z.string().trim().toLowerCase().regex(/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/, "Enter a domain such as order.example.in");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
export const hoursSchema = z.partialRecord(z.enum(DAYS), z.object({ open: time, close: time }).nullable());
export type Hours = z.infer<typeof hoursSchema>;

export const profileSchema = z.object({
  legalName: z.string().trim().max(160).default(""),
  about: z.string().trim().max(2000).default(""),
  phone: z.union([z.literal(""), phoneSchema]).default(""),
  whatsapp: z.union([z.literal(""), phoneSchema]).default(""),
  email: z.union([z.literal(""), z.email()]).default(""),
  address: z.string().trim().max(400).default(""),
  city: z.string().trim().max(80).default(""),
  googleReviewUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).default(""),
  hours: hoursSchema.default({}),
  mapsUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).default(""),
  socialLinks: z.array(z.url({ protocol: /^https$/ })).max(8).default([]),
});
export type BusinessProfile = z.infer<typeof profileSchema>;

const paise = z.number().int().min(0).max(100_000_000_00);
export const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  vertical: z.enum(VERTICALS),
  ownerName: z.string().trim().min(2).max(120),
  ownerPhone: phoneSchema,
  monthlyBudgetPaise: paise.default(500_000),
  retainerPaise: paise.default(0),
});
export const updateTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  vertical: z.enum(VERTICALS),
  status: z.enum(TENANT_STATUSES),
  customDomain: domainSchema.nullable(),
  defaultLocale: z.enum(LOCALES),
  modules: z.record(z.enum(MODULE_FLAGS), z.boolean()),
  monthlyBudgetPaise: paise,
  retainerPaise: paise,
  whatsappPhoneNumberId: z.string().trim().regex(/^\d{5,25}$/, "This is a number from Meta, not a phone number").nullable(),
  voiceAgentId: z.uuid().nullable(),
  voiceNumber: phoneSchema.nullable(),
}).partial();

export const brandSchema = z.object({
  color: z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a colour").default("#0a5c50"),
  tagline: z.string().trim().max(120).default(""),
});
export type Brand = z.infer<typeof brandSchema>;
export const faqsSchema = z.object({ faqs: z.array(z.object({ question: z.string().trim().min(3).max(200), answer: z.string().trim().min(1).max(1000) })).max(40) });
export const mediaSchema = z.object({ kind: z.enum(["hero", "gallery"]), alt: z.string().trim().min(2, "Describe the picture in a few words").max(160), data: z.base64().max(11_000_000, "Choose a picture under 8 MB") });

/** A long random value the visitor's browser keeps; it is the only key to that chat. */
const visitor = z.string().regex(/^[A-Za-z0-9_-]{32,64}$/);
export const chatSyncSchema = z.object({ visitor });
export const chatSendSchema = z.object({ visitor, text: z.string().trim().min(1).max(1000) });
export const chatContactSchema = z.object({ visitor, name: z.string().trim().max(80).default(""), phone: phoneSchema, consent: z.boolean() });
export const rateSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{24}$/), rating: z.number().int().min(1).max(5), comment: z.string().trim().max(2000).default("") });

export const staffReplySchema = z.object({ text: z.string().trim().min(1).max(4000) });
export const modeSchema = z.object({ mode: z.enum(["ai", "human"]) });
export const updateLeadSchema = z.object({ name: z.string().trim().max(120), stage: z.enum(LEAD_STAGES), notes: z.string().trim().max(4000) }).partial();
export const createLeadSchema = z.object({ name: z.string().trim().min(1).max(120), phone: phoneSchema });
export const missedCallSchema = z.object({ callId: z.string().trim().min(1).max(120), from: phoneSchema, to: phoneSchema });

export const catalogItemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
  description: z.string().trim().max(1000).default(""),
  pricePaise: paise,
  isActive: z.boolean().default(true),
});
export const updateCatalogItemSchema = catalogItemSchema.partial().extend({ description: z.string().trim().max(1000).optional(), isActive: z.boolean().optional() });

export const togglesSchema = z.object(Object.fromEntries(TOGGLES.map((t) => [t, z.boolean().optional()])) as Record<(typeof TOGGLES)[number], z.ZodOptional<z.ZodBoolean>>);
export const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: phoneSchema,
  role: z.enum(["operator", "delegated_manager"]),
  toggles: togglesSchema.default({}),
});
export const updateStaffSchema = z.object({ role: z.enum(["operator", "delegated_manager"]), toggles: togglesSchema, isActive: z.boolean(), getsBrief: z.boolean() }).partial();

export const requestCodeSchema = z.object({ phone: phoneSchema });
export const verifyCodeSchema = z.object({ phone: phoneSchema, code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"), client: z.enum(["web", "mobile"]).default("web") });
export const localeSchema = z.object({ locale: z.enum(LOCALES) });
export const stockSchema = z.object({ inStock: z.boolean() });
export const pushSubscriptionSchema = z.object({ endpoint: z.url({ protocol: /^https$/ }).max(2000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });
