import { z } from "zod";
import { DAYS, LOCALES, MODULE_FLAGS, TENANT_STATUSES, VERTICALS, normalisePhone } from "./domain.ts";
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
}).partial();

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
export const updateStaffSchema = z.object({ role: z.enum(["operator", "delegated_manager"]), toggles: togglesSchema, isActive: z.boolean() }).partial();

export const requestCodeSchema = z.object({ phone: phoneSchema });
export const verifyCodeSchema = z.object({ phone: phoneSchema, code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"), client: z.enum(["web", "mobile"]).default("web") });
export const localeSchema = z.object({ locale: z.enum(LOCALES) });
export const stockSchema = z.object({ inStock: z.boolean() });
export const pushSubscriptionSchema = z.object({ endpoint: z.url({ protocol: /^https$/ }).max(2000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });
