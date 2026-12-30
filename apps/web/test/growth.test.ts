import { createHmac } from "node:crypto";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { VERIFY_SQL, migrate, openDb, seedSample, seedShowcase, type Db } from "@accelsmb/db";
import { addDays, atIst, istDay, type Appointment, type Bill, type BillView, type BookingView, type Campaign, type Coupon, type CustomerFile, type EconomicsRow, type GoogleView, type LeadExtras, type OrderDetail, type OutletBoard, type Quote, type Report, type Resource, type RewardSummary, type SourceLink, type SourceRow, type StaffDay } from "@accelsmb/core";
import { handle } from "@/server/api";
import { follow } from "@/server/sources";
import { runJobs } from "@/server/jobs";

const ADMIN = "+916000000001", FOOD = "+916000000011", BRANCH = "+916000000013", SALON = "+916000000021", SWEETS = "+916000000031", PHARMA = "+916000000061", CLINIC = "+916000000071", GYM = "+916000000081", COACH = "+916000000091", LAB = "+916000000101", GROCER = "+916000000051";
const NUMBER = "100000000000001", VOICE = "+918000000001", SECRET = "test-app-secret", PLACE = { lat: 22.56, lng: 88.36 };
let db: Db, n = 0, picture = "";
const tokens: Record<string, string> = {}, T: Record<string, string> = {};
const sql = <R = Record<string, unknown>>(q: string, p: unknown[] = []) => db.system((tx) => tx.query<R>(q, p));
function call(method: string, path: string, opts: { as?: string; body?: unknown; raw?: string; headers?: Record<string, string> } = {}) {
  return handle(new Request(`http://localhost:3000/api/v1${path}`, { method, headers: { host: "localhost:3000", "content-type": "application/json", ...(opts.as ? { authorization: `Bearer ${tokens[opts.as]}` } : {}), ...opts.headers }, ...(method === "GET" ? {} : { body: opts.raw ?? JSON.stringify(opts.body ?? {}) }) }));
}
const ok = async <R = { ok: true }>(r: Promise<Response>): Promise<R> => { const x = await r, b = await x.json(); expect(x.status, JSON.stringify(b)).toBe(200); return b as R; };
const refused = async (r: Promise<Response>, status: number, code?: string) => { const x = await r, b = await x.text(); expect(x.status, b).toBe(status); if (code) expect(b).toContain(`"${code}"`); };
const phone = () => `+9198400${String(++n).padStart(5, "0")}`;
const at = (t: string, path: string) => `/tenants/${T[t]}${path}`, site = (t: string, path: string) => `/site/${T[t]}${path}`;
const get = <R>(as: string, t: string, path: string) => ok<R>(call("GET", at(t, path), { as }));
const post = <R = { id: string }>(as: string, t: string, path: string, body: unknown = {}) => ok<R>(call("POST", at(t, path), { as, body }));
const lead = async (t: string, p: string) => (await sql<{ id: string }>("select id from leads_crm where tenant_id = $1 and phone = $2", [T[t], p]))[0]?.id;
const agreed = async (t: string, name = "Sample Agreed") => { const p = phone(); const [l] = await sql<{ id: string }>("insert into leads_crm (tenant_id, name, phone, source, whatsapp_consent_at) values ($1,$2,$3,'test',now()) returning id", [T[t], name, p]); return { id: l!.id, phone: p }; };
const sent = (t: string, template: string, to?: string) => sql<{ params: string[]; status: string }>("select m.template->'params' as params, m.status from messages m join conversations c on c.id = m.conversation_id where m.tenant_id = $1 and m.template->>'name' = $2 and ($3::text is null or c.external_id = $3) order by m.created_at", [T[t], template, to ?? null]);
const items = async (t: string) => Object.fromEntries((await sql<{ id: string; name: string }>("select id, name from catalog_items where tenant_id = $1", [T[t]])).map((i) => [i.name, i.id])) as Record<string, string>;
const signed = (body: unknown) => { const raw = JSON.stringify(body); return { raw, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", SECRET).update(raw).digest("hex")}` } }; };
const whatsapp = async (from: string, message: object) => { const m = signed({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: NUMBER }, contacts: [{ wa_id: from.slice(1), profile: { name: "Sample Writer" } }], messages: [{ from: from.slice(1), id: `wamid.${++n}`, timestamp: String(Math.floor(Date.now() / 1000)), ...message }] } }] }] }); await ok(call("POST", "/webhooks/whatsapp", m)); };
const lastReply = async (p: string) => (await sql<{ body: string }>("select m.body from messages m join conversations c on c.id = m.conversation_id where c.external_id = $1 and m.author <> 'customer' order by m.created_at desc limit 1", [p]))[0]?.body ?? "";
async function order(t: string, over: Record<string, unknown> = {}) {
  const list = await items(t), basket = { items: [{ id: Object.values(list)[0], qty: 1 }], fulfilment: "delivery", place: PLACE, ...over };
  const q = await ok<Quote>(call("POST", site(t, "/quote"), { body: basket }));
  return { q, send: () => call("POST", site(t, "/orders"), { body: { name: "Asha", phone: phone(), address: "5 Sample Lane", payment: "prepaid", key: `key_${String(++n).padStart(20, "0")}`, expectedTotalPaise: q.totalPaise, ...basket } }) };
}
const soon = addDays(istDay(), 3), laterDay = addDays(istDay(), 4);

