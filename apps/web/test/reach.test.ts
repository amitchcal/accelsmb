import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { migrate, openDb, seedSample, seedShowcase, type Db } from "@accelsmb/db";
import { SWITCH_KEYS, addDays, auditPoints, auditScore, classifyVisit, dailyLimit, istDay, missedValue, prospectAuditSchema, sendingTime, type AppHome, type DiscoveryView, type FoundOrganisation, type GrowthView, type Me, type Organisation, type OrganisationDetail, type OutreachView, type Prospect, type ProspectAudit, type StaffMember, type SwitchesView } from "@accelsmb/core";
import { handle } from "@/server/api";
import { runJobs } from "@/server/jobs";
import { addressOnSite, mayRead, readPlaces, roleAddress } from "@/server/organisations";
import { hear, post, type Letter } from "@/server/outreach";
import { auditReport, lookAtSite } from "@/server/prospect-audit";
import { isPublicAddress, openPage } from "@/server/safe-fetch";

const ADMIN = "+916000000001", OWNER = "+916000000011", MANAGER = "+916000000012", BRANCH = "+916000000013", SHOP = "+916000000015", SALON = "+916000000021", SWEETS = "+916000000031";
let db: Db, t = "", salon = "", sweets = "";
const tokens: Record<string, string> = {};
const sql = <R = Record<string, unknown>>(q: string, p: unknown[] = []) => db.system((tx) => tx.query<R>(q, p));
const call = (method: string, path: string, as?: string, body?: unknown) => handle(new Request(`http://localhost:3000/api/v1${path}`, { method, headers: { host: "localhost:3000", "content-type": "application/json", ...(as ? { authorization: `Bearer ${tokens[as]}` } : {}) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) }));
const ok = async <R = { ok: true }>(r: Promise<Response>): Promise<R> => { const x = await r, b = await x.json(); expect(x.status, JSON.stringify(b)).toBe(200); return b as R; };
const refused = async (r: Promise<Response>, status: number, code?: string) => { const x = await r, b = await x.text(); expect(x.status, b).toBe(status); if (code) expect(b).toContain(`"${code}"`); };
const on = (id: string, v: unknown) => ok(call("PATCH", `/tenants/${id}`, ADMIN, v));
/** The next weekday at this Indian time, so that sending hours can be tested on any day. */
const work = (time: string, after = 1) => { let d = addDays(istDay(), after); while (new Date(`${d}T12:00:00+05:30`).getUTCDay() === 0) d = addDays(d, 1); return new Date(`${d}T${time}:00+05:30`); };

beforeAll(async () => {
  Object.assign(process.env, { JOBS_SECRET: "jobs-secret", SECRETS_KEY: Buffer.alloc(32, 7).toString("base64") });
  const codes = new Map<string, string>();
  vi.spyOn(console, "log").mockImplementation((l: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(l)); if (m) codes.set(m[1]!, m[2]!); });
  db = await openDb(); (globalThis as unknown as { __accelsmbDb: Promise<Db> }).__accelsmbDb = Promise.resolve(db);
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations")); await seedSample(db); await seedShowcase(db);
  const ids = Object.fromEntries((await sql<{ id: string; slug: string }>("select id, slug from tenants")).map((x) => [x.slug, x.id]));
  t = ids["demo-biryani"]!; salon = ids["demo-salon"]!; sweets = ids["demo-sweets"]!;
  for (const p of [ADMIN, OWNER, MANAGER, BRANCH, SHOP, SALON, SWEETS]) { await call("POST", "/auth/code", undefined, { phone: p }); tokens[p] = (await ok<{ token: string }>(call("POST", "/auth/verify", undefined, { phone: p, code: codes.get(p), client: "mobile" }))).token; }
});
afterAll(() => db.close());

