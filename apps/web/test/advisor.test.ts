import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { migrate, openDb, seedSample, seedShowcase, type Db } from "@accelsmb/db";
import { addDays, atIst, istDay, type AppHome, type Application, type CatalogItem, type GrowthView, type Holding, type VisitorChat } from "@accelsmb/core";
import { handle } from "@/server/api";
import { runJobs } from "@/server/jobs";
import { getSite } from "@/server/site";
import { voiceScript } from "@/server/site";

vi.mock("react", async (real) => ({ ...(await real<typeof import("react")>()), cache: <F>(f: F) => f }));
const ADMIN = "+916000000001", FOOD = "+916000000011", OWNER = "+916000000111", STAFF = "+916000000115";
let db: Db, id = "", other = "", n = 0;
const tokens: Record<string, string> = {}, today = istDay();
const sql = <R = Record<string, unknown>>(q: string, p: unknown[] = []) => db.system((tx) => tx.query<R>(q, p));
const call = (method: string, path: string, as?: string, body?: unknown) => handle(new Request(`http://localhost:3000/api/v1${path}`, { method, headers: { host: "localhost:3000", "content-type": "application/json", ...(as ? { authorization: `Bearer ${tokens[as]}` } : {}) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) }));
const ok = async <R = { ok: true }>(r: Promise<Response>): Promise<R> => { const x = await r, b = await x.json(); expect(x.status, JSON.stringify(b)).toBe(200); return b as R; };
const refused = async (r: Promise<Response>, status: number, code?: string) => { const x = await r, b = await x.text(); expect(x.status, b).toBe(status); if (code) expect(b).toContain(`"${code}"`); };
const at = (path: string) => `/tenants/${id}${path}`;
const person = async (agreed: boolean, over = "") => { const [l] = await sql<{ id: string }>(`insert into leads_crm (tenant_id, name, phone, source, whatsapp_consent_at${over && ", opted_out"}) values ($1,$2,$3,'test',${agreed ? "now()" : "null"}${over && ", true"}) returning id`, [id, `Sample Person ${++n}`, `+9198500${String(n).padStart(5, "0")}`]); return l!.id; };
const hold = (leadId: string, over: object = {}) => ok<{ id: string }>(call("POST", at("/holdings"), OWNER, { leadId, category: "insurance", product: "Health insurance", ending: "4471", dueKind: "renewal", dueOn: addDays(today, 30), everyMonths: 12, ...over }));
const holding = async (h: string) => (await ok<Holding[]>(call("GET", at("/holdings"), OWNER))).find((x) => x.id === h);
const reminders = (leadId: string) => sql<{ params: string[]; status: string; ref: string }>("select params, status, ref from nudges where lead_id = $1 and kind = 'due' order by due_at", [leadId]);

beforeAll(async () => {
  Object.assign(process.env, { JOBS_SECRET: "jobs-secret", CAMPAIGN_GAP_MS: "0" });
  const codes = new Map<string, string>();
  vi.spyOn(console, "log").mockImplementation((l: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(l)); if (m) codes.set(m[1]!, m[2]!); });
  db = await openDb(); (globalThis as unknown as { __accelsmbDb: Promise<Db> }).__accelsmbDb = Promise.resolve(db);
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations")); await seedSample(db); await seedShowcase(db);
  const slug = async (s: string) => (await sql<{ id: string }>("select id from tenants where slug = $1", [s]))[0]!.id; id = await slug("demo-finance"); other = await slug("demo-biryani");
  for (const p of [ADMIN, FOOD, OWNER, STAFF]) { await call("POST", "/auth/code", undefined, { phone: p }); tokens[p] = (await ok<{ token: string }>(call("POST", "/auth/verify", undefined, { phone: p, code: codes.get(p), client: "mobile" }))).token; }
});
afterAll(() => db.close());

