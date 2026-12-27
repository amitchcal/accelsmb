import { randomBytes } from "node:crypto";
import { addDays, addMonths, formatPaise, istDay, sumLines, type Bill, type BillLine, type BillPurpose, type BillView, type PayWith, type Principal, type billSchema, type enquirySchema, type membershipSchema } from "@accelsmb/core";
import { linkOrganisation } from "./organisations";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { alertBusiness } from "./alerts";
import { addTemplate, deliver, inBackground, saveLead } from "./chat";
import { as, iso, log, newToken, openTenant, tenantOf } from "./common";
import { HttpError, notFound } from "./errors";
import { isLocal } from "./llm";
import { cancelNudges } from "./nudges";
import { browserPaid, paymentKeyId, settle, startPayment } from "./payments";
import { reward } from "./rewards";
import { bot } from "./usage";

interface NewBill { kind: "estimate" | "invoice"; purpose: BillPurpose; leadId: string; title: string; lines: BillLine[]; discountPaise?: number; note?: string; dueOn?: string | null; validUntil?: string | null; details?: unknown; appointmentId?: string; membershipId?: string; estimateId?: string }
/** The total is always worked out here from the lines. */
export async function makeBill(tx: Tx, tenantId: string, b: NewBill): Promise<{ id: string; token: string; number: number; totalPaise: number }> {
  const totalPaise = sumLines(b.lines) - (b.discountPaise ?? 0), token = newToken();
  const [r] = await tx.query<{ id: string; number: string }>(
    `insert into bills (tenant_id, kind, purpose, lead_id, title, lines, discount_paise, total_paise, note, due_on, valid_until, details, appointment_id, membership_id, estimate_id, token, bill_number)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,0) returning id, bill_number as number`,
    [tenantId, b.kind, b.purpose, b.leadId, b.title, JSON.stringify(b.lines), b.discountPaise ?? 0, totalPaise, b.note ?? "", b.dueOn ?? null, b.validUntil ?? null, JSON.stringify(b.details ?? {}), b.appointmentId ?? null, b.membershipId ?? null, b.estimateId ?? null, token]);
  return { id: r!.id, token, number: Number(r!.number), totalPaise };
}
/** Someone who wrote on Instagram or by email may have no phone number. Their bill is made all the same, and staff pass on its link. */
const hasPhone = async (tx: Tx, tenantId: string, leadId: string) => (await tx.query("select 1 from leads_crm where tenant_id = $1 and id = $2 and phone is not null", [tenantId, leadId])).length > 0;
async function announce(tx: Tx, tenantId: string, billId: string): Promise<string | null> {
  const t = await tenantOf(tx, tenantId), [b] = await tx.query<{ kind: string; number: string; total: string; token: string; leadId: string | null }>(`select kind, bill_number as number, total_paise as total, token, lead_id as "leadId" from bills where tenant_id = $1 and id = $2`, [tenantId, billId]);
  return b?.leadId && (await hasPhone(tx, tenantId, b.leadId)) ? addTemplate(tx, tenantId, b.leadId, b.kind === "estimate" ? "accelsmb_estimate" : "accelsmb_invoice", [t.name, b.number, formatPaise(Number(b.total)), `${t.url}/bill/${b.token}`]) : null;
}