describe("the owner's view and the shop's view (OWN-01, OWN-02)", () => {
  it("gives the owner the whole business and shop staff the work only", async () => {
    const boss = await ok<AppHome>(call("GET", "/home", OWNER)), shop = await ok<AppHome>(call("GET", "/home", SHOP));
    expect(boss.business!.before.orders).toBe(60); expect(shop.business).toBeNull(); expect(JSON.stringify(shop)).not.toMatch(/paise/i);
    for (const path of ["/before-after", "/organisations", "/outreach", "/reports", "/switches", "/discovery", "/staff"]) { await refused(call("GET", `/tenants/${t}${path}`, SHOP), 403); await ok(call("GET", `/tenants/${t}${path}`, OWNER)); }
    await ok(call("GET", `/tenants/${t}/orders`, SHOP)); await ok(call("GET", `/tenants/${t}/catalog`, SHOP));
  });
  it("lets an owner add a manager and decide what they may see, but never make another owner or an agency person", async () => {
    const add = (as: string, role: string, phone: string) => call("POST", `/tenants/${t}/staff`, as, { name: "New Person", phone, role });
    await refused(add(OWNER, "owner", "+916000000901"), 403); await refused(add(OWNER, "agency_admin", "+916000000901"), 400);
    await ok(add(OWNER, "delegated_manager", "+916000000902")); await ok(add(ADMIN, "owner", "+916000000903"));
    const staff = await ok<StaffMember[]>(call("GET", `/tenants/${t}/staff`, OWNER)), mgr = staff.find((s) => s.phone === "+916000000902")!;
    await ok(call("PATCH", `/tenants/${t}/staff/${mgr.id}`, OWNER, { toggles: { can_view_analytics: true } }));
    await refused(call("PATCH", `/tenants/${t}/staff/${mgr.id}`, OWNER, { role: "owner" }), 403);
  });
  it("counts today's sales by the same rule as the month: delivered orders and paid invoices", async () => {
    const b = async () => (await ok<AppHome>(call("GET", "/home", OWNER))).business!, was = await b();
    expect(was.month.salesPaise).toBeGreaterThanOrEqual(was.today.salesPaise);
    const [lead] = await sql<{ id: string }>("select id from leads_crm where tenant_id = $1 and phone is null limit 1", [t]);
    const { id } = await ok<{ id: string }>(call("POST", `/tenants/${t}/bills`, OWNER, { kind: "invoice", leadId: lead!.id, title: "Office party", lines: [{ name: "Party menu", qty: 1, pricePaise: 1_600_000 }] }));
    expect((await b()).today.salesPaise).toBe(was.today.salesPaise);
    await ok(call("POST", `/tenants/${t}/bills/${id}/paid`, OWNER, { how: "upi" }));
    const now = await b(); expect(now.today.salesPaise - was.today.salesPaise).toBe(1_600_000); expect(now.month.salesPaise - was.month.salesPaise).toBe(1_600_000);
    const [o] = await sql<{ id: string; status: string; total: string }>("select id, status, total_paise as total from orders where tenant_id = $1 and status not in ('DELIVERED','REJECTED','CANCELLED') limit 1", [t]);
    if (o) { await sql("update orders set created_at = now() where id = $1", [o.id]); const x = await b(); expect(x.today.salesPaise).toBe(now.today.salesPaise); expect(x.month.salesPaise).toBe(now.month.salesPaise); }
  });
  it("refuses an owner's change to an owner, their own row included", async () => {
    const me = (await ok<StaffMember[]>(call("GET", `/tenants/${t}/staff`, OWNER))).find((s) => s.phone === OWNER)!;
    for (const v of [{ role: "operator" }, { role: "delegated_manager" }, { isActive: false }]) await refused(call("PATCH", `/tenants/${t}/staff/${me.id}`, OWNER, v), 404);
    expect((await sql("select role, is_active from tenant_users where id = $1", [me.id]))[0]).toEqual({ role: "owner", is_active: true });
  });
  it("never leaves a business without an owner", async () => {
    const [u] = (await ok<StaffMember[]>(call("GET", `/tenants/${salon}/staff`, ADMIN))).filter((s) => s.role === "owner");
    await refused(call("PATCH", `/tenants/${salon}/staff/${u!.id}`, ADMIN, { isActive: false }), 409, "last_owner");
    await refused(call("PATCH", `/tenants/${salon}/staff/${u!.id}`, ADMIN, { role: "operator" }), 409, "last_owner");
  });
});

