import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { migrate, openDb, seedSample, seedShowcase, type Db } from "@accelsmb/db";
import { istDay, type ContentView, type Me, type SwitchesView } from "@accelsmb/core";
import { handle } from "@/server/api";

// Where the content module meets the owner's and the shop's views, the feature switches and the count of visitors.
const ADMIN = "+916000000001", OWNER = "+916000000011", SHOP = "+916000000015";
let db: Db;
const tokens: Record<string, string> = {}, T: Record<string, string> = {};
const sql = <R = Record<string, unknown>>(q: string, p: unknown[] = []) => db.system((tx) => tx.query<R>(q, p));
const call = (method: string, path: string, as?: string, body: unknown = {}, cookie = "") => handle(new Request(`http://localhost:3000/api/v1${path}`, { method, headers: { host: "localhost:3000", "content-type": "application/json", ...(cookie ? { cookie } : {}), ...(as ? { authorization: `Bearer ${tokens[as]}` } : {}) }, ...(method === "GET" ? {} : { body: JSON.stringify(body) }) }));
const ok = async <R = { ok: true }>(r: Promise<Response>): Promise<R> => { const x = await r, b = await x.json(); expect(x.status, JSON.stringify(b)).toBe(200); return b as R; };
const refused = async (r: Promise<Response>, status: number, code?: string) => { const x = await r, b = await x.text(); expect(x.status, b).toBe(status); if (code) expect(b).toContain(`"${code}"`); };
const set = (t: string, modules: object) => call("PATCH", `/tenants/${T[t]}`, ADMIN, { modules });
const board = (t: string, as = ADMIN) => ok<SwitchesView>(call("GET", `/tenants/${T[t]}/switches`, as));

beforeAll(async () => {
  const codes = new Map<string, string>();
  vi.spyOn(console, "log").mockImplementation((l: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(l)); if (m) codes.set(m[1]!, m[2]!); });
  db = await openDb(); (globalThis as unknown as { __accelsmbDb: Promise<Db> }).__accelsmbDb = Promise.resolve(db);
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations")); await seedSample(db); await seedShowcase(db);
  for (const t of await sql<{ id: string; slug: string }>("select id, slug from tenants")) T[t.slug.slice(5)] = t.id;
  // The sample area page needs the client's own domain before visitors can open it.
  await sql("update tenants set custom_domain = 'biryani.example.com' where id = $1", [T.biryani]);
  for (const p of [ADMIN, OWNER, SHOP]) { await call("POST", "/auth/code", undefined, { phone: p }); tokens[p] = (await ok<{ token: string }>(call("POST", "/auth/verify", undefined, { phone: p, code: codes.get(p), client: "mobile" }))).token; }
});
afterAll(() => db.close());

describe("the switches (ORG-01, ORG-02)", () => {
  it("stay off for a new client, and each part waits for the calendar", async () => {
    const before = await board("salon"); expect(before.set.filter((k) => k.startsWith("content"))).toEqual([]); expect(before.usual.filter((k) => k.startsWith("content"))).toEqual([]);
    await ok(set("salon", { content_social: true })); const alone = await board("salon"); expect(alone.set).toContain("content_social"); expect(alone.on).not.toContain("content_social");
    await ok(set("salon", { content: true })); expect((await board("salon")).on).toEqual(expect.arrayContaining(["content", "content_social"])); expect((await board("salon")).changes.map((c) => c.key)).toEqual(expect.arrayContaining(["content", "content_social"]));
    await ok(set("salon", { content: false, content_social: false }));
  });
  it("hide the module when it is off, keep what was saved, and bring it back", async () => {
    const read = () => call("GET", `/tenants/${T.biryani}/content`, OWNER), before = (await ok<ContentView>(read())).pieces.length; expect(before).toBeGreaterThan(0);
    await ok(set("biryani", { content: false })); await refused(read(), 409, "switched_off"); await ok(set("biryani", { content: true })); expect((await ok<ContentView>(read())).pieces).toHaveLength(before);
  });
  it("are not offered to a clinic, and a refused change saves nothing", async () => {
    expect((await board("clinic")).closed).toHaveLength(6); expect((await board("biryani")).closed).toEqual([]);
    await refused(set("clinic", { content: true, links: false }), 409, "not_set_up"); const after = await board("clinic"); expect(after.set).not.toContain("content"); expect(after.set).toContain("links");
  });
});

