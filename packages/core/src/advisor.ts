import { z } from "zod";
import { addMonths } from "./growth.ts";
import { profileSchema, type RegistrationKind } from "./schemas.ts";
import { ADVICE_WORDS } from "./advice-words.ts";

/** What people who help with investments, insurance and loans need (FIN-01 to FIN-05). Nothing here values, compares or recommends a product. */
export const PRODUCT_GROUPS = ["investments", "insurance", "loans"] as const;
export type ProductGroup = (typeof PRODUCT_GROUPS)[number];
export const DUE_KINDS = ["renewal", "sip", "maturity", "emi"] as const;
export type DueKind = (typeof DUE_KINDS)[number];
export const APPLICATION_STAGES = ["papers", "submitted", "review", "approved", "completed", "declined"] as const;
export type ApplicationStage = (typeof APPLICATION_STAGES)[number];
export const caseClosed = (s: ApplicationStage) => s === "completed" || s === "declined";
/** How many days before the date a customer who agreed is reminded. */
export const REMIND_DAYS: Record<DueKind, number[]> = { renewal: [30, 7, 1], sip: [3], maturity: [30, 7], emi: [3] };

const words = (max: number, min = 0) => z.string().trim().min(min).max(max);
export const registrationsSchema = z.object({ registrations: profileSchema.shape.registrations });

export const holdingSchema = z.object({
  leadId: z.uuid(), /** Empty when it belongs to the customer. */ member: words(80).default(""), category: z.enum(PRODUCT_GROUPS), product: words(120, 2), provider: words(120).default(""),
  /** Never the whole policy, folio or loan number. */ ending: words(4).default(""), amountPaise: z.number().int().min(0).max(100_000_000_00).default(0),
  dueKind: z.enum(DUE_KINDS).nullable().default(null), dueOn: z.iso.date().nullable().default(null), everyMonths: z.union([z.literal(0), z.literal(1), z.literal(3), z.literal(6), z.literal(12)]).default(0),
}).refine((v) => (v.dueKind === null) === (v.dueOn === null), { path: ["dueOn"], message: "Choose both the kind of date and the day, or neither" });
export const applicationSchema = z.object({ leadId: z.uuid(), member: words(80).default(""), category: z.enum(PRODUCT_GROUPS), product: words(120, 2), provider: words(120).default(""), papers: z.array(words(80, 2)).max(15).default([]), note: words(500).default("") });
export const updateApplicationSchema = z.object({ stage: z.enum(APPLICATION_STAGES), papers: z.array(z.object({ name: words(80, 2), got: z.boolean() })).max(15), note: words(500) }).partial();

export interface Holding { id: string; leadId: string; name: string; phone: string | null; member: string; category: ProductGroup; product: string; provider: string; ending: string; amountPaise: number; dueKind: DueKind | null; dueOn: string | null; everyMonths: number; daysLeft: number | null; /** Whether this customer agreed to WhatsApp messages and has not stopped them. */ mayRemind: boolean; remindedAt: string | null }
export interface Application { id: string; leadId: string; name: string; phone: string | null; member: string; category: ProductGroup; product: string; provider: string; stage: ApplicationStage; papers: { name: string; got: boolean }[]; note: string; createdAt: string; movedAt: string }

/** The next date after `after`, counted from the first one, so that the 31st stays the 31st in months that have it. */
export function nextDue(first: string, everyMonths: number, after: string): string {
  let n = 0, day = first;
  while (day <= after) day = addMonths(first, ++n * everyMonths);
  return day;
}
/** People's own names first, then the customer's family, in the order they were added. */
export const byMember = (list: Holding[]) => [...Map.groupBy(list, (h) => h.member)].sort(([a], [b]) => Number(!!a) - Number(!!b));

/** True when somebody asks what to buy or what they will earn. Such a question always goes to a person. */
export function asksForAdvice(text: string): boolean {
  const s = text.toLowerCase();
  if (!ADVICE_WORDS.product.test(s)) return false;
  return ADVICE_WORDS.advice.test(s) || ADVICE_WORDS.earn.test(s) || (ADVICE_WORDS.which.test(s) && !ADVICE_WORDS.papers.test(s));
}

type Call = <T>(method: string, path: string, body?: unknown) => Promise<T>;
type Ok = { ok: true };
export const advisorCalls = (call: Call) => ({
  holdings: (id: string) => call<Holding[]>("GET", `/tenants/${id}/holdings`),
  addHolding: (id: string, v: unknown) => call<{ id: string }>("POST", `/tenants/${id}/holdings`, v),
  saveHolding: (id: string, holding: string, v: unknown) => call<Ok>("PUT", `/tenants/${id}/holdings/${holding}`, v),
  closeHolding: (id: string, holding: string) => call<Ok>("POST", `/tenants/${id}/holdings/${holding}/close`, {}),
  dueDone: (id: string, holding: string) => call<Ok>("POST", `/tenants/${id}/holdings/${holding}/done`, {}),
  applications: (id: string) => call<Application[]>("GET", `/tenants/${id}/applications`),
  addApplication: (id: string, v: unknown) => call<{ id: string }>("POST", `/tenants/${id}/applications`, v),
  updateApplication: (id: string, application: string, v: unknown) => call<Ok>("PATCH", `/tenants/${id}/applications/${application}`, v),
  registrations: (id: string) => call<{ kind: RegistrationKind; number: string }[]>("GET", `/tenants/${id}/registrations`),
  saveRegistrations: (id: string, registrations: { kind: RegistrationKind; number: string }[]) => call<Ok>("PUT", `/tenants/${id}/registrations`, { registrations }),
});