describe("features are switched on for each business (OWN-03)", () => {
  it("removes a feature from screens and server at once, and brings it back with its data", async () => {
    const links = () => ok<unknown[]>(call("GET", `/tenants/${t}/links`, OWNER)), before = (await links()).length;
    await on(t, { modules: { links: false } });
    await refused(call("GET", `/tenants/${t}/links`, OWNER), 409, "switched_off"); await refused(call("GET", `/tenants/${t}/links`, ADMIN), 409, "switched_off");
    expect((await ok<Me>(call("GET", "/me", OWNER))).modules!.links).toBe(false);
    await on(t, { modules: { links: true } }); expect(await links()).toHaveLength(before);
  });
  it("records each change with who made it, and only the agency may change or read that", async () => {
    await refused(call("PATCH", `/tenants/${t}`, OWNER, { modules: { voice: false } }), 403);
    const v = await ok<SwitchesView>(call("GET", `/tenants/${t}/switches`, ADMIN)), mine = await ok<SwitchesView>(call("GET", `/tenants/${t}/switches`, OWNER));
    expect(v.changes.slice(0, 2).map((c) => [c.key, c.on, c.by])).toEqual([["links", true, "Agency Admin"], ["links", false, "Agency Admin"]]); expect(mine.changes).toEqual([]);
  });
  it("keeps a feature off while the one it needs is off", async () => {
    await on(t, { modules: { bills: true }, features: { catering: true } });
    expect((await ok<Me>(call("GET", "/me", OWNER))).features).toContain("catering");
    await on(t, { modules: { bills: false } });
    const v = await ok<SwitchesView>(call("GET", `/tenants/${t}/switches`, ADMIN)); expect(v.set).toContain("catering"); expect(v.on).not.toContain("catering");
    await on(t, { modules: { bills: true } });
  });
  it("lets an owner ask once for a feature, and closes the request when it is switched on", async () => {
    const off = (await ok<SwitchesView>(call("GET", `/tenants/${salon}/switches`, SALON))); const key = SWITCH_KEYS.find((k) => !off.on.includes(k))!;
    await ok(call("POST", `/tenants/${salon}/switches/ask`, SALON, { key })); await ok(call("POST", `/tenants/${salon}/switches/ask`, SALON, { key }));
    expect(await sql("select 1 from change_requests where tenant_id = $1 and switch_key = $2", [salon, key])).toHaveLength(1);
    expect((await ok<SwitchesView>(call("GET", `/tenants/${salon}/switches`, ADMIN))).asked).toEqual([key]);
    await on(salon, key in (await ok<Me>(call("GET", "/me", SALON))).modules! ? { modules: { [key]: true } } : { features: { [key]: true } });
    expect((await ok<SwitchesView>(call("GET", `/tenants/${salon}/switches`, ADMIN))).asked).toEqual([]);
  });
  it("closes a switched-off feature to visitors too, but still opens what they already have", async () => {
    await on(t, { modules: { club: false } }); await refused(call("POST", `/site/${t}/club`, undefined, { name: "Asha", phone: "+919830011111", consent: true }), 409, "switched_off"); await on(t, { modules: { club: true } });
  });
});

describe("being found nearby (GET-01 to GET-03)", () => {
  it("shows what is ready, and an owner's own correction clears a line", async () => {
    const view = () => ok<DiscoveryView>(call("GET", `/tenants/${sweets}/discovery`, SWEETS)), a = await view();
    expect(a.checks.find((c) => c.id === "mapsLink")!.ok).toBe(false);
    await ok(call("PUT", `/tenants/${sweets}/details`, SWEETS, { ...a.details, mapsUrl: "https://maps.google.com/?cid=1", areas: ["Salt Lake", "Lake Town"] }));
    const b = await view(); expect(b.checks.find((c) => c.id === "mapsLink")!.ok).toBe(true); expect(b.questions.some((q) => q.includes("Salt Lake"))).toBe(true);
    await refused(call("PUT", `/tenants/${t}/details`, SWEETS, a.details), 404); await refused(call("PUT", `/tenants/${t}/details`, SHOP, a.details), 403);
  });
  it("tells map, search and AI visitors apart, and trusts no page about our own address", () => {
    const from = (ref: string, medium = "") => classifyVisit({ ref, source: "", medium }, "shop.example.in");
    expect(from("https://www.google.com/")).toBe("search"); expect(from("https://www.google.com/maps")).toBe("maps"); expect(from("https://chatgpt.com/")).toBe("ai"); expect(from("https://www.perplexity.ai/")).toBe("ai"); expect(from("https://www.instagram.com/")).toBe("social"); expect(from("https://shop.example.in/menu")).toBeNull();
  });
  it("counts a visit without keeping anything about the visitor", async () => {
    const n = async () => (await sql<{ n: number }>("select coalesce(sum(visits),0)::int as n from site_visits where tenant_id = $1 and medium = 'ai' and day = $2", [t, istDay()]))[0]!.n, was = await n();
    await ok(call("POST", `/site/${t}/visit`, undefined, { ref: "https://chatgpt.com/" })); expect(await n()).toBe(was + 1);
    expect((await sql<{ c: string }>("select column_name as c from information_schema.columns where table_name = 'site_visits'")).map((x) => x.c).sort()).toEqual(["day", "medium", "tenant_id", "visits"]);
  });
  it("keeps what a person saw when they searched", async () => {
    await ok(call("POST", `/tenants/${t}/search-checks`, OWNER, { place: "chatgpt", question: "best biryani near me", found: true, position: 2 }));
    expect((await ok<DiscoveryView>(call("GET", `/tenants/${t}/discovery`, OWNER))).searches[0]).toMatchObject({ place: "chatgpt", found: true, position: 2 });
  });
});