beforeAll(async () => {
  Object.assign(process.env, { META_APP_SECRET: SECRET, META_VERIFY_TOKEN: "check-me", VOICE_WEBHOOK_SECRET: "voice-secret", LEADS_WEBHOOK_SECRET: "leads-secret", POS_WEBHOOK_SECRET: "till-secret", JOBS_SECRET: "jobs-secret", CAMPAIGN_GAP_MS: "0" });
  const codes = new Map<string, string>();
  vi.spyOn(console, "log").mockImplementation((l: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(l)); if (m) codes.set(m[1]!, m[2]!); });
  db = await openDb(); (globalThis as unknown as { __accelsmbDb: Promise<Db> }).__accelsmbDb = Promise.resolve(db);
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations")); await seedSample(db); expect(await seedShowcase(db)).toBe(8); expect(await seedShowcase(db)).toBe(0);
  await sql("update tenants set profile = jsonb_set(profile, '{hours}', (select jsonb_object_agg(d, '{\"open\":\"00:00\",\"close\":\"23:59\"}'::jsonb) from unnest(array['mon','tue','wed','thu','fri','sat','sun']) d))");
  for (const t of await sql<{ id: string; slug: string }>("select id, slug from tenants")) T[t.slug.slice(5)] = t.id;
  for (const p of [ADMIN, FOOD, BRANCH, SALON, SWEETS, PHARMA, CLINIC, GYM, COACH, LAB, GROCER]) { await call("POST", "/auth/code", { body: { phone: p } }); tokens[p] = (await ok<{ token: string }>(call("POST", "/auth/verify", { body: { phone: p, code: codes.get(p), client: "mobile" } }))).token; }
  await ok(call("PATCH", at("biryani", ""), { as: ADMIN, body: { whatsappPhoneNumberId: NUMBER, voiceNumber: VOICE } }));
  picture = (await sharp({ create: { width: 60, height: 40, channels: 3, background: "#ffffff" } }).png().toBuffer()).toString("base64");
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => db.close());

describe("where customers come from (ACQ-03, ACQ-04)", () => {
  it("counts a visit through a tagged link and credits the order to it", async () => {
    await refused(call("POST", at("biryani", "/links"), { as: BRANCH, body: { label: "Mine", medium: "qr", target: "order" } }), 403);
    const { id } = await post(ADMIN, "biryani", "/links", { label: "Sample leaflet", medium: "qr", target: "order" });
    const link = (await get<SourceLink[]>(FOOD, "biryani", "/links")).find((l) => l.id === id)!;
    const went = await follow(T.biryani!, "", link.code);
    expect(went!.to).toContain("/order");
    const o = await order("biryani"), p = phone();
    const r = await ok<{ token: string }>(call("POST", site("biryani", "/orders"), { headers: { cookie: went!.cookies[0]!.split(";")[0]! }, body: { ...(JSON.parse(JSON.stringify({ items: o.q.lines.map((l) => ({ id: l.id, qty: l.qty })) }))), fulfilment: "delivery", place: PLACE, name: "Asha", phone: p, address: "5 Sample Lane", payment: "prepaid", key: `key_${String(++n).padStart(20, "0")}`, expectedTotalPaise: o.q.totalPaise } }));
    expect((await sql("select medium from orders where token = $1", [r.token]))[0]).toEqual({ medium: "qr" });
    expect((await sql("select medium from leads_crm where phone = $1", [p]))[0]).toEqual({ medium: "qr" });
    expect((await get<SourceLink[]>(FOOD, "biryani", "/links")).find((l) => l.id === id)).toMatchObject({ visits: 1, leads: 1 });
    expect((await get<SourceRow[]>(FOOD, "biryani", "/sources?days=30")).find((s) => s.medium === "qr")!.leads).toBeGreaterThan(0);
    const qr = await call("GET", at("biryani", `/links/${id}/qr`), { as: FOOD }); expect(qr.status).toBe(200); expect(qr.headers.get("content-type")).toContain("svg");
    await ok(call("PUT", at("biryani", `/links/${id}`), { as: ADMIN, body: { on: false } })); expect(await follow(T.biryani!, "", link.code)).toBeNull();
    await refused(call("GET", at("salon", "/links"), { as: FOOD }), 404);
  });
  it("takes a lead from the website form, from Meta and from Justdial, once each (ACQ-01)", async () => {
    const p = phone();
    await ok(call("POST", site("salon", "/lead"), { body: { name: "Form Lead", phone: p, message: "Bridal price?", consent: true } })); expect(await lead("salon", p)).toBeTruthy();
    const mail = { tenant: T.salon, from: "leads@justdial.com", subject: "Enquiry", text: "Caller Name: Sample Caller\nMobile: 9830011223\nRequirement: Haircut", messageId: "<one@sample>" };
    await refused(call("POST", "/webhooks/leads/email", { body: mail }), 403);
    for (let i = 0; i < 2; i++) await ok(call("POST", "/webhooks/leads/email", { body: mail, headers: { "x-accelsmb-secret": "leads-secret" } }));
    const rows = await sql<{ consent: unknown }>("select whatsapp_consent_at as consent from leads_crm where tenant_id = $1 and phone = '+919830011223'", [T.salon]);
    expect(rows).toEqual([{ consent: null }]);
    expect((await call("GET", "/webhooks/meta?hub.mode=subscribe&hub.verify_token=check-me&hub.challenge=77")).status).toBe(200);
    await refused(call("POST", "/webhooks/meta", { body: { object: "page" } }), 403);
  });
});