describe("products and registrations (FIN-01)", () => {
  it("shows only the products that are switched on", async () => {
    const list = await ok<CatalogItem[]>(call("GET", at("/catalog"), OWNER)), bonds = list.find((i) => i.name === "Bonds")!; expect(list).toHaveLength(15); expect(bonds.isActive).toBe(false);
    const names = async () => (await getSite("demo-finance"))!.items.map((i) => i.name); expect(await names()).not.toContain("Bonds");
    await ok(call("PATCH", at(`/catalog/${bonds.id}`), OWNER, { isActive: true })); expect(await names()).toContain("Bonds"); await refused(call("PATCH", at(`/catalog/${bonds.id}`), STAFF, { isActive: false }), 403);
  });
  it("keeps the registrations when the rest of the profile is saved", async () => {
    await refused(call("PUT", at("/registrations"), STAFF, { registrations: [] }), 403); await refused(call("PUT", at("/registrations"), OWNER, { registrations: [{ kind: "doctor", number: "123" }] }), 400);
    await ok(call("PUT", at("/registrations"), OWNER, { registrations: [{ kind: "mutual_funds", number: "ARN-000001 (sample)" }] }));
    const profile = (await getSite("demo-finance"))!.profile; const { registrations: _, ...rest } = profile; void _;
    await ok(call("PUT", at("/profile"), ADMIN, rest)); await ok(call("PUT", at("/details"), OWNER, { about: "New words" }).then(async (r) => (r.status === 200 ? r : call("GET", at("/registrations"), OWNER))));
    expect(await ok(call("GET", at("/registrations"), OWNER))).toEqual([{ kind: "mutual_funds", number: "ARN-000001 (sample)" }]);
    const script = await voiceScript({ userId: "", sessionId: "", name: "", phone: "", role: "agency_admin", tenantId: null, nodeId: null, toggles: {}, locale: "en" }, id); expect(script).toContain("ARN-000001"); expect(script).toContain("products we deal in"); expect(script).toContain("financial advice");
  });
});

describe("customers, families and dates (FIN-02, FIN-03)", () => {
  it("is closed to the front desk and to other businesses", async () => {
    await refused(call("GET", at("/holdings"), STAFF), 403); await refused(call("GET", at("/holdings"), FOOD), 404); await refused(call("GET", `/tenants/${other}/holdings`, FOOD), 409, "switched_off");
    const [l] = await sql<{ id: string }>("select id from leads_crm where tenant_id = $1 limit 1", [other]); await refused(call("POST", at("/holdings"), OWNER, { leadId: l!.id, category: "loans", product: "Home loan" }), 404);
  });
  it("saves, changes, moves on and closes a product", async () => {
    const h = await hold(await person(true), { member: "Mother" }); expect(await holding(h.id)).toMatchObject({ member: "Mother", ending: "4471", daysLeft: 30, mayRemind: true, remindedAt: null });
    const x = (await holding(h.id))!; await ok(call("PUT", at(`/holdings/${h.id}`), OWNER, { ...x, product: "Family health insurance" })); expect((await holding(h.id))!.product).toBe("Family health insurance");
    await ok(call("POST", at(`/holdings/${h.id}/done`), OWNER)); expect((await holding(h.id))!.daysLeft).toBeGreaterThan(360);
    const once = await hold(x.leadId, { dueKind: "maturity", everyMonths: 0 }); await ok(call("POST", at(`/holdings/${once.id}/done`), OWNER)); expect((await holding(once.id))!.dueOn).toBeNull(); await refused(call("POST", at(`/holdings/${once.id}/done`), OWNER), 404);
    await ok(call("POST", at(`/holdings/${h.id}/close`), OWNER)); expect(await holding(h.id)).toBeUndefined(); await refused(call("PUT", at(`/holdings/${h.id}`), OWNER, x), 404);
  });
  it("reminds once, in the morning, and only people who agreed", async () => {
    const yes = await person(true), no = await person(false), stopped = await person(true, "stopped"); for (const l of [yes, no, stopped]) await hold(l, { member: "Mother" });
    await runJobs(atIst(today, "06:00")); expect(await reminders(yes)).toHaveLength(0);
    await runJobs(atIst(today, "10:05")); await runJobs(atIst(today, "12:00")); const list = await reminders(yes); expect(list.map((r) => r.status)).toEqual(["sent"]); expect(list[0]!.params[1]).toBe("Health insurance (ending 4471), Mother: Renewal");
    expect(await reminders(no)).toHaveLength(0); expect(await reminders(stopped)).toHaveLength(0);
    await runJobs(atIst(addDays(today, 23), "12:00")); expect(await reminders(yes)).toHaveLength(2);
  });
  it("moves an instalment on by itself and leaves a renewal until it is done", async () => {
    const l = await person(true), sip = await hold(l, { category: "investments", product: "Mutual fund SIP", dueKind: "sip", everyMonths: 1, dueOn: addDays(today, -1) }), late = await hold(l, { dueOn: addDays(today, -1) });
    await runJobs(atIst(today, "13:00")); expect((await holding(sip.id))!.daysLeft).toBeGreaterThan(25); expect((await holding(late.id))!.daysLeft).toBe(-1);
  });
  it("tells the owner's home what falls due, and hides sales that cannot exist", async () => {
    const h = await ok<AppHome>(call("GET", "/home", OWNER)); expect(h.business!.duesSoon).toBeGreaterThan(0); expect(h.openApplications).toBeGreaterThan(0); expect((await ok<AppHome>(call("GET", "/home", STAFF))).business).toBeNull();
    expect((await ok<GrowthView>(call("GET", at("/before-after"), OWNER))).shown).toEqual(["enquiries", "missedCalls", "ratings"]);
  });
});

