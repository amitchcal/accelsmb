import { z } from "zod";
import { DAYS, normalisePhone, type Day } from "./domain.ts";
import type { Hours } from "./schemas.ts";

// ---- Where customers come from
export const MEDIUMS = ["maps", "search", "ai", "ads", "qr", "cold", "referral", "social", "website", "phone", "walkin", "other"] as const;
export type Medium = (typeof MEDIUMS)[number];
export const LINK_MEDIUMS = ["maps", "ads", "qr", "cold", "referral", "social", "website", "other"] as const;
export const LINK_TARGETS = ["site", "order", "book", "club", "estimate", "whatsapp"] as const;
export type LinkTarget = (typeof LINK_TARGETS)[number];

const paise = z.number().int().min(0).max(100_000_000_00);
const phone = z.string().transform((v, ctx) => { const p = normalisePhone(v); if (!p) { ctx.addIssue({ code: "custom", message: "Enter a valid phone number" }); return z.NEVER; } return p; });
const day = z.iso.date();
const words = (max: number, min = 1) => z.string().trim().min(min).max(max);
const token = z.string().regex(/^[A-Za-z0-9_-]{24}$/);

export const linkSchema = z.object({ label: words(80, 2), medium: z.enum(LINK_MEDIUMS), target: z.enum(LINK_TARGETS), message: z.string().trim().max(200).default("") });

// ---- How the automatic messages and rewards behave for one client
export const growthSchema = z.object({
  /** Points for each full ₹100 spent; 100 points are worth `pointValuePaise` times 100. */
  pointsPer100: z.number().int().min(0).max(100).default(0), pointValuePaise: z.number().int().min(1).max(1000).default(100), minRedeem: z.number().int().min(10).max(10_000).default(100),
  referralPoints: z.number().int().min(0).max(10_000).default(0), welcomePercent: z.number().int().min(0).max(100).default(0), welcomeMaxPaise: paise.default(10_000),
  winback: z.boolean().default(false), winbackPercent: z.number().int().min(0).max(100).default(0),
  apologyPaise: paise.default(0), commissionPercent: z.number().min(0).max(60).default(25),
  absentDays: z.number().int().min(3).max(60).default(10), autoPost: z.boolean().default(false), draftReplies: z.boolean().default(true),
  cateringPerPlatePaise: paise.default(0), leadCallback: z.boolean().default(false),
});
export type GrowthSettings = z.infer<typeof growthSchema>;
export const pointsFor = (paidPaise: number, per100: number) => Math.floor(paidPaise / 10_000) * per100;

export const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,16}$/, "Use 4 to 16 letters or numbers"), label: words(80, 2), kind: z.enum(["percent", "flat"]), value: z.number().int().min(1).max(10_000_000),
  minOrderPaise: paise.default(0), maxDiscountPaise: paise.nullable().default(null), maxUses: z.number().int().min(1).max(100_000).default(1), expiresOn: day.nullable().default(null),
}).refine((c) => c.kind === "flat" || c.value <= 100, { message: "A percentage cannot be above 100", path: ["value"] });
/** Never more than the basket itself. */
export function couponDiscount(c: { kind: "percent" | "flat"; value: number; maxDiscountPaise: number | null }, subtotalPaise: number): number {
  const raw = c.kind === "flat" ? c.value : Math.floor((subtotalPaise * c.value) / 100);
  return Math.min(raw, c.maxDiscountPaise ?? raw, subtotalPaise);
}

/** `ref` is the friend's referral code. */
export const clubSchema = z.object({ name: words(80, 2), phone, consent: z.literal(true, "Please agree first"), ref: z.string().regex(/^[a-z0-9]{4,16}$/).optional().catch(undefined) });
export const redeemSchema = z.object({ points: z.number().int().positive().max(1_000_000) });
export const onSchema = z.object({ on: z.boolean() });