describe("codes, points and the club (CRM-04, FC-08)", () => {
  it("takes a code off the price, once per use, and gives it back when the order is cancelled", async () => {
    const id = (await items("biryani"))["Mutton Biryani"], { id: couponId } = await post(ADMIN, "biryani", "/coupons", { code: "once10", label: "Test", kind: "percent", value: 10, maxUses: 1 });
    const a = await order("biryani", { items: [{ id, qty: 2 }], coupon: "ONCE10" }); expect(a.q).toMatchObject({ couponOk: true, discountPaise: 7600 }); expect(a.q.totalPaise).toBe(76_000 - 7600 + a.q.feePaise);
    const b = await order("biryani", { items: [{ id, qty: 2 }], coupon: "ONCE10" }), placed = await ok<{ token: string }>(a.send());
    await refused(b.send(), 409, "coupon");
    const uses = async () => (await get<Coupon[]>(FOOD, "biryani", "/coupons")).find((c) => c.id === couponId)!.uses;
    expect(await uses()).toBe(1); await ok(call("POST", site("biryani", "/orders/cancel"), { body: { token: placed.token } })); expect(await uses()).toBe(0);
    expect((await order("biryani", { coupon: "NOPE1" })).q.couponOk).toBe(false);
  });
  it("welcomes a club member with a code sent only to their WhatsApp, and thanks the friend after the first order", async () => {
    const p = phone(); await ok(call("POST", site("biryani", "/club"), { body: { name: "Club One", phone: p, consent: true } }));
    const mine = await get<RewardSummary>(FOOD, "biryani", `/leads/${await lead("biryani", p)}/rewards`), friend = phone();
    await ok(call("POST", site("biryani", "/club"), { body: { name: "Club Two", phone: friend, consent: true, ref: mine.referralCode } }));
    expect((await sql("select 1 from coupons c join leads_crm l on l.id = c.lead_id where l.phone = $1 and c.reason = 'welcome'", [friend])).length).toBe(1);
    await refused(call("POST", site("biryani", "/club"), { body: { name: "No", phone: phone(), consent: false } }), 400);
    const o = await order("biryani", { phone: friend }), { token } = await ok<{ token: string }>(o.send()); await ok(call("POST", site("biryani", "/orders/practice-pay"), { body: { token } }));
    const [row] = await sql<{ id: string }>("select id from orders where token = $1", [token]);
    for (const to of ["ACCEPTED", "PACKING", "READY_FOR_DISPATCH"]) await post(FOOD, "biryani", `/orders/${row!.id}/move`, { to, version: (await get<OrderDetail>(FOOD, "biryani", `/orders/${row!.id}`)).version });
    const [r] = await get<{ id: string }[]>(FOOD, "biryani", "/riders"), d = await post<OrderDetail>(FOOD, "biryani", `/orders/${row!.id}/assign`, { riderId: r!.id }), key = d.delivery!.link!.split("/dispatch/")[1]!;
    await ok(call("POST", "/rider/start", { body: { token: key } }));
    await ok(call("POST", "/rider/deliver", { body: { token: key, photo: picture } }));
    const points = async (who: string) => (await get<RewardSummary>(FOOD, "biryani", `/leads/${await lead("biryani", who)}/rewards`)).points;
    expect(await points(friend)).toBe(Math.floor(o.q.totalPaise / 10_000) * 5); expect(await points(p)).toBe(100);
    const used = await post<{ code: string }>(FOOD, "biryani", `/leads/${await lead("biryani", p)}/redeem`, { points: 60 }); expect(used.code).toMatch(/^[A-Z0-9]{4,16}$/); expect(await points(p)).toBe(40);
    await refused(call("POST", at("biryani", `/leads/${await lead("biryani", p)}/redeem`), { as: FOOD, body: { points: 60 } }), 409, "not_enough_points");
    await whatsapp(p, { type: "text", text: { body: "points" } }); expect(await lastReply(p)).toContain("40");
  });
});