describe("before and after (GET-04)", () => {
  it("sets the owner's own figures beside what the software counted", async () => {
    await ok(call("PUT", `/tenants/${t}/baseline`, OWNER, { figures: { enquiries: 10, salesPaise: 500000 }, targets: { enquiries: 30 } }));
    const v = await ok<GrowthView>(call("GET", `/tenants/${t}/before-after`, OWNER));
    expect(v.before).toEqual({ enquiries: 10, salesPaise: 500000 }); expect(v.targets).toEqual({ enquiries: 30 }); expect(v.months.filter((m) => !m.complete)).toHaveLength(1);
    const enquiries = (await sql<{ n: number }>("select count(*)::int as n from leads_crm where tenant_id = $1 and (created_at at time zone 'Asia/Kolkata')::date >= date_trunc('month', $2::date)", [t, istDay()]))[0]!.n;
    expect(v.months.find((m) => !m.complete)!.figures.enquiries).toBe(enquiries);
    await refused(call("PUT", `/tenants/${t}/baseline`, OWNER, { figures: { enquiries: -1 } }), 400);
  });
  it("compares only with a whole month, never with one from before the business joined", async () => {
    const last = async () => (await ok<AppHome>(call("GET", "/home", SWEETS))).business!.lastMonth, full = async () => (await ok<GrowthView>(call("GET", `/tenants/${sweets}/before-after`, SWEETS))).months.filter((m) => m.complete).length;
    expect(await last()).toEqual({}); expect(await full()).toBe(0);
    await sql("update tenants set created_at = created_at - interval '70 days' where id = $1", [sweets]);
    expect(await last()).toHaveProperty("orders"); expect(await full()).toBeGreaterThan(0);
  });
});