describe("applications (FIN-04)", () => {
  it("lets the front desk collect papers and move the stage", async () => {
    const { id: a } = await ok<{ id: string }>(call("POST", at("/applications"), STAFF, { leadId: await person(true), category: "loans", product: "Home loan", papers: ["PAN card", "PAN card", "Address proof"] }));
    const one = async () => (await ok<Application[]>(call("GET", at("/applications"), STAFF))).find((x) => x.id === a)!; const first = await one(); expect(first).toMatchObject({ stage: "papers", papers: [{ name: "PAN card", got: false }, { name: "Address proof", got: false }] });
    await ok(call("PATCH", at(`/applications/${a}`), STAFF, { papers: [{ name: "PAN card", got: true }, { name: "Address proof", got: false }] })); expect((await one()).movedAt).toBe(first.movedAt);
    await ok(call("PATCH", at(`/applications/${a}`), OWNER, { stage: "submitted" })); expect(await one()).toMatchObject({ stage: "submitted", papers: [{ got: true }, { got: false }] });
    await refused(call("PATCH", at(`/applications/${a}`), OWNER, { stage: "PLACED" }), 400); await refused(call("PATCH", at(`/applications/${a}`), FOOD, { stage: "approved" }), 404);
  });
});

describe("safe chat (FIN-05)", () => {
  const ask = async (text: string) => { const visitor = `visitor_${String(++n).padStart(30, "0")}`; await ok(call("POST", `/site/${id}/chat`, undefined, { visitor, text })); await runJobs(new Date(Date.now() + 60_000)); return ok<VisitorChat>(call("POST", `/site/${id}/chat/sync`, undefined, { visitor })); };
  it("passes advice to a person and answers the rest", async () => {
    const c = await ask("Which mutual fund should I buy?"); expect(c.needsHuman).toBe(true); expect(c.messages.at(-1)!.body).toContain("question for a person"); expect(c.messages.at(-1)!.body).not.toMatch(/fund/i);
    const d = await ask("Which documents do I need for a home loan?"); expect(d.needsHuman).toBe(false); expect(d.messages.at(-1)!.body).toContain("income papers"); expect((await ask("I want to talk to a person")).needsHuman).toBe(true);
  });
  it("follows its switch", async () => {
    await ok(call("PATCH", at(""), ADMIN, { features: { careful_chat: false } })); expect((await ask("Which mutual fund should I buy?")).messages.at(-1)!.body).not.toContain("question for a person"); await ok(call("PATCH", at(""), ADMIN, { features: { careful_chat: true } }));
  });
});