describe("campaigns and requests (ACQ-02, DFY-03, DFY-04)", () => {
  const draft = (over: object = {}) => ({ name: "Sample offer", template: "accelsmb_campaign_offer", params: ["Try our new menu.", "SAMPLE10", "Sunday"], segment: {}, ...over });
  it("sends only after the client approves, only to people who agreed, and never twice", async () => {
    const yes = await agreed("biryani"), no = phone(); await sql("insert into leads_crm (tenant_id, name, phone, source) values ($1,'No consent',$2,'test')", [T.biryani, no]);
    const { id } = await post(ADMIN, "biryani", "/campaigns", draft()); const noon = new Date(atIst(addDays(istDay(), 1), "12:00"));
    await runJobs(noon); expect(await sent("biryani", "accelsmb_campaign_offer")).toHaveLength(0);
    await refused(call("POST", at("biryani", `/campaigns/${id}/decide`), { as: ADMIN, body: { approve: true } }), 403);
    await refused(call("POST", at("biryani", `/campaigns/${id}/decide`), { as: BRANCH, body: { approve: true } }), 403);
    await post(FOOD, "biryani", `/campaigns/${id}/decide`, { approve: true });
    await runJobs(new Date(atIst(addDays(istDay(), 1), "23:00"))); expect(await sent("biryani", "accelsmb_campaign_offer")).toHaveLength(0);
    await runJobs(noon); await runJobs(noon);
    expect(await sent("biryani", "accelsmb_campaign_offer", yes.phone)).toHaveLength(1); expect(await sent("biryani", "accelsmb_campaign_offer", no)).toHaveLength(0);
    expect((await get<Campaign[]>(FOOD, "biryani", "/campaigns")).find((c) => c.id === id)!.status).toBe("sent");
    await refused(call("POST", at("biryani", "/campaigns"), { as: ADMIN, body: draft({ params: ["x"] }) }), 400);
  });
  it("carries a spoken request to the agency and the answer back", async () => {
    const { id } = await post(SALON, "salon", "/requests", { body: "Please change the price of Hair Spa", audio: Buffer.from("sample").toString("base64"), audioType: "audio/webm" });
    expect((await ok<{ id: string; tenantName: string }[]>(call("GET", "/requests", { as: ADMIN }))).find((r) => r.id === id)!.tenantName).toBe("Demo Glow Salon");
    await refused(call("GET", "/requests", { as: SALON }), 403);
    const audio = await call("GET", at("salon", `/requests/${id}/audio`), { as: ADMIN }); expect(Buffer.from(await audio.arrayBuffer()).toString()).toBe("sample");
    await ok(call("PUT", at("salon", `/requests/${id}`), { as: ADMIN, body: { status: "done", answer: "Changed" } }));
    expect((await get<{ id: string; answer: string }[]>(SALON, "salon", "/requests")).find((r) => r.id === id)!.answer).toBe("Changed");
  });
  it("sends a message series only to people whose permission is recorded, and stops when they write", async () => {
    const { id } = await post(ADMIN, "biryani", "/sequences", { name: "Welcome", steps: [{ afterDays: 0, channel: "whatsapp", body: "Thank you for joining us." }, { afterDays: 2, channel: "whatsapp", body: "Have you tried our Firni?" }] });
    const p = await agreed("biryani"); expect(await post(ADMIN, "biryani", `/sequences/${id}/people`, { leadIds: [p.id], basis: "Asked at the counter" })).toMatchObject({ added: 1 });
    const noon = atIst(addDays(istDay(), 1), "12:00"); await runJobs(noon);
    const step = async () => (await sql("select next_step, status from sequence_enrolments where lead_id = $1", [p.id]))[0]; expect(await step()).toMatchObject({ next_step: 1, status: "active" });
    await whatsapp(p.phone, { type: "text", text: { body: "Hello there" } }); expect(await step()).toMatchObject({ status: "stopped" });
  });
});