describe("an audit before a business signs up (GET-05)", () => {
  const none = Object.fromEntries(["mapsListed", "hoursRight", "foundSearch", "foundAi", "repliesFast", "ordersOnline", "asksRatings", "customerList", "comesBack", "knowsSource"].map((k) => [k, null]));
  it("scores only what was checked and never invents a figure", () => {
    const a = (over: object) => prospectAuditSchema.parse({ answers: none, ...over });
    expect(auditPoints(a({}), null).filter((p) => p.state !== "unknown").map((p) => p.id)).toEqual(["website"]);
    expect(auditScore(auditPoints(a({ website: "shop.example.in", answers: { ...none, mapsListed: true, foundAi: false } }), null))).toBe(67);
    expect(missedValue(a({ figures: { missedCalls: 60 } }))).toBeNull(); expect(missedValue(a({ figures: { missedCalls: 60 }, averageOrderPaise: 45000 }))).toBe(2_700_000);
  });
  it("makes a private report, and its figures become the client's 'before'", async () => {
    const { id } = await ok<{ id: string }>(call("POST", "/prospects", ADMIN, { name: "Sample New Bakery", city: "Kolkata" }));
    const a = await ok<ProspectAudit>(call("POST", `/prospects/${id}/audits`, ADMIN, { answers: { ...none, mapsListed: false }, figures: { orders: 80 }, targets: { orders: 120 } }));
    expect(await auditReport(a.token)).toMatchObject({ name: "Sample New Bakery", audit: { answers: { figures: { orders: 80 } } } });
    expect(await auditReport("x".repeat(24))).toBeNull(); await refused(call("GET", `/prospects/${id}/audits`, OWNER), 403);
    const c = await ok<{ id: string }>(call("POST", "/tenants", ADMIN, { name: "Sample New Bakery", slug: "sample-new-bakery", vertical: "sweet_shop", ownerName: "Sample Baker", ownerPhone: "+916000000910", prospectId: id }));
    expect((await sql("select figures, targets from baselines where tenant_id = $1", [c.id]))[0]).toEqual({ figures: { orders: 80 }, targets: { orders: 120 } });
    expect((await ok<Prospect[]>(call("GET", "/prospects", ADMIN))).find((p) => p.id === id)).toMatchObject({ stage: "client", tenantId: c.id });
    await sql("update prospect_audits set expires_at = now() - interval '1 minute' where prospect_id = $1", [id]); expect(await auditReport(a.token)).toBeNull();
  });
  it("opens only public web pages, and says so when a site does not open", async () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "172.20.0.1", "100.64.0.1", "::1", "fd00::1", "::ffff:10.0.0.1", "0.0.0.0"]) expect(isPublicAddress(ip), ip).toBe(false);
    expect(isPublicAddress("8.8.8.8")).toBe(true);
    for (const u of ["file:///etc/passwd", "http://10.0.0.1/", "http://169.254.169.254/latest", "http://[::1]/", "http://user:x@example.com/", "http://example.com:5432/"]) await expect(openPage(u), u).rejects.toThrow();
    expect(await lookAtSite("https://x.example/", "X", "", async () => { throw new Error("no"); })).toEqual({ score: null, faults: [], problem: "closed" });
    const page = '<html><head><title>Sample</title></head><body><h1>Sample</h1></body></html>';
    const r = await lookAtSite("https://x.example/", "X", "", async (u) => new Response(u === "https://x.example/" ? page : "", { status: u === "https://x.example/" ? 200 : 404, headers: { "content-type": "text/html" } }));
    expect(r.problem).toBeNull(); expect(r.score).toBeLessThan(80); expect(r.faults.length).toBeGreaterThan(2);
  });
});

