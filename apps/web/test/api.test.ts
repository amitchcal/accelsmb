import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { join } from "node:path";
import { migrate, openDb, seedSample, type Db } from "@accelsmb/db";
import { ROUTES, handle } from "@/server/api";

const ADMIN = "+916000000001", OWNER = "+916000000011", MANAGER = "+916000000012", SHOP = "+916000000013", OWNER2 = "+916000000021";
const codes = new Map<string, string>();
let db: Db;
const ids: Record<string, string> = {};
const tokens: Record<string, string> = {};

function call(method: string, path: string, opts: { as?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  return handle(new Request(`http://localhost:3000/api/v1${path}`, {
    method, headers: { host: "localhost:3000", "content-type": "application/json", ...(opts.as ? { authorization: `Bearer ${tokens[opts.as]}` } : {}), ...opts.headers },
    ...(method === "GET" ? {} : { body: JSON.stringify(opts.body ?? {}) }),
  }));
}
async function signIn(phone: string, client = "mobile") {
  expect((await call("POST", "/auth/code", { body: { phone } })).status).toBe(200);
  return call("POST", "/auth/verify", { body: { phone, code: codes.get(phone), client } });
}

beforeAll(async () => {
  vi.spyOn(console, "log").mockImplementation((line: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(line)); if (m) codes.set(m[1]!, m[2]!); });
  db = await openDb();
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations"));
  await seedSample(db);
  (globalThis as unknown as { __accelsmbDb: Promise<Db> }).__accelsmbDb = Promise.resolve(db);
  for (const t of await db.system((tx) => tx.query<{ id: string; slug: string }>("select id, slug from tenants"))) ids[t.slug] = t.id;
  for (const p of [ADMIN, OWNER, MANAGER, SHOP, OWNER2]) tokens[p] = ((await (await signIn(p)).json()) as { token: string }).token;
});
afterAll(() => db.close());

describe("sign-in", () => {
  it("replies the same for an unregistered number, and sends nothing", async () => {
    const res = await call("POST", "/auth/code", { body: { phone: "+916000000077" } });
    expect(res.status).toBe(200); expect(await res.json()).toEqual({ ok: true }); expect(codes.has("+916000000077")).toBe(false);
  });
  it("gives browsers a protected cookie and no token", async () => {
    const res = await signIn(OWNER, "web");
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Lax/);
    expect(await res.json()).not.toHaveProperty("token");
  });
  it("accepts a code once only", async () => expect((await call("POST", "/auth/verify", { body: { phone: OWNER, code: codes.get(OWNER) } })).status).toBe(401));
  it("locks a code after 5 wrong tries, even for the right code", async () => {
    await call("POST", "/auth/code", { body: { phone: OWNER2 } });
    const right = codes.get(OWNER2)!, wrong = right === "000000" ? "000001" : "000000";
    for (let i = 0; i < 5; i++) expect((await call("POST", "/auth/verify", { body: { phone: OWNER2, code: wrong } })).status).toBe(401);
    expect((await call("POST", "/auth/verify", { body: { phone: OWNER2, code: right } })).status).toBe(401);
  });
  it("limits how many codes one number can request", async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await call("POST", "/auth/code", { body: { phone: "+916000000078" } })).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });
  it("stores neither codes nor tokens in readable form", async () => {
    const dump = JSON.stringify(await db.system(async (tx) => [await tx.query("select * from sessions"), await tx.query("select * from otp_challenges")]));
    expect(dump).not.toContain(tokens[OWNER]); expect(dump).not.toContain(`"${codes.get(OWNER)}"`);
  });
});