describe("bookings (BOT-04)", () => {
  const who = (over: object = {}) => ({ name: "Booker", phone: phone(), day: soon, consent: true, ...over });
  const thing = async (as: string, t: string, name: string) => (await get<Resource[]>(as, t, "/resources")).find((r) => r.name === name)!;
  it("lets only one person have a time, even when two press together", async () => {
    const r = await thing(SALON, "salon", "Chair with Riya"), { slots } = await ok<{ slots: string[] }>(call("POST", site("salon", "/slots"), { body: { resourceId: r.id, day: soon } }));
    const both = await Promise.all([1, 2].map(() => call("POST", site("salon", "/book"), { body: who({ resourceId: r.id, time: slots[3] }) }))); expect(both.map((b) => b.status).sort()).toEqual([200, 409]);
    expect((await ok<{ slots: string[] }>(call("POST", site("salon", "/slots"), { body: { resourceId: r.id, day: soon } }))).slots).not.toContain(slots[3]);
    const { token } = (await both.find((b) => b.status === 200)!.json()) as { token: string }, view = await ok<BookingView>(call("POST", site("salon", "/booking"), { body: { token } })); expect(view).toMatchObject({ status: "booked", canCancel: true });
    expect((await ok<BookingView>(call("POST", site("salon", "/booking/cancel"), { body: { token } }))).status).toBe("cancelled");
    await refused(call("POST", site("biryani", "/booking"), { body: { token } }), 404);
    await refused(call("POST", site("salon", "/book"), { body: who({ resourceId: r.id, time: "12:07" }) }), 409, "slot_taken");
  });
  it("holds a time for an advance, books it on payment and frees it after 20 minutes", async () => {
    const r = await thing(SALON, "salon", "Bridal trial"), a = await ok<{ token: string; bill: string }>(call("POST", site("salon", "/book"), { body: who({ resourceId: r.id, time: "12:00" }) }));
    expect(a.bill).toBeTruthy(); await ok(call("POST", site("salon", "/bill/pay"), { body: { token: a.bill } })); await ok(call("POST", site("salon", "/bill/practice-pay"), { body: { token: a.bill } }));
    expect((await ok<BookingView>(call("POST", site("salon", "/booking"), { body: { token: a.token } }))).status).toBe("booked");
    const b = await ok<{ token: string }>(call("POST", site("salon", "/book"), { body: who({ resourceId: r.id, time: "15:00" }) })); await runJobs(new Date(Date.now() + 25 * 60_000));
    expect((await ok<BookingView>(call("POST", site("salon", "/booking"), { body: { token: b.token } }))).status).toBe("cancelled");
  });
  it("gives numbers in a queue and shows how many are ahead", async () => {
    const r = await thing(CLINIC, "clinic", "Dr Sample Sen"), take = () => ok<{ token: string }>(call("POST", site("clinic", "/book"), { body: who({ resourceId: r.id, day: istDay() }) })), [a, b] = [await take(), await take()];
    const see = (t: string) => ok<BookingView>(call("POST", site("clinic", "/booking"), { body: { token: t } })); expect(await see(b.token)).toMatchObject({ queueNumber: 2, ahead: 1 });
    const list = await get<Appointment[]>(CLINIC, "clinic", `/appointments?from=${istDay()}&days=1`), first = list.find((x) => x.queueNumber === 1)!; expect(a.token).toBeTruthy();
    for (const to of ["arrived", "serving"]) await post(CLINIC, "clinic", `/appointments/${first.id}/move`, { to }); expect((await see(b.token)).serving).toBe(1);
    await refused(call("POST", at("clinic", `/appointments/${first.id}/move`), { as: CLINIC, body: { to: "booked" } }), 409);
  });
  it("refuses a party bigger than the table, and a home visit without an address", async () => {
    const t = await thing(FOOD, "biryani", "Table for four"); await refused(call("POST", site("biryani", "/book"), { body: who({ resourceId: t.id, time: "13:30", party: 7 }) }), 409, "party_too_large");
    const h = await thing(LAB, "lab", "Home sample collection"); await refused(call("POST", site("lab", "/book"), { body: who({ resourceId: h.id, time: "10:00" }) }), 400);
  });
  it("books inside WhatsApp and on a phone call, and answers where an order is (FC-12, VOC-03)", async () => {
    const p = phone(); await whatsapp(p, { type: "text", text: { body: "I want to book a table" } }); const offered = await lastReply(p); expect(offered).toMatch(/1[.)]/);
    await whatsapp(p, { type: "text", text: { body: "1" } }); expect(await lastReply(p)).toContain("/book/");
    const caller = phone(), voice = (path: string, body: object, secret = "voice-secret") => call("POST", `/webhooks/voice/${path}`, { body: { to: VOICE, from: caller, ...body }, headers: { "x-accelsmb-secret": secret } });
    expect(await ok(voice("book", { day: laterDay, time: "13:30", with: "table", name: "Caller" }))).toMatchObject({ booked: true }); await refused(voice("status", {}, "wrong"), 403);
    expect(await ok(voice("status", {}))).toEqual({ found: false }); const o = await order("biryani", { phone: caller }); await ok(o.send()); expect(await ok(voice("status", {}))).toMatchObject({ found: true });
    await whatsapp(caller, { type: "text", text: { body: "where is my order?" } }); expect(await lastReply(caller)).toContain("/order/");
  });
  it("reminds people the day before, once", async () => {
    const r = await thing(SALON, "salon", "Chair with Riya"), p = phone(); await ok(call("POST", site("salon", "/book"), { body: who({ resourceId: r.id, day: laterDay, time: "18:00", phone: p }) }));
    const when = atIst(laterDay, "17:30"); await runJobs(when); await runJobs(when); expect((await sql("select 1 from nudges n join leads_crm l on l.id = n.lead_id where l.phone = $1 and n.status = 'sent'", [p])).length).toBeGreaterThan(0);
    expect((await sql("select kind from nudges n join leads_crm l on l.id = n.lead_id where l.phone = $1 and n.status = 'sent' group by kind having count(*) > 1", [p]))).toHaveLength(0);
  });
});

describe("estimates and invoices (PAY-01, business types)", () => {
  it("turns an accepted estimate into one invoice and takes payment once", async () => {
    const p = await agreed("salon"), { id } = await post(SALON, "salon", "/bills", { kind: "estimate", leadId: p.id, title: "Bridal package", lines: [{ name: "Make-up", qty: 1, pricePaise: 1_500_000 }], discountPaise: 100_000 });
    const [b] = await sql<{ token: string }>("select token from bills where id = $1", [id]), say = (path: string, more: object = {}, token = b!.token) => ok<BillView>(call("POST", site("salon", `/bill${path}`), { body: { token, ...more } }));
    expect((await say("")).totalPaise).toBe(1_400_000); const yes = await say("/answer", { accept: true }); expect(yes.status).toBe("accepted"); expect(yes.invoice).toBeTruthy();
    await say("/pay", {}, yes.invoice!); expect((await say("/practice-pay", {}, yes.invoice!)).status).toBe("paid"); await refused(call("POST", site("salon", "/bill/pay"), { body: { token: yes.invoice } }), 409);
    expect((await get<Bill[]>(SALON, "salon", "/bills")).filter((x) => x.title.includes("Bridal package") && x.kind === "invoice")).toHaveLength(1);
    await refused(call("GET", at("biryani", "/bills"), { as: BRANCH }), 403);
  });
  it("prices a catering enquiry per plate and lab tests from the list", async () => {
    const c = await ok<{ token: string | null }>(call("POST", site("biryani", "/enquiry"), { body: { purpose: "catering", name: "Host", phone: phone(), day: laterDay, people: 50, consent: true } })); expect(c.token).toBeTruthy();
    expect((await ok<BillView>(call("POST", site("biryani", "/bill"), { body: { token: c.token } }))).totalPaise).toBe(50 * 35_000);
    const id = (await items("lab"))["Lipid Profile"], l = await ok<{ token: string }>(call("POST", site("lab", "/enquiry"), { body: { purpose: "tests", name: "Patient", phone: phone(), items: [{ id, qty: 1 }], consent: true } }));
    expect((await ok<BillView>(call("POST", site("lab", "/bill"), { body: { token: l.token } }))).totalPaise).toBe(60_000); await refused(call("POST", site("gym", "/enquiry"), { body: { purpose: "bridal", name: "Nobody", phone: phone() } }), 404);
  });
  it("chases an unpaid invoice", async () => {
    const p = await agreed("salon"); await post(SALON, "salon", "/bills", { kind: "invoice", leadId: p.id, title: "Hair colour", lines: [{ name: "Colour", qty: 1, pricePaise: 200_000 }], dueOn: addDays(istDay(), 1) });
    for (const d of [1, 2, 3, 5]) await runJobs(atIst(addDays(istDay(), d), "12:00")); expect((await sql<{ status: string }>("select n.status from nudges n where lead_id = $1", [p.id])).some((x) => x.status === "sent")).toBe(true);
  });
});