const BILL = `b.id, b.kind, b.bill_number::float8 as number, b.purpose, b.title, b.lines, b.discount_paise::float8 as "discountPaise", b.total_paise::float8 as "totalPaise", b.status, b.note, b.due_on::text as "dueOn", b.valid_until::text as "validUntil", b.created_at as "createdAt", b.paid_at as "paidAt", b.paid_how as "paidHow", b.token, b.lead_id as "leadId", coalesce(l.name, '') as name, l.phone, b.details`;
export const listBills = (who: Principal, id: string): Promise<Bill[]> => as(who, async (tx) => {
  const t = await tenantOf(tx, id);
  return (await tx.query<Omit<Bill, "url"> & { token: string }>(`select ${BILL} from bills b left join leads_crm l on l.id = b.lead_id where b.tenant_id = $1 order by (b.status in ('paid','declined','cancelled')), b.created_at desc limit 300`, [id])).map(({ token, ...b }) => ({ ...b, createdAt: iso(b.createdAt)!, paidAt: iso(b.paidAt), url: `${t.url}/bill/${token}` }));
});
export async function createBill(who: Principal, id: string, v: z.output<typeof billSchema>) {
  const out = await as(who, async (tx) => {
    if (!(await tx.query("select 1 from leads_crm where tenant_id = $1 and id = $2", [id, v.leadId])).length) throw notFound();
    const b = await makeBill(tx, id, { ...v, validUntil: v.kind === "estimate" ? addDays(istDay(), 15) : null });
    await log(tx, who, id, "bill.created", { number: b.number, totalPaise: b.totalPaise });
    return { ...b, send: await announce(tx, id, b.id) };
  });
  if (out.send) await deliver(id, out.send);
  return { id: out.id };
}
/** Money received outside the app. */
export async function markPaid(who: Principal, id: string, billId: string, how: string) {
  const send = await as(who, async (tx) => { const s = await paidIn(tx, id, billId, how); if (s === false) throw new HttpError(409, "order_changed", "This invoice is not waiting for payment"); await log(tx, who, id, "bill.paid", { billId, how }); return s; });
  await finish(id, send);
}
export const cancelBill = (who: Principal, id: string, billId: string) => as(who, async (tx) => {
  if (!(await tx.query("update bills set status = 'cancelled', updated_at = now() where tenant_id = $1 and id = $2 and status in ('draft','sent','accepted') returning id", [id, billId])).length) throw new HttpError(409, "order_changed", "This cannot be cancelled any more");
  await cancelNudges(tx, id, `late:${billId}`, "The invoice was cancelled");
});
/** Marks an invoice paid and does what it was for: confirms a visit, extends a membership, adds points. False when it was not waiting. */
export async function paidIn(tx: Tx, tenantId: string, billId: string, how: string): Promise<string[] | false> {
  const [b] = await tx.query<{ leadId: string | null; total: string; token: string; appointmentId: string | null; membershipId: string | null; purpose: string }>(`update bills set status = 'paid', paid_at = now(), paid_how = $3, updated_at = now() where tenant_id = $1 and id = $2 and kind = 'invoice' and status = 'sent' returning lead_id as "leadId", total_paise as total, token, appointment_id as "appointmentId", membership_id as "membershipId", purpose`, [tenantId, billId, how]);
  if (!b) return false;
  const t = await tenantOf(tx, tenantId), sends: string[] = [];
  await cancelNudges(tx, tenantId, `late:${billId}`, "The invoice was paid");
  if (b.appointmentId) { const { advancePaid } = await import("./bookings"), r = await advancePaid(tx, tenantId, b.appointmentId); if (r.send) sends.push(r.send); }
  if (b.membershipId && b.purpose === "renewal") await extend(tx, tenantId, b.membershipId);
  if (b.leadId) {
    await reward(tx, tenantId, b.leadId, Number(b.total), `bill:${billId}`);
    await tx.query("update leads_crm set stage = 'won', last_interaction_at = now() where tenant_id = $1 and id = $2", [tenantId, b.leadId]);
    if (await hasPhone(tx, tenantId, b.leadId)) sends.push(await addTemplate(tx, tenantId, b.leadId, "accelsmb_receipt", [t.name, formatPaise(Number(b.total)), `${t.url}/bill/${b.token}`]));
  }
  return sends;
}
export const finish = (id: string, sends: string[]) => inBackground(async () => { for (const s of sends) await deliver(id, s); });

// ---- Memberships are renewed by paying an invoice
async function extend(tx: Tx, tenantId: string, membershipId: string) {
  const [m] = await tx.query<{ leadId: string; plan: string; price: string; months: number; ends: string }>(`select lead_id as "leadId", plan, price_paise as price, months, expires_on::text as ends from memberships where tenant_id = $1 and id = $2`, [tenantId, membershipId]);
  // Paying early keeps the days that are left; paying late starts today.
  const today = istDay(), from = m!.ends >= today ? addDays(m!.ends, 1) : today;
  await tx.query("insert into memberships (tenant_id, lead_id, plan, price_paise, months, starts_on, expires_on) values ($1,$2,$3,$4,$5,$6,$7)", [tenantId, m!.leadId, m!.plan, m!.price, m!.months, from, addDays(addMonths(from, m!.months), -1)]);
  await cancelNudges(tx, tenantId, `renewal:${membershipId}`, "The plan was renewed");
}
/** One open renewal invoice for each membership, made when first needed. */
export async function renewalInvoice(tx: Tx, tenantId: string, membershipId: string): Promise<string> {
  const [open] = await tx.query<{ token: string }>("select token from bills where tenant_id = $1 and membership_id = $2 and purpose = 'renewal' and status = 'sent' limit 1", [tenantId, membershipId]);
  if (open) return open.token;
  const [m] = await tx.query<{ leadId: string; plan: string; price: number; months: number; ends: string }>(`select lead_id as "leadId", plan, price_paise::float8 as price, months, expires_on::text as ends from memberships where tenant_id = $1 and id = $2`, [tenantId, membershipId]);
  if (!m) throw notFound();
  return (await makeBill(tx, tenantId, { kind: "invoice", purpose: "renewal", leadId: m.leadId, title: `Renewal: ${m.plan}`, lines: [{ name: `${m.plan}, ${m.months} ${m.months === 1 ? "month" : "months"}`, qty: 1, pricePaise: m.price }], dueOn: m.ends, membershipId })).token;
}
export const startMembership = (who: Principal, id: string, v: z.output<typeof membershipSchema>) => as(who, async (tx) => {
  if (!(await tx.query("select 1 from leads_crm where tenant_id = $1 and id = $2", [id, v.leadId])).length) throw notFound();
  const [m] = await tx.query<{ id: string }>("insert into memberships (tenant_id, lead_id, plan, price_paise, months, starts_on, expires_on) values ($1,$2,$3,$4,$5,$6,$7) returning id", [id, v.leadId, v.plan, v.pricePaise, v.months, v.startsOn, addDays(addMonths(v.startsOn, v.months), -1)]);
  await tx.query("update leads_crm set stage = 'won' where tenant_id = $1 and id = $2", [id, v.leadId]);
  await log(tx, who, id, "membership.started", { membershipId: m!.id });
  return { id: m!.id };
});