describe("who may do what", () => {
  it("refuses every non-public endpoint without a session", async () => {
    for (const r of ROUTES.filter((r) => r.access !== "public")) {
      const path = "/" + r.path.map((p) => (p.startsWith(":") ? ids["demo-biryani"] : p)).join("/");
      expect((await call(r.method, path)).status, `${r.method} ${path}`).toBe(401);
    }
  });
  it("refuses every :tenant endpoint for another client", async () => {
    for (const as of [OWNER, MANAGER]) for (const r of ROUTES.filter((r) => r.path.includes(":tenant"))) {
      const path = "/" + r.path.map((p) => (p.startsWith(":") ? ids["demo-salon"] : p)).join("/");
      expect([403, 404], `${r.method} ${path}`).toContain((await call(r.method, path, { as })).status);
    }
  });
  it("lets shop staff change stock but not prices, clients or staff (OWN-01)", async () => {
    const t = `/tenants/${ids["demo-biryani"]}`;
    const [item] = (await (await call("GET", `${t}/catalog`, { as: OWNER })).json()) as { id: string }[];
    expect((await call("PUT", `${t}/catalog/${item!.id}/stock`, { as: OWNER, body: { inStock: false } })).status).toBe(200);
    expect(((await (await call("GET", "/home", { as: OWNER })).json()) as { outOfStock: number }).outOfStock).toBe(1);
    expect((await call("PATCH", `${t}/catalog/${item!.id}`, { as: SHOP, body: { pricePaise: 1 } })).status).toBe(403);
    expect((await call("GET", `${t}/staff`, { as: SHOP })).status).toBe(403);
    // The owner runs the whole business, but not the agency, nor what is switched on.
    expect((await call("GET", `${t}/staff`, { as: OWNER })).status).toBe(200);
    for (const as of [OWNER, SHOP]) { expect((await call("GET", "/health/tenants", { as })).status).toBe(403); expect((await call("PATCH", t, { as, body: { status: "active", modules: { voice: false } } })).status).toBe(403); }
    expect((await call("PATCH", `${t}/catalog/${item!.id}`, { as: MANAGER, body: { pricePaise: 29900 } })).status).toBe(200);
  });
  it("stops a staff-managing manager from handing out powers", async () => {
    const t = `/tenants/${ids["demo-biryani"]}`;
    const staff = (await (await call("GET", `${t}/staff`, { as: ADMIN })).json()) as { id: string; role: string }[];
    const mgr = staff.find((s) => s.role === "delegated_manager")!.id;
    expect((await call("PATCH", `${t}/staff/${mgr}`, { as: ADMIN, body: { toggles: { can_edit_catalog: true, can_manage_staff: true } } })).status).toBe(200);
    expect((await call("PATCH", `${t}/staff/${mgr}`, { as: MANAGER, body: { toggles: { can_send_broadcast: true } } })).status).toBe(404); // a manager is not shown to another manager for changing
    expect((await call("POST", `${t}/staff`, { as: MANAGER, body: { name: "New Manager", phone: "+916000000041", role: "delegated_manager" } })).status).toBe(403);
    expect((await call("POST", `${t}/staff`, { as: MANAGER, body: { name: "New Staff", phone: "+916000000042", role: "operator" } })).status).toBe(200);
  });
  it("refuses a change sent from another website", async () => {
    expect((await call("POST", "/auth/code", { body: { phone: OWNER2 }, headers: { origin: "https://evil.example" } })).status).toBe(403);
  });
});

describe("agency", () => {
  it("creates a client from a preset, with an owner who can sign in; refuses duplicates", async () => {
    const body = { name: "Test Gym", slug: "test-gym", vertical: "gym", ownerName: "Test Owner", ownerPhone: "60000 00051" };
    const { id } = (await (await call("POST", "/tenants", { as: ADMIN, body })).json()) as { id: string };
    expect(await (await call("GET", `/tenants/${id}`, { as: ADMIN })).json()).toMatchObject({ status: "trial", modules: { ordering: false, chatbot: true } });
    expect((await signIn("+916000000051")).status).toBe(200);
    expect((await call("POST", "/tenants", { as: ADMIN, body: { ...body, ownerPhone: "+916000000052" } })).status).toBe(409);
    const before = await db.system((tx) => tx.query("select 1 from tenants"));
    expect((await call("POST", "/tenants", { as: ADMIN, body: { ...body, slug: "test-gym-2" } })).status).toBe(409); // owner's phone already used
    expect(await db.system((tx) => tx.query("select 1 from tenants"))).toHaveLength(before.length); // nothing half-created
  });
  it("shows health with correct quota levels", async () => {
    const rows = (await (await call("GET", "/health/tenants", { as: ADMIN })).json()) as { slug: string }[];
    const of = (s: string) => rows.find((r) => r.slug === s);
    expect(of("demo-biryani")).toMatchObject({ whatsapp: "connected", quotaPercent: 42, quotaLevel: "ok", leadsToday: 6, failedWebhooks24h: 0 });
    expect(of("demo-salon")).toMatchObject({ quotaLevel: "soft", lastWebhookAt: null });
    expect(of("demo-sweets")).toMatchObject({ whatsapp: "error", quotaLevel: "hard", failedWebhooks24h: 1 });
  });
  it("locks a suspended client out at once and lets it back in", async () => {
    const t = `/tenants/${ids["demo-salon"]}`;
    expect((await call("GET", "/me", { as: OWNER2 })).status).toBe(200);
    await call("PATCH", t, { as: ADMIN, body: { status: "suspended" } });
    expect((await call("GET", "/me", { as: OWNER2 })).status).toBe(401);
    await call("PATCH", t, { as: ADMIN, body: { status: "active" } });
    expect((await call("GET", "/me", { as: OWNER2 })).status).toBe(200);
  });
  it("saves a domain once across clients, and records who changed what", async () => {
    expect((await call("PATCH", `/tenants/${ids["demo-biryani"]}`, { as: ADMIN, body: { customDomain: "Order.Example.in" } })).status).toBe(200);
    expect((await call("PATCH", `/tenants/${ids["demo-salon"]}`, { as: ADMIN, body: { customDomain: "order.example.in" } })).status).toBe(409);
    expect(await db.system((tx) => tx.query("select 1 from audit_log where action = 'tenant.updated' and actor_id is not null"))).not.toHaveLength(0);
  });
  it("refuses push addresses that are not browser push services", async () => {
    const keys = { p256dh: "x", auth: "y" };
    expect((await call("POST", "/push", { as: OWNER, body: { endpoint: "https://internal.example/x", keys } })).status).toBe(400);
    expect((await call("POST", "/push", { as: OWNER, body: { endpoint: "https://fcm.googleapis.com/fcm/send/x", keys } })).status).toBe(200);
  });
});