// ---- Campaigns
export const segmentSchema = z.object({ stages: z.array(z.enum(["new", "contacted", "booked", "won", "lost"])).default([]), mediums: z.array(z.enum(MEDIUMS)).default([]), quietDays: z.number().int().min(0).max(730).default(0), club: z.boolean().default(false) });
export type Segment = z.infer<typeof segmentSchema>;
export const CAMPAIGN_TEMPLATES = ["accelsmb_campaign_offer", "accelsmb_campaign_festival", "accelsmb_campaign_news"] as const;
export const campaignSchema = z.object({ name: words(80, 2), template: z.enum(CAMPAIGN_TEMPLATES), params: z.array(words(200)).min(1).max(4), segment: segmentSchema, couponId: z.uuid().nullable().default(null), sendAt: z.iso.datetime({ offset: true }).nullable().default(null) });
export const decideSchema = z.object({ approve: z.boolean(), note: z.string().trim().max(500).default("") });
export const requestSchema = z.object({ body: z.string().trim().max(2000).default(""), audio: z.base64().max(8_000_000).optional(), audioType: z.string().regex(/^audio\/[a-z0-9.+-]{2,40}(;.*)?$/i).max(80).optional() }).refine((v) => v.body || (v.audio && v.audioType), "Write or record what you need");
export const answerRequestSchema = z.object({ status: z.enum(["open", "working", "done"]), answer: z.string().trim().max(2000).default("") });

export const sequenceSchema = z.object({ name: words(80, 2), steps: z.array(z.object({ afterDays: z.number().int().min(0).max(90), channel: z.enum(["email", "whatsapp"]), subject: z.string().trim().max(150).default(""), body: words(3000, 5) }).refine((s) => s.channel === "whatsapp" || s.subject.length > 1, { message: "An email needs a subject", path: ["subject"] })).min(1).max(10), isActive: z.boolean().default(true) });
export type SequenceStep = z.infer<typeof sequenceSchema>["steps"][number];
/** `basis` records how permission was given; without it nobody can be added. */
export const enrolSchema = z.object({ leadIds: z.array(z.uuid()).min(1).max(200), basis: words(200, 5) });
export const incomingLeadSchema = z.object({ name: z.string().trim().max(120).default(""), phone, message: z.string().trim().max(2000).default(""), email: z.union([z.literal(""), z.email()]).default(""), consent: z.boolean().default(false), link: z.string().regex(/^[a-z0-9]{4,16}$/).optional() });
export const emailLeadSchema = z.object({ tenant: z.uuid(), from: z.string().max(300), subject: z.string().max(500).default(""), text: z.string().max(50_000), messageId: z.string().min(3).max(300) });

/** Justdial and IndiaMART both send plain text with labelled lines. Anything without a phone number is left for a person. */
export function readPortalEmail(from: string, text: string): { name: string; phone: string; message: string; portal: string } | null {
  const portal = /justdial/i.test(from) ? "Justdial" : /indiamart/i.test(from) ? "IndiaMART" : null;
  if (!portal) return null;
  const line = (label: string) => new RegExp(`^\\s*(?:${label})\\s*[:\\-]\\s*(.+)$`, "im").exec(text)?.[1]?.trim() ?? "";
  const found = line("(?:caller |buyer |customer )?(?:mobile|phone|contact)(?: number| no\\.?)?") || (/(?:\+?91[\s-]?|\b0)?[6-9]\d{4}[\s-]?\d{5}\b/.exec(text)?.[0] ?? ""), number = normalisePhone(found.replace(/[^\d+]/g, ""));
  return number ? { name: line("(?:caller |buyer |customer )?name").slice(0, 120), phone: number, message: line("requirement|enquiry|message|product|category").slice(0, 2000), portal } : null;
}

