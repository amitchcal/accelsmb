import { z } from "zod";
import { DAYS, FEATURES, LEAD_STAGES, LOCALES, MODULE_FLAGS, TENANT_STATUSES, VERTICALS, normalisePhone } from "./domain.ts";
import type { Zone } from "./geofence.ts";
import { ORDER_STATUSES } from "./order-machine.ts";
import { TOGGLES } from "./rbac.ts";

const RESERVED_SLUGS = new Set(["admin", "app", "api", "login", "dispatch", "www", "static", "offline", "unsubscribe"]);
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

export const REGISTRATION_KINDS = ["mutual_funds", "insurance", "loans", "broker", "pension", "adviser"] as const;
export type RegistrationKind = (typeof REGISTRATION_KINDS)[number];
export const profileSchema = z.object({
  legalName: z.string().trim().max(160).default(""),
  about: z.string().trim().max(2000).default(""),
  phone: z.union([z.literal(""), phoneSchema]).default(""),
  whatsapp: z.union([z.literal(""), phoneSchema]).default(""),
  email: z.union([z.literal(""), z.email()]).default(""),
  address: z.string().trim().max(400).default(""),
  city: z.string().trim().max(80).default(""),
  /** The neighbourhoods really served, by the names people use. */
  areas: z.array(z.string().trim().min(2).max(60)).max(20).default([]),
  googleReviewUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).default(""),
  hours: hoursSchema.default({}),
  mapsUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).default(""),
  socialLinks: z.array(z.url({ protocol: /^https$/ })).max(8).default([]),
  /** Registrations the law asks a business to show, such as an ARN. Saved on their own address, never with the rest of the profile. */
  registrations: z.array(z.object({ kind: z.enum(REGISTRATION_KINDS), number: z.string().trim().min(2).max(80) })).max(6).default([]),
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
  /** The prospect this client was. Its audit becomes the "before" of the new client. */
  prospectId: z.uuid().nullable().default(null),
});
export const updateTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  vertical: z.enum(VERTICALS),
  status: z.enum(TENANT_STATUSES),
  customDomain: domainSchema.nullable(),
  defaultLocale: z.enum(LOCALES),
  /** Only the switches that change; the rest stay as they are. */
  modules: z.partialRecord(z.enum(MODULE_FLAGS), z.boolean()),
  features: z.partialRecord(z.enum(FEATURES), z.boolean()),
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

/** Extras an item may need: pack sizes with their own prices, days until people usually buy again, and so on. */
export const attributesSchema = z.object({
  options: z.array(z.object({ label: z.string().trim().min(1).max(40), pricePaise: paise })).max(8).optional(),
  cycleDays: z.number().int().min(1).max(400).optional(), needsRx: z.boolean().optional(),
});
export type ItemAttributes = z.infer<typeof attributesSchema>;
export const catalogItemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
  description: z.string().trim().max(1000).default(""),
  pricePaise: paise,
  isActive: z.boolean().default(true),
  attributes: attributesSchema.default({}),
});
export const updateCatalogItemSchema = catalogItemSchema.partial().extend({ attributes: attributesSchema.optional(), description: z.string().trim().max(1000).optional(), isActive: z.boolean().optional() });

export const togglesSchema = z.object(Object.fromEntries(TOGGLES.map((t) => [t, z.boolean().optional()])) as Record<(typeof TOGGLES)[number], z.ZodOptional<z.ZodBoolean>>);
export const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: phoneSchema,
  role: z.enum(["operator", "delegated_manager", "owner"]),
  toggles: togglesSchema.default({}),
  outletId: z.uuid().nullable().default(null),
});
export const updateStaffSchema = z.object({ role: z.enum(["operator", "delegated_manager", "owner"]), toggles: togglesSchema, isActive: z.boolean(), getsBrief: z.boolean(), outletId: z.uuid().nullable() }).partial();