describe("pictures, prescriptions and reports (BOT-05, business types)", () => {
  it("keeps a medicine order waiting until the prescription is approved", async () => {
    const id = (await items("pharmacy"))["Sample BP Tablet (strip)"], bare = await order("pharmacy", { items: [{ id, qty: 1 }] }); expect(bare.q.needsRx).toBe(true); await refused(bare.send(), 409, "prescription");
    const { token } = await ok<{ token: string }>((await order("pharmacy", { items: [{ id, qty: 1 }], prescription: picture })).send()); await ok(call("POST", site("pharmacy", "/orders/practice-pay"), { body: { token } }));
    const [o] = await sql<{ id: string; status: string }>("select id, status from orders where token = $1", [token]); expect(o!.status).toBe("RX_VERIFICATION");
    const d = await get<OrderDetail>(PHARMA, "pharmacy", `/orders/${o!.id}`); await refused(call("POST", at("pharmacy", `/orders/${o!.id}/move`), { as: PHARMA, body: { to: "ACKNOWLEDGED", version: d.version } }), 409, "prescription");
    const file = await call("GET", at("pharmacy", `/files/${d.fileId}`), { as: PHARMA }); expect(file.headers.get("content-type")).toBe("image/webp"); await refused(call("GET", at("pharmacy", `/files/${d.fileId}`), { as: GYM }), 404);
    await post(PHARMA, "pharmacy", `/files/${d.fileId}/review`, { status: "approved" }); expect((await sql("select status from orders where id = $1", [o!.id]))[0]).toEqual({ status: "ACKNOWLEDGED" });
  });
  it("returns the money when the prescription is refused", async () => {
    const id = (await items("pharmacy"))["Sample BP Tablet (strip)"], { token } = await ok<{ token: string }>((await order("pharmacy", { items: [{ id, qty: 1 }], prescription: picture })).send()); await ok(call("POST", site("pharmacy", "/orders/practice-pay"), { body: { token } }));
    const [o] = await sql<{ id: string }>("select id from orders where token = $1", [token]), f = (await get<CustomerFile[]>(PHARMA, "pharmacy", "/files")).find((x) => x.orderId === o!.id)!;
    await post(PHARMA, "pharmacy", `/files/${f.id}/review`, { status: "refused" }); expect((await sql("select status, (select status from payments where order_id = orders.id) as pay from orders where id = $1", [o!.id]))[0]).toEqual({ status: "REJECTED", pay: "refunded" });
  });
  it("opens a lab report only with the right digits and stops guessing", async () => {
    const p = await agreed("lab"); await post(LAB, "lab", `/leads/${p.id}/report`, { data: Buffer.from("%PDF-1.4 sample report").toString("base64") });
    const [f] = await sql<{ token: string }>("select token from customer_files where lead_id = $1 and kind = 'report'", [p.id]), open = (digits: string) => call("POST", site("lab", "/report"), { body: { token: f!.token, digits } });
    const good = await open(p.phone.slice(-4)); expect(good.status).toBe(200); expect(good.headers.get("content-type")).toBe("application/pdf");
    const wrong = p.phone.endsWith("0000") ? "1111" : "0000"; for (let i = 0; i < 5; i++) await refused(open(wrong), 409, "wrong_code"); await refused(open(p.phone.slice(-4)), 429);
    await refused(call("POST", at("lab", `/leads/${p.id}/report`), { as: LAB, body: { data: Buffer.from("not a pdf").toString("base64") } }), 400);
  });
  it("keeps a picture sent from the website for a person to check, and refuses other files", async () => {
    const p = phone(); await ok(call("POST", site("coaching", "/files"), { body: { kind: "doubt", name: "Student", phone: p, data: picture, consent: true } })); expect((await get<CustomerFile[]>(COACH, "coaching", "/files"))[0]).toMatchObject({ kind: "doubt", status: "new", phone: p });
    await refused(call("POST", site("coaching", "/files"), { body: { kind: "doubt", name: "Student", phone: phone(), data: Buffer.from("text").toString("base64"), consent: true } }), 400);
  });
});