describe("who sees what (OWN-01, OWN-02)", () => {
  it("lets the owner read and approve but not prepare, and closes the module to the person in the shop", async () => {
    const at = `/tenants/${T.biryani}/content`; await ok(call("GET", at, OWNER)); await refused(call("POST", at, OWNER, { title: "Mine", kind: "post", channel: "facebook", day: istDay() }), 403);
    await refused(call("GET", at, SHOP), 403); await refused(call("GET", `${at}/search`, SHOP), 403);
  });
  it("shows the buttons for preparing to the agency, not to the owner", async () => {
    const caps = async (as: string) => (await ok<Me>(call("GET", "/me", as))).capabilities; expect(await caps(ADMIN)).toContain("content.prepare"); expect(await caps(OWNER)).not.toContain("content.prepare");
  });
  it("keeps the figures from the person in the shop in the database too", async () => {
    const [c] = await sql<{ id: string }>("select id from content_items where tenant_id = $1 limit 1", [T.biryani]); await sql("insert into content_visits (tenant_id, content_id, day, visits) values ($1,$2,'2026-01-01',5)", [T.biryani, c!.id]); await sql("insert into search_results (tenant_id, day, page, clicks, views, position) values ($1,'2026-01-01','/',1,2,3)", [T.biryani]);
    for (const table of ["content_visits", "search_results"]) { const seen = (role: "owner" | "operator") => db.as({ role, tenantId: T.biryani! } as never, (tx) => tx.query(`select 1 from ${table}`)); expect((await seen("owner")).length).toBeGreaterThan(0); expect(await seen("operator")).toHaveLength(0); }
  });
});

describe("one count of visitors (GET-02, ORG-09)", () => {
  const visit = async (body: object, cookie = "") => (await call("POST", `/site/${T.biryani}/visit`, undefined, body, cookie)).headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const sources = async () => (await sql<{ n: number }>("select coalesce(sum(visits), 0)::int as n from site_visits where tenant_id = $1 and day = $2", [T.biryani, istDay()]))[0]!.n;
  const reads = async () => (await sql<{ n: number }>("select coalesce(sum(visits), 0)::int as n from content_visits where tenant_id = $1 and day = $2", [T.biryani, istDay()]))[0]!.n;
  it("counts the source once for a visit and every page that was read", async () => {
    const s = await sources(), r = await reads(), jar = await visit({ ref: "https://www.google.com", path: "/areas/sample-lake" }); expect(jar).toContain("accelsmb_src=m-search"); expect(await sources()).toBe(s + 1); expect(await reads()).toBe(r + 1);
    expect(await visit({ path: "/areas/sample-lake-bn", again: true }, jar)).toBe(""); expect(await sources()).toBe(s + 1); expect(await reads()).toBe(r + 2);
  });
  it("gives a new customer both the source and the page that brought them", async () => {
    const ask = async (phone: string, cookie: string) => { await ok(call("POST", `/site/${T.biryani}/lead`, undefined, { name: "Reader", phone, message: "Hello", consent: false }, cookie)); return (await sql("select l.medium, c.slug from leads_crm l left join content_items c on c.id = l.first_piece_id where l.phone = $1", [phone]))[0]; };
    expect(await ask("+917000061001", await visit({ ref: "https://chatgpt.com", path: "/areas/sample-lake" }))).toEqual({ medium: "ai", slug: "sample-lake" });
    expect(await ask("+917000061002", await visit({ ref: "https://mail.google.com", path: "/" }))).toEqual({ medium: "website", slug: null });
  });
});