/** How a client takes orders. `prepMinutes: null` means the usual time for that kind of business. */
export const orderingSchema = z.object({
  cod: z.boolean().default(true),
  /** A cash order rings the outlet only after the customer confirms it on WhatsApp. */
  codConfirm: z.boolean().default(true),
  codMaxPaise: paise.default(200_000), minOrderPaise: paise.default(0),
  prepMinutes: z.number().int().min(5).max(600).nullable().default(null),
});
export type OrderingSettings = z.infer<typeof orderingSchema>;
const lat = z.number().min(-90).max(90), lng = z.number().min(-180).max(180);
const zone = z.object({ type: z.literal("Polygon"), coordinates: z.array(z.array(z.tuple([lng, lat])).min(4).max(500)).min(1).max(10) }).transform((v): Zone => v);
export const outletSchema = z.object({
  name: z.string().trim().min(2).max(120), address: z.string().trim().max(400).default(""), phone: phoneSchema.nullable().default(null),
  lat: lat.nullable().default(null), lng: lng.nullable().default(null), radiusKm: z.number().positive().max(200).nullable().default(null), zone: zone.nullable().default(null),
  baseFeePaise: paise.default(0), perKmFeePaise: paise.default(0), isActive: z.boolean().default(true),
}).refine((o) => (o.lat === null) === (o.lng === null), { message: "Give both numbers of the map position", path: ["lat"] });
export const acceptingSchema = z.object({ accepting: z.boolean() });
export const riderSchema = z.object({ name: z.string().trim().min(2).max(80), phone: phoneSchema, outletId: z.uuid().nullable().default(null), isActive: z.boolean().default(true) });
/** Keys of the client's own Razorpay account. They are encrypted on arrival and never shown again. */
export const paymentKeysSchema = z.object({ keyId: z.string().trim().regex(/^rzp_(test|live)_[A-Za-z0-9]{8,40}$/, "A key id starts with rzp_test_ or rzp_live_"), keySecret: z.string().trim().min(10).max(200), webhookSecret: z.string().trim().min(10).max(200) });

const basket = { items: z.array(z.object({ id: z.uuid(), qty: z.number().int().min(1).max(50), /** Which pack size, counted from 0. */ option: z.number().int().min(0).max(7).optional() })).min(1).max(40), coupon: z.string().trim().max(16).default(""), scheduledFor: z.iso.datetime({ offset: true }).nullable().default(null), fulfilment: z.enum(["delivery", "pickup"]), place: z.object({ lat, lng }).nullable().default(null), outletId: z.uuid().nullable().default(null) };
export const quoteSchema = z.object(basket);
const orderToken = z.string().regex(/^[A-Za-z0-9_-]{24}$/);
export const placeOrderSchema = z.object({
  ...basket, name: z.string().trim().min(2, "Enter your name").max(80), phone: phoneSchema, address: z.string().trim().max(400).default(""), note: z.string().trim().max(500).default(""),
  payment: z.enum(["prepaid", "cod"]), consent: z.boolean().default(false), prescription: z.base64().max(11_000_000, "Choose a picture under 8 MB").optional(), key: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/), channel: z.enum(["pwa", "whatsapp", "voice"]).default("pwa"),
  /** What the customer saw. If prices changed since, they are asked to look again. */
  expectedTotalPaise: paise,
}).refine((o) => o.fulfilment === "pickup" || o.address.length >= 5, { message: "Enter your address", path: ["address"] });
export const orderTokenSchema = z.object({ token: orderToken });
export const confirmOrderSchema = z.object({ token: orderToken, code: orderToken });
export const paidSchema = z.object({ token: orderToken, orderId: z.string().max(80), paymentId: z.string().regex(/^pay_[A-Za-z0-9]{8,40}$/), signature: z.string().regex(/^[0-9a-f]{64}$/) });
export const moveOrderSchema = z.object({ to: z.enum(ORDER_STATUSES), version: z.number().int().positive(), reason: z.string().trim().max(300).default("") });
export const assignSchema = z.union([z.object({ riderId: z.uuid() }), z.object({ company: z.string().trim().min(2).max(60), trackingUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).default("") })]);
export const riderPlaceSchema = z.object({ token: orderToken, lat, lng });
export const riderDeliverSchema = z.object({ token: orderToken, code: z.string().regex(/^\d{4}$/).optional(), photo: z.base64().max(11_000_000).optional() }).refine((v) => v.code || v.photo, "Enter the customer's code or take a photo");
export const voiceOrderSchema = z.object({ to: phoneSchema, from: phoneSchema, items: z.array(z.object({ name: z.string().trim().min(1).max(160), qty: z.number().int().min(1).max(50).default(1) })).min(1).max(40) });
export const voiceMenuSchema = z.object({ to: phoneSchema });
export const voiceStatusSchema = z.object({ to: phoneSchema, from: phoneSchema });
export const voiceBookSchema = z.object({ to: phoneSchema, from: phoneSchema, day: z.iso.date(), time: time.nullable().default(null), with: z.string().trim().max(120).default(""), name: z.string().trim().max(80).default("") });

export const requestCodeSchema = z.object({ phone: phoneSchema });
export const verifyCodeSchema = z.object({ phone: phoneSchema, code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"), client: z.enum(["web", "mobile"]).default("web") });
export const localeSchema = z.object({ locale: z.enum(LOCALES) });
export const stockSchema = z.object({ inStock: z.boolean() });
export const pushSubscriptionSchema = z.object({ endpoint: z.url({ protocol: /^https$/ }).max(2000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });
