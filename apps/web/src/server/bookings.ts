import { addDays, atIst, customerText, detectLocale, freeSlots, istDay, istTime, nextAppointment, type Appointment, type Feature, type AppointmentStatus, type BookingView, type Principal, type Resource, type bookSchema, type moveAppointmentSchema, type resourceSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { alertBusiness } from "./alerts";
import { makeBill } from "./bills";
import { addTemplate, deliver, inBackground, saveLead, stopFollowups } from "./chat";
import { as, iso, log, newToken, openTenant, tenantOf, ymd, type Tenant } from "./common";
import { HttpError, notFound } from "./errors";
import { syncCalendar } from "./google";
import { cancelNudges, planNudge, reminderTime } from "./nudges";
import { bot } from "./usage";

const RES = `r.id, r.name, r.kind, r.node_id as "outletId", r.minutes, r.seats, r.advance_paise::float8 as "advancePaise", r.is_active as "isActive"`;
export const listResources = (who: Principal, id: string): Promise<Resource[]> => as(who, (tx) => tx.query<Resource>(`select ${RES} from resources r where r.tenant_id = $1 order by r.is_active desc, r.kind, r.name, r.id`, [id]));
const place = async (tx: Tx, id: string, outletId: string | null, who: Principal) => {
  const at = who.nodeId ?? outletId, [n] = await tx.query<{ id: string }>("select id from nodes where tenant_id = $1 and ($2::uuid is null or id = $2) order by is_hq desc, created_at limit 1", [id, at]);
  if (!n) throw notFound();
  return n.id;
};
export const createResource = (who: Principal, id: string, v: z.output<typeof resourceSchema>) => as(who, async (tx) => {
  const [r] = await tx.query<{ id: string }>("insert into resources (tenant_id, node_id, name, kind, minutes, seats, advance_paise, is_active) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id", [id, await place(tx, id, v.outletId, who), v.name, v.kind, v.minutes, v.seats, v.advancePaise, v.isActive]);
  await log(tx, who, id, "resource.created", { name: v.name });
  return { id: r!.id };
});
export const updateResource = (who: Principal, id: string, resourceId: string, v: z.output<typeof resourceSchema>) => as(who, async (tx) => {
  if (!(await tx.query("update resources set name=$3, minutes=$4, seats=$5, advance_paise=$6, is_active=$7 where tenant_id=$1 and id=$2 returning id", [id, resourceId, v.name, v.minutes, v.seats, v.advancePaise, v.isActive])).length) throw notFound();
});

/** What visitors may book, with the services that go with it. */
export const bookingChoices = (id: string) => as(bot(id), async (tx) => {
  const t = await openTenant(tx, id);
  if (!["bookings", "queue", "tables", "home_visits", "trials"].some((f) => t.features.includes(f as Feature))) return [];
  return tx.query<Resource & { outletName: string }>(`select ${RES}, n.name as "outletName" from resources r join nodes n on n.id = r.node_id and n.is_active where r.tenant_id = $1 and r.is_active order by r.kind, r.name, r.id`, [id]);
});
async function busy(tx: Tx, resourceId: string, day: string): Promise<{ from: Date; to: Date }[]> {
  return (await tx.query<{ from: Date; to: Date }>(`select starts_at as "from", ends_at as "to" from appointments where resource_id = $1 and starts_at is not null and status not in ('cancelled','no_show','waitlist') and starts_at < $3 and ends_at > $2`,
    [resourceId, atIst(day, "00:00").toISOString(), atIst(addDays(day, 1), "00:00").toISOString()])).map((b) => ({ from: new Date(b.from), to: new Date(b.to) }));
}
const inRange = (day: string) => { const today = istDay(); if (day < today || day > addDays(today, 90)) throw new HttpError(400, "invalid", "Choose a day in the next 90 days"); };
async function slotsIn(tx: Tx, t: Tenant, resourceId: string, day: string) {
  const [r] = await tx.query<Resource & { hours: Tenant["profile"]["hours"] | null }>(`select ${RES}, r.hours from resources r where r.tenant_id = $1 and r.id = $2 and r.is_active`, [t.id, resourceId]);
  if (!r) throw notFound();
  return { r, slots: r.kind === "queue" ? [] : freeSlots(r.hours ?? t.profile.hours, day, r.minutes, await busy(tx, resourceId, day)) };
}
export async function slots(id: string, resourceId: string, day: string): Promise<{ slots: string[]; waiting: number }> {
  inRange(day);
  return as(bot(id), async (tx) => {
    const { slots } = await slotsIn(tx, await openTenant(tx, id), resourceId, day);
    const [q] = await tx.query<{ n: number }>("select count(*)::int as n from appointments where resource_id = $1 and day = $2 and queue_number is not null and status in ('booked','arrived')", [resourceId, day]);
    return { slots, waiting: q!.n };
  });
}

export const whenText = (t: Tenant, a: { startsAt: Date | string | null; day: Date | string }) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", ...(a.startsAt ? { hour: "numeric", minute: "2-digit" } : {}) }).format(a.startsAt ? new Date(a.startsAt) : atIst(ymd(a.day), "12:00"));
interface Made { id: string; token: string; leadId: string; send: string | null; bill: string | null; status: AppointmentStatus }
/** Makes a booking for a visitor, for staff at the desk, or from a chat. The database refuses a second booking of the same time. */
async function make(tx: Tx, t: Tenant, v: z.output<typeof bookSchema>, channel: string, link: string | null): Promise<Made> {
  await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`book:${v.resourceId}:${v.day}`]);
  const { r, slots } = await slotsIn(tx, t, v.resourceId, v.day);
  if (r.kind === "home_visit" && v.address.length < 5) throw new HttpError(400, "invalid", "Enter the address for the visit");
  if (v.party > r.seats && r.kind === "table") throw new HttpError(409, "party_too_large", `This table seats ${r.seats}`);
  const waiting = r.kind === "table" && v.waitlist && v.day === istDay(), queued = r.kind === "queue";
  if (!waiting && !queued && (!v.time || !slots.includes(v.time))) throw new HttpError(409, "slot_taken", "That time has just been taken. Please choose another.");
  const item = v.itemId ? (await tx.query<{ name: string }>("select name from catalog_items where tenant_id = $1 and id = $2 and is_active", [t.id, v.itemId]))[0] : null;
  if (v.itemId && !item) throw notFound();
  const lead = await saveLead(tx, t.id, { phone: v.phone, name: v.name, source: channel === "web" ? "booking" : channel, consent: v.consent, link });
  if ((await tx.query("select 1 from appointments where tenant_id = $1 and phone = $2 and status in ('booked','waitlist','awaiting_payment') and day >= $3", [t.id, v.phone, istDay()])).length >= 6) throw new HttpError(429, "rate_limited", "This number already has six open bookings");
  await tx.query("update leads_crm set stage = case when stage in ('new','contacted','lost') then 'booked' else stage end where tenant_id = $1 and id = $2", [t.id, lead.id]);
  await stopFollowups(tx, t.id, lead.id, "The customer booked");
  const start = waiting || queued ? null : atIst(v.day, v.time!), end = start && new Date(start.getTime() + r.minutes * 60_000), status: AppointmentStatus = waiting ? "waitlist" : r.advancePaise > 0 && t.modules.payments && channel === "web" ? "awaiting_payment" : "booked", token = newToken();
  const [a] = await tx.query<{ id: string; number: number | null }>(
    `insert into appointments (tenant_id, node_id, resource_id, lead_id, service, item_id, day, starts_at, ends_at, queue_number, party, name, phone, address, note, status, token, channel)
     select $1, r.node_id, r.id, $3, $4, $5, $6, $7, $8, case when $9::boolean then (select coalesce(max(queue_number), 0) + 1 from appointments where resource_id = r.id and day = $6) end, $10,$11,$12,$13,$14,$15,$16,$17 from resources r where r.id = $2 returning id, queue_number as number`,
    [t.id, r.id, lead.id, item?.name ?? "", v.itemId, v.day, start?.toISOString() ?? null, end?.toISOString() ?? null, queued, v.party, v.name, v.phone, v.address, v.note, status, token, channel]);
  const bill = status === "awaiting_payment" ? (await makeBill(tx, t.id, { kind: "invoice", purpose: "advance", leadId: lead.id, title: `Advance: ${item?.name || r.name}`, lines: [{ name: `Advance for ${item?.name || r.name}, ${whenText(t, { startsAt: start, day: v.day })}`, qty: 1, pricePaise: r.advancePaise }], appointmentId: a!.id })).token : null;
  const send = status === "awaiting_payment" || waiting ? null : await tellBooked(tx, t, a!.id);
  return { id: a!.id, token, leadId: lead.id, send, bill, status };
}
/** Confirms on WhatsApp and plans the reminder. */
export async function tellBooked(tx: Tx, t: Tenant, appointmentId: string): Promise<string | null> {
  const [a] = await tx.query<{ leadId: string | null; what: string; startsAt: Date | null; day: Date; number: number | null; token: string }>(`select a.lead_id as "leadId", coalesce(nullif(a.service, ''), r.name) as what, a.starts_at as "startsAt", a.day, a.queue_number as number, a.token from appointments a join resources r on r.id = a.resource_id where a.tenant_id = $1 and a.id = $2`, [t.id, appointmentId]);
  if (!a?.leadId) return null;
  const url = `${t.url}/book/${a.token}`;
  if (a.number) return addTemplate(tx, t.id, a.leadId, "accelsmb_queue", [t.name, String(a.number), a.what, url]);
  const at = whenText(t, a), due = a.startsAt && reminderTime(new Date(a.startsAt));
  if (due) await planNudge(tx, t.id, { leadId: a.leadId, kind: "booking", ref: `remind:${appointmentId}`, template: "accelsmb_booking_reminder", params: [t.name, a.what, at, url], due });
  return addTemplate(tx, t.id, a.leadId, "accelsmb_booking", [t.name, a.what, at, url]);
}
const afterBooking = (id: string, m: Made, title: string) => inBackground(async () => {
  if (m.send) await deliver(id, m.send);
  await alertBusiness(id, "alertBooking", title, "/app/bookings");
  await syncCalendar(id, m.id);
});
export async function book(id: string, v: z.output<typeof bookSchema>, channel = "web", link: string | null = null): Promise<{ token: string; bill: string | null }> {
  inRange(v.day);
  const m = await as(bot(id), async (tx) => {
    if ((await tx.query("select 1 from appointments where tenant_id = $1 and channel = 'web' and created_at > now() - interval '10 minutes'", [id])).length >= 60) throw new HttpError(429, "rate_limited", "Please try again in a few minutes");
    return make(tx, await openTenant(tx, id), v, channel, link);
  });
  await afterBooking(id, m, `${v.name}, ${v.day} ${v.time ?? ""}`);
  return { token: m.token, bill: m.bill };
}
export async function bookForCustomer(who: Principal, id: string, v: z.output<typeof bookSchema>) {
  inRange(v.day);
  const m = await as(who, async (tx) => make(tx, await tenantOf(tx, id), v, "manual", null));
  await afterBooking(id, m, `${v.name}, ${v.day} ${v.time ?? ""}`);
  return { id: m.id };
}

const APPT = `a.id, a.resource_id as "resourceId", r.name as "resourceName", r.kind, a.service, a.day::text as day, a.starts_at as "startsAt", a.queue_number as "queueNumber", a.party, a.name, a.phone, a.address, a.note, a.status, a.lead_id as "leadId", a.channel`;
export const listAppointments = (who: Principal, id: string, from: string, days: number): Promise<Appointment[]> => as(who, async (tx) =>
  (await tx.query<Appointment>(`select ${APPT} from appointments a join resources r on r.id = a.resource_id where a.tenant_id = $1 and a.day between $2::date and $2::date + $3::int order by a.day, a.starts_at nulls first, a.queue_number nulls last, a.created_at limit 500`, [id, from, days - 1])).map((a) => ({ ...a, startsAt: iso(a.startsAt) })));

/** Every change of a booking goes through here. */
async function move(tx: Tx, t: Tenant, appointmentId: string, to: AppointmentStatus, time?: string): Promise<{ sends: string[]; leadId: string | null }> {
  const [a] = await tx.query<{ status: AppointmentStatus; leadId: string | null; resourceId: string; day: Date; startsAt: Date | null; what: string; minutes: number; number: number | null }>(
    `select a.status, a.lead_id as "leadId", a.resource_id as "resourceId", a.day, a.starts_at as "startsAt", coalesce(nullif(a.service, ''), r.name) as what, r.minutes, a.queue_number as number from appointments a join resources r on r.id = a.resource_id where a.tenant_id = $1 and a.id = $2 for update of a`, [t.id, appointmentId]);
  if (!a) throw notFound();
  if (!nextAppointment(a.status).includes(to)) throw new HttpError(409, "order_changed", `This booking cannot go from ${a.status} to ${to}`);
  const sends: string[] = [];
  if (a.status === "waitlist" && to === "booked") {
    // From the waiting list to a table that is free now; the time is the present moment unless staff choose one.
    const start = time ? atIst(ymd(a.day), time) : new Date(Math.ceil(Date.now() / 60_000) * 60_000), end = new Date(start.getTime() + a.minutes * 60_000);
    if ((await busy(tx, a.resourceId, ymd(a.day))).some((b) => b.from < end && b.to > start)) throw new HttpError(409, "slot_taken", "That table is not free yet");
    await tx.query("update appointments set starts_at = $3, ends_at = $4 where tenant_id = $1 and id = $2", [t.id, appointmentId, start.toISOString(), end.toISOString()]);
    if (a.leadId) sends.push(await addTemplate(tx, t.id, a.leadId, "accelsmb_waitlist_ready", [t.name, istTime(start), "10"]));
  }
  await tx.query("update appointments set status = $3, updated_at = now() where tenant_id = $1 and id = $2", [t.id, appointmentId, to]);
  if (to === "cancelled" || to === "no_show") {
    await cancelNudges(tx, t.id, `remind:${appointmentId}`, "The booking was cancelled");
    // An advance already paid goes back when the business or customer cancels, not when the customer never came.
    if (to === "cancelled") {
      await tx.query("update payments p set status = 'refund_due', updated_at = now() from bills b where p.tenant_id = $1 and b.id = p.bill_id and b.appointment_id = $2 and p.status = 'paid'", [t.id, appointmentId]);
      await tx.query("update bills set status = 'cancelled', updated_at = now() where tenant_id = $1 and appointment_id = $2 and status in ('sent','paid')", [t.id, appointmentId]);
      if (a.leadId && a.status !== "awaiting_payment") sends.push(await addTemplate(tx, t.id, a.leadId, "accelsmb_booking_cancelled", [t.name, a.what, whenText(t, a)]));
    }
  }
  if (to === "done" && a.leadId) {
    const { planReview } = await import("./jobs");
    await tx.query("update leads_crm set stage = 'won', last_interaction_at = now() where tenant_id = $1 and id = $2", [t.id, a.leadId]);
    await planReview(tx, t.id, a.leadId);
  }
  // When the queue moves, the person two places back is told to get ready.
  if (a.number && (to === "serving" || to === "done" || to === "cancelled" || to === "no_show")) {
    const line = await tx.query<{ id: string; leadId: string | null; number: number }>(`select id, lead_id as "leadId", queue_number as number from appointments where resource_id = $1 and day = $2::date and status in ('booked','arrived') order by queue_number limit 2`, [a.resourceId, ymd(a.day)]);
    for (const n of line) if (n.leadId && (await planNudge(tx, t.id, { leadId: n.leadId, kind: "queue", ref: `soon:${n.id}`, template: "accelsmb_queue_soon", params: [t.name, String(n.number)] }))) {
      await tx.query("update nudges set status = 'sent', sent_at = now() where tenant_id = $1 and ref = $2", [t.id, `soon:${n.id}`]);
      sends.push(await addTemplate(tx, t.id, n.leadId, "accelsmb_queue_soon", [t.name, String(n.number)]));
    }
  }
  return { sends, leadId: a.leadId };
}
const settleMove = (id: string, appointmentId: string, sends: string[]) => inBackground(async () => { for (const s of sends) await deliver(id, s); await syncCalendar(id, appointmentId); const { refundDue } = await import("./payments"); await refundDue(id); });
export async function moveAppointment(who: Principal, id: string, appointmentId: string, v: z.output<typeof moveAppointmentSchema>) {
  const out = await as(who, async (tx) => { const m = await move(tx, await tenantOf(tx, id), appointmentId, v.to, v.time); await log(tx, who, id, `booking.${v.to}`, { appointmentId }); return m; });
  await settleMove(id, appointmentId, out.sends);
}
/** Called when the advance has truly arrived. */
export async function advancePaid(tx: Tx, tenantId: string, appointmentId: string): Promise<{ ok: boolean; send: string | null }> {
  const t = await tenantOf(tx, tenantId), [a] = await tx.query("update appointments set status = 'booked', updated_at = now() where tenant_id = $1 and id = $2 and status = 'awaiting_payment' returning id", [tenantId, appointmentId]);
  return a ? { ok: true, send: await tellBooked(tx, t, appointmentId) } : { ok: false, send: null };
}
/** A time held for an advance that never came is freed after 20 minutes. */
export const dropUnpaid = (tenantId: string, appointmentId: string) => as(bot(tenantId), async (tx) => { await move(tx, await tenantOf(tx, tenantId), appointmentId, "cancelled"); });

const mine = async (tx: Tx, id: string, token: string) => { const [a] = await tx.query<{ id: string }>("select id from appointments where tenant_id = $1 and token = $2", [id, token]); if (!a) throw notFound(); return a.id; };
export const viewBooking = (id: string, token: string): Promise<BookingView> => as(bot(id), async (tx) => {
  const t = await openTenant(tx, id), appointmentId = await mine(tx, id, token);
  const [a] = await tx.query<Appointment & { outlet: string; address: string; bill: string | null; resourceId: string }>(`select ${APPT}, n.name as outlet, n.address as "outletAddress", (select b.token from bills b where b.appointment_id = a.id and b.status = 'sent' limit 1) as bill from appointments a join resources r on r.id = a.resource_id join nodes n on n.id = a.node_id where a.id = $1`, [appointmentId]) as (Appointment & { outlet: string; outletAddress: string; bill: string | null })[];
  const [q] = a!.queueNumber ? await tx.query<{ ahead: number; now: number | null }>("select count(*) filter (where status in ('booked','arrived') and queue_number < $3)::int as ahead, max(queue_number) filter (where status in ('serving','done'))::int as now from appointments where resource_id = $1 and day = $2::date", [a!.resourceId, a!.day, a!.queueNumber]) : [];
  return { what: a!.service || a!.resourceName, withWhom: a!.resourceName, kind: a!.kind, status: a!.status, day: a!.day, startsAt: iso(a!.startsAt), queueNumber: a!.queueNumber, ahead: q?.ahead ?? null, serving: q?.now ?? null, party: a!.party, outlet: a!.outlet, address: a!.outletAddress || t.profile.address, mapsUrl: t.profile.mapsUrl || null, bill: a!.status === "awaiting_payment" ? a!.bill : null, canCancel: nextAppointment(a!.status).includes("cancelled") && a!.status !== "arrived" };
});
export async function cancelBooking(id: string, token: string): Promise<BookingView> {
  const out = await as(bot(id), async (tx) => { const appointmentId = await mine(tx, id, token); return { appointmentId, ...(await move(tx, await openTenant(tx, id), appointmentId, "cancelled")) }; });
  await settleMove(id, out.appointmentId, out.sends);
  return viewBooking(id, token);
}