// ---- Bulk, corporate and bridal enquiries (FC-09)
/** Works out an estimate at once from the client's own prices. With no items it uses the price per plate, or leaves the total to the team. */
export async function enquire(id: string, v: z.output<typeof enquirySchema>, channel = "web", link: string | null = null): Promise<{ token: string | null }> {
  const out = await as(bot(id), async (tx) => {
    const t = channel === "web" ? await openTenant(tx, id) : await tenantOf(tx, id);
    if (!t.features.includes(v.purpose) || !t.modules.bills) throw notFound();
    if ((await tx.query("select 1 from bills where tenant_id = $1 and kind = 'estimate' and created_at > now() - interval '10 minutes'", [id])).length >= 40) throw new HttpError(429, "rate_limited", "Please try again in a few minutes");
    const lead = await saveLead(tx, id, { phone: v.phone, name: v.name, source: channel === "web" ? "estimate" : channel, consent: v.consent, link });
    const rows = v.items.length ? await tx.query<{ id: string; name: string; price: number }>("select id, name, price_paise::float8 as price from catalog_items where tenant_id = $1 and is_active and price_paise > 0 and id = any($2::uuid[])", [id, v.items.map((i) => i.id)]) : [];
    const lines: BillLine[] = v.items.flatMap((i) => { const r = rows.find((x) => x.id === i.id); return r ? [{ name: r.name, qty: i.qty, pricePaise: r.price }] : []; });
    if (!lines.length && v.purpose === "catering" && t.growth.cateringPerPlatePaise) lines.push({ name: "Catering, per plate", qty: v.people, pricePaise: t.growth.cateringPerPlatePaise });
    const about = [v.organisation, `${v.people} people`, v.day, v.place, v.note].filter(Boolean).join(", ");
    if (v.organisation && t.modules.corporate) await linkOrganisation(tx, id, lead.id, v);
    await tx.query("update leads_crm set notes = left(concat_ws(E'\\n', nullif(notes, ''), $3::text), 4000), stage = case when stage = 'new' then 'contacted' else stage end where tenant_id = $1 and id = $2", [id, lead.id, `${v.purpose} enquiry: ${about}`]);
    if (!lines.length) return { token: null, send: null, leadId: lead.id, total: 0 };
    const b = await makeBill(tx, id, { kind: "estimate", purpose: v.purpose, leadId: lead.id, title: { catering: "Catering", gifting: "Corporate gifting", bridal: "Bridal package", tests: "Tests" }[v.purpose], lines, validUntil: addDays(istDay(), 15), details: { people: v.people, day: v.day, place: v.place }, note: v.note });
    return { token: b.token, send: await announce(tx, id, b.id), leadId: lead.id, total: b.totalPaise };
  });
  await inBackground(async () => { if (out.send) await deliver(id, out.send); await alertBusiness(id, "alertEstimate", `${v.name}, ${v.people}${out.total ? `, ${formatPaise(out.total)}` : ""}`, out.token ? "/app/bills" : `/app/customers/${out.leadId}`); });
  return { token: out.token };
}