describe("companies nearby (COR-01, COR-02)", () => {
  it("finds, shows and adds them without letting the browser invent a record", async () => {
    const ask = { kinds: ["office", "school"], radiusKm: 3 }, look = () => ok<{ practice: boolean; found: FoundOrganisation[] }>(call("POST", `/tenants/${t}/organisations/find`, OWNER, ask));
    const { practice, found } = await look(); expect(practice).toBe(true); expect(found.length).toBeGreaterThan(1); expect(found.every((f) => f.distanceKm <= 3 && ask.kinds.includes(f.kind))).toBe(true);
    const add = found.find((f) => !f.known && f.email)!;
    expect(await ok(call("POST", `/tenants/${t}/organisations/add-found`, OWNER, { ...ask, ids: [add.outsideId, "osm:node/1"] }))).toEqual({ added: 1, skipped: 1 });
    expect((await look()).found.find((f) => f.outsideId === add.outsideId)!.known).toBe(true);
    expect((await ok<Organisation[]>(call("GET", `/tenants/${t}/organisations`, OWNER))).find((o) => o.name === add.name)).toMatchObject({ email: add.email, emailFrom: add.emailFrom, stage: "new" });
    await refused(call("POST", `/tenants/${t}/organisations`, OWNER, { name: add.name.toUpperCase() }), 409, "organisation_exists");
  });
  it("reads the map service's answer, and keeps no named person's address", () => {
    const r = readPlaces([{ type: "node", id: 1, lat: 22.57, lon: 88.36, tags: { name: "A Office", office: "company", email: "ravi.sen@a.example", website: "a.example" } }, { type: "way", id: 2, center: { lat: 22.58, lon: 88.36 }, tags: { name: "B School", amenity: "school", "contact:email": "info@b.example" } }, { type: "node", id: 3, lat: 1, lon: 1, tags: { office: "company" } }], ["office", "school"], { lat: 22.57, lng: 88.36 });
    expect(r.map((x) => [x.name, x.kind, x.email])).toEqual([["A Office", "office", ""], ["B School", "school", "info@b.example"]]);
    expect(roleAddress("HR@x.example")).toBe("hr@x.example"); expect(roleAddress("priya@x.example")).toBe("");
  });
  it("respects a website's own reading rules when it looks for the address", async () => {
    expect(mayRead("User-agent: *\nDisallow: /contact", "/contact")).toBe(false); expect(mayRead("User-agent: *\nDisallow: /contact", "/")).toBe(true); expect(mayRead("User-agent: other\nDisallow: /", "/")).toBe(true);
    const site = (robots: string) => async (u: string) => { const p = new URL(u).pathname; return p === "/robots.txt" ? new Response(robots, { status: 200 }) : new Response(p === "/contact" ? "<p>Write to info@acme.example or ravi@acme.example</p>" : '<a href="/contact">Contact</a> friend@else.example', { status: 200, headers: { "content-type": "text/html" } }); };
    expect(await addressOnSite("https://acme.example", site(""))).toEqual({ email: "info@acme.example", from: "https://acme.example/contact" });
    expect(await addressOnSite("https://acme.example", site("User-agent: *\nDisallow: /contact"))).toBeNull();
  });
  it("brings in a list and leaves out what is already there", async () => {
    const csv = "name,kind,email,people\nCsv Office One,office,hello@csv-one.example,50\nCsv Office One,office,,\n,school,,\n";
    expect(await ok(call("POST", `/tenants/${t}/organisations/import`, OWNER, { csv }))).toEqual({ added: 1, skipped: 2 });
  });
  it("counts an estimate request as that company's, and reminds the owner of a follow-up once", async () => {
    await ok(call("POST", `/site/${t}/enquiry`, undefined, { purpose: "catering", name: "Sample Asker", phone: "+919830022222", people: 40, organisation: "sample software park", consent: false, day: null, items: [], place: "", note: "Lunch" }));
    const o = (await ok<Organisation[]>(call("GET", `/tenants/${t}/organisations`, OWNER))).find((x) => x.name === "Sample Software Park")!; expect(o).toMatchObject({ stage: "quoted", enquiries: 1 });
    expect((await ok<OrganisationDetail>(call("GET", `/tenants/${t}/organisations/${o.id}`, OWNER))).touches[0]!.kind).toBe("reply");
    const day = work("11:00"); expect((await runJobs(day)).followUps).toBeGreaterThan(0); expect((await runJobs(day)).followUps).toBe(0);
  });
});