// ---- Bookings
export const RESOURCE_KINDS = ["appointment", "queue", "table", "home_visit", "trial"] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];
export const APPOINTMENT_STATUSES = ["awaiting_payment", "waitlist", "booked", "arrived", "serving", "done", "no_show", "cancelled"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
const AFTER: Record<AppointmentStatus, AppointmentStatus[]> = {
  awaiting_payment: ["booked", "cancelled"], waitlist: ["booked", "cancelled"], booked: ["arrived", "serving", "done", "no_show", "cancelled"], arrived: ["serving", "done", "cancelled"], serving: ["done"], done: [], no_show: [], cancelled: [],
};
export const nextAppointment = (s: AppointmentStatus) => AFTER[s];
export const resourceSchema = z.object({ name: words(80, 2), kind: z.enum(RESOURCE_KINDS), outletId: z.uuid().nullable().default(null), minutes: z.number().int().min(5).max(480).default(30), seats: z.number().int().min(1).max(100).default(1), advancePaise: paise.default(0), isActive: z.boolean().default(true) });
export const bookSchema = z.object({ resourceId: z.uuid(), day, time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().default(null), itemId: z.uuid().nullable().default(null), party: z.number().int().min(1).max(100).default(1), waitlist: z.boolean().default(false), name: words(80, 2), phone, address: z.string().trim().max(400).default(""), note: z.string().trim().max(500).default(""), consent: z.boolean().default(false) });
export const slotsSchema = z.object({ resourceId: z.uuid(), day });
export const moveAppointmentSchema = z.object({ to: z.enum(APPOINTMENT_STATUSES), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional() });

export const IST_OFFSET = 5.5 * 3_600_000;
export const istDay = (at: Date = new Date()) => new Date(at.getTime() + IST_OFFSET).toISOString().slice(0, 10);
export const istTime = (at: Date) => new Date(at.getTime() + IST_OFFSET).toISOString().slice(11, 16);
export const atIst = (d: string, time: string) => new Date(`${d}T${time}:00+05:30`);
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const weekday = (d: string): Day => DAYS[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7]!;
/** Adds whole months; 31 January plus one month is the last day of February. */
export function addMonths(d: string, n: number): string {
  const [y, m, dd] = d.split("-").map(Number) as [number, number, number], last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(dd, last))).toISOString().slice(0, 10);
}
/** Start times still free that day. A closing time before the opening time means the business shuts after midnight. */
export function freeSlots(hours: Hours, d: string, minutes: number, taken: { from: Date; to: Date }[], now = new Date()): string[] {
  const h = hours[weekday(d)];
  if (!h) return [];
  const start = atIst(d, h.open).getTime(), shut = atIst(d, h.close).getTime(), end = shut <= start ? atIst(addDays(d, 1), "00:00").getTime() : shut, out: string[] = [];
  for (let t = start; t + minutes * 60_000 <= end; t += minutes * 60_000)
    if (t > now.getTime() && !taken.some((b) => b.from.getTime() < t + minutes * 60_000 && b.to.getTime() > t)) out.push(istTime(new Date(t)));
  return out;
}

// ---- Estimates and invoices
export const BILL_PURPOSES = ["general", "catering", "gifting", "bridal", "tests", "advance", "renewal"] as const;
export type BillPurpose = (typeof BILL_PURPOSES)[number];
export const lineSchema = z.object({ name: words(160), qty: z.number().int().min(1).max(100_000), pricePaise: paise });
export const billSchema = z.object({ kind: z.enum(["estimate", "invoice"]), purpose: z.enum(BILL_PURPOSES).default("general"), leadId: z.uuid(), title: words(160, 2), lines: z.array(lineSchema).min(1).max(60), discountPaise: paise.default(0), note: z.string().trim().max(1000).default(""), dueOn: day.nullable().default(null) })
  .refine((b) => b.discountPaise <= sumLines(b.lines), { message: "The discount is more than the total", path: ["discountPaise"] });
export function sumLines(lines: { qty: number; pricePaise: number }[]) { return lines.reduce((n, l) => n + l.qty * l.pricePaise, 0); }
/** What a visitor fills in for a bulk, corporate or bridal enquiry. */
export const enquirySchema = z.object({ purpose: z.enum(["catering", "gifting", "bridal", "tests"]), name: words(80, 2), phone, day: day.nullable().default(null), people: z.number().int().min(1).max(20_000).default(1), items: z.array(z.object({ id: z.uuid(), qty: z.number().int().min(1).max(20_000) })).max(40).default([]), place: z.string().trim().max(400).default(""), note: z.string().trim().max(1000).default(""), organisation: z.string().trim().max(160).default(""), consent: z.boolean().default(false) });
export const tokenSchema = z.object({ token });
export const billAnswerSchema = z.object({ token, accept: z.boolean() });
export const billPaidSchema = z.object({ how: z.enum(["cash", "upi", "card", "bank"]) });

// ---- Memberships, visits, stock, files, staff
export const membershipSchema = z.object({ leadId: z.uuid(), plan: words(80, 2), pricePaise: paise, months: z.number().int().min(1).max(60), startsOn: day });
export const progressSchema = z.object({ title: words(160, 2), score: z.number().min(0).max(100_000).nullable().default(null), outOf: z.number().positive().max(100_000).nullable().default(null), note: z.string().trim().max(1000).default(""), tellParent: z.boolean().default(true) });
export const guardianSchema = z.object({ phone: phone.nullable() });
export const batchSchema = z.object({ outletId: z.uuid(), itemId: z.uuid(), batch: z.string().trim().max(60).default(""), expiresOn: day.nullable().default(null), quantity: z.number().int().min(1).max(1_000_000) });
export const recountSchema = z.object({ quantity: z.number().int().min(0).max(1_000_000) });
export const FILE_KINDS = ["photo", "list", "prescription", "lab_slip", "doubt", "report"] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export const uploadSchema = z.object({ kind: z.enum(["list", "prescription", "lab_slip", "doubt", "photo"]), name: words(80, 2), phone, data: z.base64().max(11_000_000, "Choose a picture under 8 MB"), consent: z.literal(true, "Please agree first") });
export const reviewFileSchema = z.object({ status: z.enum(["approved", "refused"]), reading: z.string().trim().max(4000).optional() });
export const reportFileSchema = z.object({ data: z.base64().max(10_600_000, "Choose a PDF under 8 MB") });
export const cashSchema = z.object({ countedPaise: paise, note: z.string().trim().max(500).default(""), outletId: z.uuid().nullable().default(null) });