// ---- The customer's own page for one estimate or invoice
type Mine = { id: string; kind: string; status: string; total: number; number: number; valid: boolean };
async function mine(tx: Tx, id: string, token: string): Promise<Mine> {
  const [b] = await tx.query<Mine>("select id, kind, status, total_paise::float8 as total, bill_number::float8 as number, coalesce(valid_until >= (now() at time zone 'Asia/Kolkata')::date, true) as valid from bills where tenant_id = $1 and token = $2", [id, token]);
  if (!b) throw notFound();
  return b;
}
export const viewBill = async (id: string, token: string): Promise<BillView> => {
  const online = isLocal() || !!(await paymentKeyId(id));
  return as(bot(id), async (tx) => {
    const t = await openTenant(tx, id), m = await mine(tx, id, token);
    const [b] = await tx.query<Bill>(`select ${BILL} from bills b left join leads_crm l on l.id = b.lead_id where b.id = $1`, [m.id]);
    const [next] = await tx.query<{ token: string }>("select token from bills where tenant_id = $1 and estimate_id = $2 and status <> 'cancelled' order by created_at desc limit 1", [id, m.id]);
    return { kind: b!.kind, number: b!.number, purpose: b!.purpose, title: b!.title, lines: b!.lines, discountPaise: b!.discountPaise, totalPaise: b!.totalPaise, status: b!.status, note: b!.note, dueOn: b!.dueOn, validUntil: b!.validUntil, createdAt: iso(b!.createdAt)!, paidAt: iso(b!.paidAt), name: b!.name, business: { name: t.profile.legalName || t.name, address: [t.profile.address, t.profile.city].filter(Boolean).join(", "), phone: t.profile.phone }, canPay: b!.kind === "invoice" && b!.status === "sent" && b!.totalPaise >= 100 && t.modules.payments && online, canAnswer: b!.kind === "estimate" && b!.status === "sent" && m.valid, invoice: next?.token ?? null };
  });
};
/** Accepting an estimate makes the invoice at once. */
export async function answerBill(id: string, token: string, accept: boolean): Promise<BillView> {
  const out = await as(bot(id), async (tx) => {
    await openTenant(tx, id);
    const m = await mine(tx, id, token);
    if (!m.valid) throw new HttpError(409, "expired", "This estimate is no longer valid. Please ask for a new one.");
    const [b] = await tx.query<Bill>(`with b as (update bills set status = $3, updated_at = now() where tenant_id = $1 and id = $2 and kind = 'estimate' and status = 'sent' returning *) select ${BILL} from b left join leads_crm l on l.id = b.lead_id`, [id, m.id, accept ? "accepted" : "declined"]);
    if (!b) return null; // pressing twice changes nothing
    if (accept && b.leadId) { await makeBill(tx, id, { kind: "invoice", purpose: b.purpose, leadId: b.leadId, title: b.title, lines: b.lines, discountPaise: b.discountPaise, note: b.note, dueOn: addDays(istDay(), 3), estimateId: b.id, details: b.details }); await tx.query("update leads_crm set stage = 'booked' where tenant_id = $1 and id = $2 and stage <> 'won'", [id, b.leadId]); }
    return b;
  });
  if (out) await inBackground(() => alertBusiness(id, accept ? "alertAccepted" : "alertDeclined", `${out.name}, ${formatPaise(out.totalPaise)}`, "/app/bills"));
  return viewBill(id, token);
}
export async function payBill(id: string, token: string): Promise<PayWith> {
  const b = await as(bot(id), async (tx) => { const t = await openTenant(tx, id); if (!t.modules.payments) throw new HttpError(409, "no_online_payment", "Online payment is not set up"); return mine(tx, id, token); });
  if (b.kind !== "invoice" || b.status !== "sent") throw new HttpError(409, "order_changed", "This invoice is not waiting for payment");
  return startPayment(id, { billId: b.id }, b.number, b.total);
}
export async function billPaid(id: string, token: string, ref: string, paymentId: string, signature: string): Promise<BillView> {
  const [known] = await as(bot(id), (tx) => tx.query("select 1 from payments p join bills b on b.id = p.bill_id where p.tenant_id = $1 and b.token = $2 and p.provider_order_id = $3", [id, token, ref]));
  if (!known) throw notFound();
  await browserPaid(id, ref, paymentId, signature);
  return viewBill(id, token);
}
export async function practicePayBill(id: string, token: string): Promise<BillView> {
  if (!isLocal() || (await paymentKeyId(id))) throw notFound();
  const [p] = await as(bot(id), (tx) => tx.query<{ ref: string; amount: string }>("select p.provider_order_id as ref, p.amount_paise as amount from payments p join bills b on b.id = p.bill_id where p.tenant_id = $1 and b.token = $2 and p.provider = 'practice' order by p.created_at desc limit 1", [id, token]));
  if (!p) throw notFound();
  await settle(id, p.ref, `practice_pay_${randomBytes(9).toString("base64url")}`, Number(p.amount));
  return viewBill(id, token);
}