// ---- Booking inside a chat (BOT-04): the customer asks, three times are offered, and a number chooses one.
const WANTS = /\b(book|booking|appointment|reserve|slot|table)\b|अपॉइंटमेंट|बुक|বুক|অ্যাপয়েন্টমেন্ট|সময় নিতে/iu;
interface Flow { kind: "book"; resourceId: string; name: string; choices: { day: string; time: string }[]; until: string }
/** Returns the words to send back, or null when the message is about something else. */
export async function chatBooking(id: string, channel: "whatsapp" | "web", externalId: string, text: string, who: { phone: string; name: string } | null): Promise<string | null> {
  if (!who) return null; // a web visitor books on the booking page, where the number is asked for
  const found = await as(bot(id), async (tx) => {
    const t = await tenantOf(tx, id), [c] = await tx.query<{ id: string; flow: Flow | null }>("select id, flow from conversations where tenant_id = $1 and channel = $2 and external_id = $3 for update", [id, channel, externalId]);
    const pick = /^\s*([1-3])\s*[.)]?\s*$/.exec(text)?.[1], flow = c?.flow?.kind === "book" && Date.parse(c.flow.until) > Date.now() ? c.flow : null;
    if (c && flow && pick) { await tx.query("update conversations set flow = null where id = $1", [c.id]); return { t, say: t.locale, choice: flow.choices[Number(pick) - 1], flow }; }
    const say = detectLocale(text, t.locale);
    if (!WANTS.test(text) || !t.modules.chatbot || !["bookings", "queue", "tables", "home_visits", "trials"].some((f) => t.features.includes(f as Feature))) return null;
    const [r] = await tx.query<{ id: string; name: string; kind: string; advance: string }>("select id, name, kind, advance_paise as advance from resources where tenant_id = $1 and is_active and kind in ('appointment','table','trial') order by (kind = 'appointment') desc, name limit 1", [id]);
    if (!r) return null;
    if (Number(r.advance) > 0 || !c) return { t, text: `${customerText(say, "bookHere")} ${t.url}/book` };
    const choices: Flow["choices"] = [];
    for (let d = istDay(), n = 0; n < 14 && choices.length < 3; n++, d = addDays(d, 1)) { const free = (await slotsIn(tx, t, r.id, d)).slots; for (const time of [free[0], free[Math.floor(free.length / 2)]]) if (time && choices.length < 3 && !choices.some((x) => x.day === d && x.time === time)) choices.push({ day: d, time }); }
    if (!choices.length) return null;
    await tx.query("update conversations set flow = $2 where id = $1", [c.id, JSON.stringify({ kind: "book", resourceId: r.id, name: r.name, choices, until: new Date(Date.now() + 3_600_000).toISOString() } satisfies Flow)]);
    return { t, text: `${customerText(say, "chooseTime")} (${r.name})\n${choices.map((x, i) => `${i + 1}. ${whenText(t, { startsAt: atIst(x.day, x.time), day: x.day })}`).join("\n")}\n${t.url}/book` };
  });
  if (!found) return null;
  if ("text" in found) return found.text!;
  if (!found.choice) return null;
  try {
    const { token } = await book(id, { resourceId: found.flow.resourceId, ...found.choice, itemId: null, party: 1, waitlist: false, name: who.name || "WhatsApp", phone: who.phone, address: "", note: "", consent: true }, channel);
    const maps = found.t.profile.mapsUrl;
    return `${customerText(found.t.locale, "bookedOk")} ${whenText(found.t, { startsAt: atIst(found.choice.day, found.choice.time), day: found.choice.day })}\n${found.t.url}/book/${token}${maps ? `\n${maps}` : ""}`;
  } catch (e) { if (e instanceof HttpError) return `${customerText(found.t.locale, "timeTaken")} ${found.t.url}/book`; throw e; }
}