describe("letters to companies (COR-03 to COR-06)", () => {
  const steps = [{ afterDays: 0, subject: "Lunch for {{organisation}}", body: "Hello, we cook lunch for offices near you. See {{link}} or call {{phone}}. {{business}}" }, { afterDays: 4, subject: "Following up", body: "A short reminder about lunch for your team, whenever it suits you." }];
  const box = { fromName: "Demo Biryani", fromEmail: "orders@letters-demo.example", smtpHost: "smtp.letters-demo.example", smtpPort: 465, imapHost: "imap.letters-demo.example", username: "orders@letters-demo.example", perDay: 20, password: "made-up-value" };
  let camp = "";
  const view = () => ok<OutreachView>(call("GET", `/tenants/${t}/outreach`, OWNER)), move = (as: string, to: string) => call("POST", `/tenants/${t}/outreach/${camp}/move`, as, { to });
  const mails = () => sql<{ to_address: string; body: string; status: string; message_id: string; token: string; organisation_id: string; step: number }>("select * from outreach_mails where campaign_id = $1 order by created_at, id", [camp]);
  it("rises slowly, on working days and hours only, and never above 30", () => {
    expect([null, 0, 6, 7, 14, 28, 300].map((d) => dailyLimit(30, d))).toEqual([10, 10, 10, 15, 20, 30, 30]); expect(dailyLimit(8, 100)).toBe(8);
    expect(sendingTime(new Date("2026-12-28T10:00:00+05:30"))).toBe(true); expect(sendingTime(new Date("2026-12-28T18:00:00+05:30"))).toBe(false); expect(sendingTime(new Date("2026-12-27T12:00:00+05:30"))).toBe(false);
  });
  it("starts only after the owner's yes: not by the agency, a manager without the right, or an outlet", async () => {
    camp = (await ok<{ id: string }>(call("POST", `/tenants/${t}/outreach`, ADMIN, { name: "Office lunches", criteria: { kinds: ["office", "school", "hospital", "events"] }, steps }))).id;
    await refused(move(ADMIN, "running"), 403); await refused(move(MANAGER, "running"), 403); await refused(move(BRANCH, "running"), 403); await refused(move(SHOP, "running"), 403);
    expect((await runJobs(work("12:00"))).letters).toBe(0);
  });
  it("refuses free addresses, asks for the password again when the server changes, and never shows it", async () => {
    await refused(call("PUT", `/tenants/${t}/outreach-mailbox`, OWNER, { ...box, fromEmail: "shop@gmail.com" }), 400, "free_mail");
    await ok(call("PUT", `/tenants/${t}/outreach-mailbox`, OWNER, box));
    const { password: _, ...rest } = box; await ok(call("PUT", `/tenants/${t}/outreach-mailbox`, OWNER, rest)); await refused(call("PUT", `/tenants/${t}/outreach-mailbox`, OWNER, { ...rest, smtpHost: "smtp.elsewhere.example" }), 400, "need_password");
    expect(JSON.stringify([await view(), await sql("select * from tenant_secrets"), await sql("select detail from audit_log")])).not.toContain("made-up-value");
  });
  it("holds real letters until 14 days of warm-up are over and a person says so", async () => {
    await refused(move(OWNER, "running"), 409, "not_warm");
    const step = (s: string) => call("POST", `/tenants/${t}/outreach-mailbox/warmup`, OWNER, { step: s });
    await refused(step("finish"), 409, "not_warm"); await ok(step("start")); await refused(step("finish"), 409, "not_warm");
    await sql("update outreach_settings set warm_from = $2 where tenant_id = $1", [t, addDays(istDay(), -14)]); await ok(step("finish")); await ok(move(OWNER, "running"));
  });
  it("in practice writes the letters down, connects to nothing, and never repeats one", async () => {
    const open = vi.spyOn(post, "open"), noon = work("12:00");
    const first = (await runJobs(noon)).letters; expect(first).toBeGreaterThan(0); expect(first).toBeLessThanOrEqual(5); expect(open).not.toHaveBeenCalled(); open.mockRestore();
    await runJobs(noon); await runJobs(noon);
    const list = await mails(); expect(list.every((m) => m.status === "test")).toBe(true); expect(new Set(list.map((m) => m.to_address)).size).toBe(list.length); expect(list.length).toBeLessThanOrEqual(10);
    expect(list[0]!.body).toMatch(/To stop these letters: .*\/unsubscribe\//); expect(list[0]!.body).not.toContain("{{");
    expect((await runJobs(new Date(noon.getTime() + 8 * 3_600_000))).letters).toBe(0); // evening
  });
  it("sends the second letter after the wait, but not to anyone who answered or asked to stop", async () => {
    const list = await mails(), [a, b] = list;
    await ok(call("POST", `/tenants/${t}/organisations/${a!.organisation_id}/touches`, OWNER, { kind: "reply", note: "Interested" }));
    await ok(call("POST", `/outreach/stop/${b!.token}`)); await refused(call("POST", "/outreach/stop/not-a-token"), 404);
    expect((await sql("select do_not_contact from organisations where id = $1", [b!.organisation_id]))[0]).toEqual({ do_not_contact: true });
    expect((await runJobs(work("12:00", 2))).letters ?? 0).toBe((await mails()).length - list.length);
    expect((await mails()).filter((m) => m.step === 1)).toHaveLength(0);
    for (let i = 0; i < 4; i++) await runJobs(work("13:00", 8));
    const second = (await mails()).filter((m) => m.step === 1); expect(second.length).toBeGreaterThan(0); expect(second.map((m) => m.organisation_id)).not.toContain(a!.organisation_id); expect(second.map((m) => m.organisation_id)).not.toContain(b!.organisation_id);
  });
  it("understands answers, automatic replies and returned letters", () => {
    expect(hear("A@x.example", "In-Reply-To: <1@y.example>\r\nContent-Type: text/plain\r\n\r\nYes, call me\r\n> old")).toMatchObject({ from: "a@x.example", refs: ["<1@y.example>"], automatic: false, bounce: false, first: "Yes, call me" });
    expect(hear("a@x.example", "Auto-Submitted: auto-replied\r\nIn-Reply-To: <1@y.example>\r\n\r\nAway")).toMatchObject({ automatic: true });
    expect(hear("MAILER-DAEMON@x.example", "Content-Type: multipart/report\r\n\r\nAction: failed\r\nMessage-ID: <1@y.example>")).toMatchObject({ bounce: true, refs: ["<1@y.example>"] });
    expect(hear("mailer-daemon@x.example", "Content-Type: multipart/report\r\n\r\nAction: delayed\r\nMessage-ID: <1@y.example>").bounce).toBe(false);
  });
  it("when live: sends each letter once, stops on answers, and pauses everything when letters come back", async () => {
    const sent: Letter[] = []; let answers: ReturnType<typeof hear>[] = [];
    const live = vi.spyOn(post, "live").mockReturnValue(true), open = vi.spyOn(post, "open").mockImplementation(async () => ({ send: async (l) => { sent.push(l); if (l.to.startsWith("bad")) throw Object.assign(new Error("no"), { responseCode: 550, command: "RCPT TO" }); }, close: () => {} })), read = vi.spyOn(post, "read").mockImplementation(async () => answers);
    try {
      await sql("delete from outreach_members where tenant_id = $1", [t]); await sql("update organisations set stage = 'lost' where tenant_id = $1", [t]);
      for (const n of ["good1", "good2", "good3", "good4"]) await ok(call("POST", `/tenants/${t}/organisations`, OWNER, { name: `Live ${n}`, email: `${n}@live.example` }));
      await runJobs(work("13:00", 15)); expect(sent.map((l) => l.to).sort()).toEqual(["good1", "good2", "good3", "good4"].map((n) => `${n}@live.example`)); expect(sent[0]!.stop).toContain("/api/v1/outreach/stop/");
      const reply = (l: Letter, text: string) => hear(l.to, `In-Reply-To: ${l.messageId}\r\n\r\n${text}`);
      answers = [reply(sent[0]!, "Please call me"), reply(sent[1]!, "Not interested."), hear("mailer-daemon@live.example", `Content-Type: multipart/report\r\n\r\nAction: failed\r\nMessage-ID: ${sent[2]!.messageId}`)];
      expect((await runJobs(work("14:00", 15))).answers).toBe(1);
      const org = async (l: Letter) => (await sql<{ stage: string; stop: boolean; email: string | null }>("select o.stage, o.do_not_contact as stop, o.email from organisations o join outreach_mails m on m.organisation_id = o.id where m.message_id = $1", [l.messageId]))[0];
      expect(await org(sent[0]!)).toMatchObject({ stage: "replied", stop: false }); expect(await org(sent[1]!)).toMatchObject({ stop: true }); expect(await org(sent[2]!)).toMatchObject({ email: null });
      answers = []; sent.length = 0; for (const n of [1, 2, 3, 4]) await ok(call("POST", `/tenants/${t}/organisations`, OWNER, { name: `Live bad${n}`, email: `bad${n}@live.example` }));
      for (let i = 0; i < 3; i++) await runJobs(work("15:00", 16));
      const c = (await view()).campaigns.find((x) => x.id === camp)!; expect(c).toMatchObject({ status: "paused", pausedWhy: "bounces" }); expect(sent.filter((l) => l.to.startsWith("bad")).length).toBeLessThanOrEqual(4);
      sent.length = 0; await runJobs(work("16:00", 17)); expect(sent).toEqual([]);
    } finally { live.mockRestore(); open.mockRestore(); read.mockRestore(); }
  });
  it("needs a new yes after a change, and starts the warm-up again for another address", async () => {
    await ok(call("PUT", `/tenants/${t}/outreach/${camp}`, OWNER, { name: "Changed", criteria: {}, steps })); expect((await view()).campaigns.find((c) => c.id === camp)!.status).toBe("draft");
    await ok(call("PUT", `/tenants/${t}/outreach-mailbox`, OWNER, { ...box, fromEmail: "party@letters-demo.example" })); expect((await view()).mailbox).toMatchObject({ warmFrom: null, warmDone: false });
    await refused(move(OWNER, "running"), 409, "not_warm");
  });
});