// ---- Other companies
export const googlePostSchema = z.object({ summary: words(1500, 10), linkTarget: z.enum(["site", "order", "book"]).default("site") });
export const googleReplySchema = z.object({ reply: words(4000, 2) });
export const googlePlaceSchema = z.object({ location: z.string().regex(/^accounts\/[\w-]+\/locations\/[\w-]+$/) });
export const connectionSchema = z.object({ provider: z.enum(["meta_page", "instagram", "borzo", "petpooja", "posist"]), externalId: z.string().trim().max(120).default(""), secret: z.string().trim().max(500).optional(), callbackSecret: z.string().trim().max(500).optional() });
export const publishPostSchema = z.object({ summary: words(1500, 10).optional() });
export const openReportSchema = z.object({ token, digits: z.string().regex(/^\d{4}$/) });
export const callRequestSchema = z.object({ leadId: z.uuid(), purpose: words(300, 5), dueAt: z.iso.datetime({ offset: true }).nullable().default(null) });
export const consentSchema = z.object({ callConsent: z.boolean().optional(), dnd: z.boolean().optional(), emailBasis: z.string().trim().min(5).max(200).nullable().optional(), email: z.union([z.literal(""), z.email()]).optional() });
/** Promotional calls only from 9 in the morning until 9 at night, Indian time. */
export const mayCallNow = (at: Date) => { const h = Number(istTime(at).slice(0, 2)); return h >= 9 && h < 21; };
export function nextCallTime(at: Date): Date { if (mayCallNow(at)) return at; const d = istDay(at); return Number(istTime(at).slice(0, 2)) < 9 ? atIst(d, "09:00") : atIst(addDays(d, 1), "09:00"); }
export const posSaleSchema = z.object({ outletCode: z.string().trim().min(1).max(60), externalId: z.string().trim().min(1).max(120), channel: z.enum(["dine_in", "takeaway", "swiggy", "zomato", "other"]), totalPaise: paise, soldAt: z.iso.datetime({ offset: true }) });
export const prospectSchema = z.object({ website: z.string().trim().max(300).default(""), name: words(160, 2), phone: phone.nullable().default(null), email: z.email().nullable().default(null), city: z.string().trim().max(80).default(""), category: z.string().trim().max(80).default(""), notes: z.string().trim().max(2000).default("") });
export const updateProspectSchema = z.object({ stage: z.enum(["new", "contacted", "interested", "client", "lost"]), notes: z.string().trim().max(2000) }).partial();
export const prospectCsvSchema = z.object({ csv: z.string().min(3).max(2_000_000) });
export const prospectSearchSchema = z.object({ query: words(160, 3) });
export const agencySchema = z.object({ name: words(60, 2).default("AccelSMB"), color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#0a5c50"), supportPhone: z.string().trim().max(20).default(""), showCredit: z.boolean().default(true) });
export type AgencyBrand = z.infer<typeof agencySchema>;

/** Commas inside quotes and doubled quotes are read as spreadsheets write them. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]]; let cell = "", quoted = false;
  const endCell = () => { rows.at(-1)!.push(cell.trim()); cell = ""; };
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) { if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true; else if (c === ",") endCell(); else if (c === "\n") { endCell(); rows.push([]); } else if (c !== "\r") cell += c;
  }
  endCell();
  const [head = [], ...body] = rows.filter((r) => r.some(Boolean)), names = head.map((h) => h.toLowerCase());
  return body.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] ?? ""])));
}
/** A leading =, +, - or @ would run as a formula when a spreadsheet opens the file. */
export const toCsv = (rows: (string | number | null)[][]) => rows.map((r) => r.map((v) => { const s = String(v ?? ""), safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; }).join(",")).join("\r\n");