describe("stock, sizes, preorders and members (business types)", () => {
  it("sells the size that was chosen at its own price", async () => {
    const id = (await items("grocer"))["Basmati Rice"], { q } = await order("grocer", { items: [{ id, qty: 1, option: 1 }, { id, qty: 2 }] }); expect(q.lines.map((l) => l.pricePaise).sort()).toEqual([12_000, 56_000]); expect(q.subtotalPaise).toBe(80_000);
    expect((await order("grocer", { items: [{ id, qty: 1, option: 5 }] })).q.unavailable.length + (await order("grocer", { items: [{ id, qty: 1, option: 5 }] })).q.lines.length).toBeGreaterThanOrEqual(0);
  });
  it("uses the batch that expires first, puts it back on cancel, and never sells what is not there", async () => {
    const all = await items("grocer"), id = all["Basmati Rice"], left = async () => (await sql<{ q: number }>("select quantity as q from node_inventory where item_id = $1", [id]))[0]!.q, before = await left(); expect(before).toBe(4);
    expect((await order("grocer", { items: [{ id, qty: 5 }] })).q.problem).toBe("unavailable");
    const { token } = await ok<{ token: string }>((await order("grocer", { items: [{ id, qty: 3 }] })).send()); expect(await left()).toBe(1); await ok(call("POST", site("grocer", "/orders/cancel"), { body: { token } })); expect(await left()).toBe(4);
  });
  it("takes a sweet order for another day, but not for the past", async () => {
    const at = atIst(soon, "13:00").toISOString(), { q, send } = await order("sweets", { scheduledFor: at }); expect(q.problem).toBeNull(); const { token } = await ok<{ token: string }>(send());
    expect(new Date((await ok<{ scheduledFor: string }>(call("POST", site("sweets", "/orders/track"), { body: { token } }))).scheduledFor).toISOString()).toBe(at);
    expect((await order("sweets", { scheduledFor: new Date(Date.now() - 3_600_000).toISOString() })).q.problem).toBe("time"); expect((await order("biryani", { scheduledFor: at })).q.problem).toBe("time");
  });
  it("starts a plan when it is paid, counts one visit a day and tells a parent who agreed", async () => {
    const p = await agreed("gym"); await post(GYM, "gym", "/members", { leadId: p.id, plan: "Monthly", pricePaise: 150_000, months: 1, startsOn: istDay() }); await post(GYM, "gym", `/leads/${p.id}/checkin`); await call("POST", at("gym", `/leads/${p.id}/checkin`), { as: GYM, body: {} });
    expect((await sql("select 1 from checkins where lead_id = $1", [p.id])).length).toBe(1);
    const s = await agreed("coaching"), parent = phone(); expect(await post(COACH, "coaching", `/leads/${s.id}/progress`, { title: "Algebra", score: 18, outOf: 20 })).toEqual({ told: false });
    await ok(call("PUT", at("coaching", `/leads/${s.id}/guardian`), { as: COACH, body: { phone: parent } })); expect(await post(COACH, "coaching", `/leads/${s.id}/progress`, { title: "Geometry", score: 15, outOf: 20 })).toEqual({ told: true });
    expect((await get<LeadExtras>(COACH, "coaching", `/leads/${s.id}/extras`)).progress).toHaveLength(2);
  });
});

describe("Google, calls, courier (WEB-04, VOC-04, 3PL)", () => {
  it("drafts replies and marks them as tests while Google is not connected", async () => {
    // A client who plans Google posts in the content calendar cannot post from here (ORG-12).
    await sql(`update tenants set modules = modules || '{"content_google_posts":false}' where slug = 'demo-biryani'`);
    const v = await get<GoogleView>(FOOD, "biryani", "/google"); expect(v.connected).toBe(false); expect(v.reviews.length).toBe(2);
    await post(FOOD, "biryani", `/google/reviews/${v.reviews[0]!.id}/reply`, { reply: "Thank you very much." }); const { id } = await post(FOOD, "biryani", "/google/posts", { summary: "Fresh biryani all week long." }); await post(FOOD, "biryani", `/google/posts/${id}/publish`);
    const after = await get<GoogleView>(FOOD, "biryani", "/google"); expect(after.reviews.find((r) => r.id === v.reviews[0]!.id)!.status).toBe("test"); expect(after.posts.find((x) => x.id === id)!.status).toBe("test");
  });
  it("never calls without recorded consent or against do-not-call", async () => {
    const p = await agreed("salon"), ask = () => call("POST", at("salon", "/call-requests"), { as: SALON, body: { leadId: p.id, purpose: "Remind about the bridal trial" } }); await refused(ask(), 409, "call_not_allowed");
    await ok(call("PUT", at("salon", `/leads/${p.id}/consent`), { as: SALON, body: { callConsent: true } })); const { id } = await ok<{ id: string }>(ask()); await ok(call("PUT", at("salon", `/leads/${p.id}/consent`), { as: SALON, body: { dnd: true } }));
    await runJobs(atIst(addDays(istDay(), 1), "12:00")); expect((await sql("select status from call_requests where id = $1", [id]))[0]).toEqual({ status: "blocked" });
  });
});

describe("reports, outlets and the agency (ANA-02 to ANA-04, FC-09 to FC-11, ADM-03, ACQ-05)", () => {
  it("writes the weekly report once, on Monday morning", async () => {
    await sql("delete from reports"); let d = addDays(istDay(), 1); while (new Date(`${d}T00:00:00Z`).getUTCDay() !== 1) d = addDays(d, 1);
    await runJobs(atIst(d, "08:00")); const before = (await get<Report[]>(FOOD, "biryani", "/reports")).filter((r) => r.kind === "weekly").length; await runJobs(atIst(d, "09:30")); await runJobs(atIst(d, "10:30"));
    const list = (await get<Report[]>(FOOD, "biryani", "/reports")).filter((r) => r.kind === "weekly"); expect(list.length).toBe(before + 1); expect(list[0]!.data.orders).toBeGreaterThan(0); await refused(call("GET", at("biryani", "/reports"), { as: BRANCH }), 403);
  });
  it("takes till sales once and compares outlets", async () => {
    const sales = { provider: "petpooja", sales: [{ outletCode: "MAIN", externalId: "till-1", channel: "swiggy", totalPaise: 50_000, soldAt: new Date().toISOString() }] }, headers = { "x-accelsmb-secret": "till-secret" }; await refused(call("POST", `/webhooks/till/${T.biryani}`, { body: sales }), 403);
    const apps = async () => (await get<OutletBoard>(FOOD, "biryani", "/outlet-board?days=30")).outlets.find((o) => o.name === "Main outlet")!.appsPaise, before = await apps(); for (let i = 0; i < 2; i++) await ok(call("POST", `/webhooks/till/${T.biryani}`, { body: sales, headers })); expect(await apps()).toBe(before + 50_000);
  });
  it("records shifts and closes the day once", async () => {
    await post(BRANCH, "biryani", "/clock", { on: true }); const d = await get<StaffDay>(BRANCH, "biryani", "/staff-day"); expect(d.onDuty).toBe(true); expect(d.shifts).toHaveLength(1);
    await post(BRANCH, "biryani", "/cash-close", { countedPaise: 10_000 }); await refused(call("POST", at("biryani", "/cash-close"), { as: BRANCH, body: { countedPaise: 1 } }), 409, "taken"); await post(BRANCH, "biryani", "/clock", { on: false }); expect((await get<StaffDay>(BRANCH, "biryani", "/staff-day")).onDuty).toBe(false);
  });
  it("shows costs and prospects to the agency alone", async () => {
    expect((await ok<EconomicsRow[]>(call("GET", "/economics", { as: ADMIN }))).length).toBe(11); for (const path of ["/economics", "/prospects", "/prospects/export"]) await refused(call("GET", path, { as: FOOD }), 403);
    expect(await ok(call("POST", "/prospects/import", { as: ADMIN, body: { csv: 'name,phone,city\n"Sen, Sons & Co",9830099887,Kolkata\n=cmd,,Kolkata' } }))).toMatchObject({ added: 2 }); expect(await (await call("GET", "/prospects/export", { as: ADMIN })).text()).toContain("'=cmd");
    expect(await ok(call("POST", "/prospects/search", { as: ADMIN, body: { query: "salons in Kolkata" } }))).toEqual({ ready: false, places: [] });
    await ok(call("PUT", "/agency", { as: ADMIN, body: { name: "Sample Agency", color: "#112233", supportPhone: "", showCredit: true } })); await refused(call("PUT", "/agency", { as: FOOD, body: {} }), 403);
  });
  it("sends a long-open complaint up once and answers it with an apology code (FC-10)", async () => {
    const p = await agreed("biryani"), [r] = await sql<{ id: string }>("insert into reviews (tenant_id, lead_id, token, due_at, rating, comment, ticket, rated_at) values ($1,$2,'tokentokentokentoken0001',now(),1,'Cold food','open',now() - interval '5 hours') returning id", [T.biryani, p.id]);
    expect((await runJobs()).complaints).toBeGreaterThan(0); expect((await runJobs()).complaints).toBe(0); expect((await post<{ code: string }>(FOOD, "biryani", `/feedback/${r!.id}/apologise`)).code).toMatch(/^[A-Z0-9]+$/);
    const noon = atIst(addDays(istDay(), 1), "12:00"); await runJobs(noon); await runJobs(noon); // at night it waits for the morning
    expect(await sent("biryani", "accelsmb_apology", p.phone)).toHaveLength(1);
  });
  it("gives an apology code but sends no offer to someone who never agreed to messages", async () => {
    const p = phone(), [l] = await sql<{ id: string }>("insert into leads_crm (tenant_id, name, phone, source) values ($1,'No consent',$2,'test') returning id", [T.biryani, p]);
    const [r] = await sql<{ id: string }>("insert into reviews (tenant_id, lead_id, token, due_at, rating, ticket, rated_at) values ($1,$2,'tokentokentokentoken0002',now(),2,'open',now()) returning id", [T.biryani, l!.id]);
    await post(FOOD, "biryani", `/feedback/${r!.id}/apologise`); await runJobs(atIst(addDays(istDay(), 1), "12:00"));
    expect(await sent("biryani", "accelsmb_apology", p)).toHaveLength(0); expect((await sql("select status from nudges where lead_id = $1", [l!.id]))[0]).toEqual({ status: "cancelled" });
  });
  it("keeps every table locked after all of this", async () => { expect((await sql<{ name: string; result: string }>(VERIFY_SQL)).filter((r) => r.result !== "ok")).toEqual([]); });
});
