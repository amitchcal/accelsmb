import { createHmac } from "node:crypto";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { migrate, openDb, seedSample, type Db } from "@accelsmb/db";
import type { OrderDetail, OrderSummary, Outlet, PayWith, Quote, RiderJob, TrackedOrder } from "@accelsmb/core";
import { handle } from "@/server/api";
import { runJobs } from "@/server/jobs";
import { seal, unseal } from "@/server/secrets";

const ADMIN = "+916000000001", OWNER = "+916000000011", BRANCH = "+916000000013", OTHER = "+916000000021", NUMBER = "100000000000001", VOICE = "+918000000001";
const NEAR_MAIN = { lat: 22.56, lng: 88.36 }, NEAR_BRANCH = { lat: 22.59, lng: 88.42 }, FAR = { lat: 23.2, lng: 88.36 };
let db: Db, site: string, salon: string, main: string, branch: string, n = 0;
const item: Record<string, string> = {}, tokens: Record<string, string> = {};
const sql = <T = Record<string, unknown>>(q: string, p: unknown[] = []) => db.system((tx) => tx.query<T>(q, p));
function call(method: string, path: string, opts: { as?: string; body?: unknown; raw?: string; headers?: Record<string, string> } = {}) {
  return handle(new Request(`http://localhost:3000/api/v1${path}`, {
    method, headers: { host: "localhost:3000", "content-type": "application/json", ...(opts.as ? { authorization: `Bearer ${tokens[opts.as]}` } : {}), ...opts.headers },
    ...(method === "GET" ? {} : { body: opts.raw ?? JSON.stringify(opts.body ?? {}) }),
  }));
}
const ok = async <T>(r: Promise<Response>): Promise<T> => { const x = await r, b = await x.json(); expect(x.status, JSON.stringify(b)).toBe(200); return b as T; };
const refused = async (r: Promise<Response>, status: number, code?: string) => { const x = await r, b = (await x.json()) as { error?: { code?: string } }; expect(x.status, JSON.stringify(b)).toBe(status); if (code) expect(JSON.stringify(b)).toContain(code); };
const phone = () => `+9198300${String(++n).padStart(5, "0")}`;
const basket = (over: object = {}) => ({ items: [{ id: item["Mutton Biryani"], qty: 2 }], fulfilment: "delivery", place: NEAR_MAIN, ...over });
const quote = (over: object = {}) => ok<Quote>(call("POST", `/site/${site}/quote`, { body: basket(over) }));
async function body(over: Record<string, unknown> = {}) {
  const { items, fulfilment, place, outletId } = { ...basket(), outletId: null, ...over } as Record<string, unknown>;
  const q = await quote({ items, fulfilment, place, outletId });
  return { ...basket(), name: "Asha", phone: phone(), address: "5 Sample Lane", payment: "prepaid", key: `key_${String(++n).padStart(20, "0")}`, expectedTotalPaise: q.totalPaise, ...over };
}
const place = async (over: Record<string, unknown> = {}) => ok<{ token: string; pay: PayWith | null }>(call("POST", `/site/${site}/orders`, { body: await body(over) }));
const visit = (path: string, token: string, more: object = {}) => call("POST", `/site/${site}/orders/${path}`, { body: { token, ...more } });
const idOf = async (token: string) => (await sql<{ id: string }>("select id from orders where token = $1", [token]))[0]!.id;
const open = (id: string, as = OWNER) => ok<OrderDetail>(call("GET", `/tenants/${site}/orders/${id}`, { as }));
const move = async (id: string, to: string, as = OWNER, more: object = {}) => call("POST", `/tenants/${site}/orders/${id}/move`, { as, body: { to, version: (await open(id)).version, ...more } });
const paid = async (over: Record<string, unknown> = {}) => { const { token } = await place(over); await ok(visit("practice-pay", token)); return { token, id: await idOf(token) }; };
/** Takes a paid order as far as a rider being given it. */
async function withRider(over: Record<string, unknown> = {}) {
  const o = await paid(over);
  for (const to of ["ACCEPTED", "PACKING", "READY_FOR_DISPATCH"]) await ok(move(o.id, to));
  const [r] = await ok<{ id: string }[]>(call("GET", `/tenants/${site}/riders`, { as: OWNER }));
  const d = await ok<OrderDetail>(call("POST", `/tenants/${site}/orders/${o.id}/assign`, { as: OWNER, body: { riderId: r!.id } }));
  return { ...o, rider: d.delivery!.link!.split("/dispatch/")[1]! };
}
const rider = (path: string, token: string, more: object = {}) => call("POST", `/rider/${path}`, { body: { token, ...more } });
const templates = async (id: string, name: string) => (await sql("select 1 from messages m join conversations c on c.id = m.conversation_id join orders o on o.lead_id = c.lead_id where o.id = $1 and m.template->>'name' = $2", [id, name])).length;

beforeAll(async () => {
  Object.assign(process.env, { META_APP_SECRET: "test-app-secret", VOICE_WEBHOOK_SECRET: "voice-secret" });
  const codes = new Map<string, string>();
  vi.spyOn(console, "log").mockImplementation((l: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(l)); if (m) codes.set(m[1]!, m[2]!); });
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = await openDb(); (globalThis as unknown as { __accelsmbDb: Promise<Db> }).__accelsmbDb = Promise.resolve(db);
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations")); await seedSample(db);
  site = (await sql<{ id: string }>("select id from tenants where slug = 'demo-biryani'"))[0]!.id; salon = (await sql<{ id: string }>("select id from tenants where slug = 'demo-salon'"))[0]!.id;
  // No opening hours means the time of day the tests run at does not matter.
  await sql("update tenants set profile = profile - 'hours'");
  for (const i of await sql<{ id: string; name: string }>("select id, name from catalog_items")) item[i.name] = i.id;
  for (const p of [ADMIN, OWNER, BRANCH, OTHER]) { await call("POST", "/auth/code", { body: { phone: p } }); tokens[p] = (await ok<{ token: string }>(call("POST", "/auth/verify", { body: { phone: p, code: codes.get(p), client: "mobile" } }))).token; }
  await ok(call("PATCH", `/tenants/${site}`, { as: ADMIN, body: { whatsappPhoneNumberId: NUMBER, voiceNumber: VOICE } }));
  const outlets = await ok<Outlet[]>(call("GET", `/tenants/${site}/outlets`, { as: OWNER }));
  main = outlets.find((o) => o.isHq)!.id; branch = outlets.find((o) => !o.isHq)!.id;
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => db.close());

describe("price and outlet (FC-02, FC-03)", () => {
  it("sends each place to its nearest outlet, with a fee by distance", async () => {
    const a = await quote(), b = await quote({ place: NEAR_BRANCH });
    expect(a.outlet!.id).toBe(main); expect(b.outlet!.id).toBe(branch); expect(a.problem).toBeNull();
    expect(a.subtotalPaise).toBe(76_000); expect(a.feePaise).toBeGreaterThan(2000); expect(a.totalPaise).toBe(a.subtotalPaise + a.feePaise);
  });
  it("refuses a place too far away", async () => {
    expect((await quote({ place: FAR })).problem).toBe("too_far");
    await refused(call("POST", `/site/${site}/orders`, { body: await body({ place: FAR }) }), 409, "too_far");
  });
  it("ignores any price the browser makes up", async () => {
    await refused(call("POST", `/site/${site}/orders`, { body: { ...(await body()), expectedTotalPaise: 100 } }), 409, "price_changed");
  });
  it("another client's item cannot be ordered", async () => expect((await quote({ items: [{ id: item["Haircut"], qty: 1 }] })).unavailable).toEqual([item["Haircut"]]));
  it("a client without ordering has no order page", async () => refused(call("POST", `/site/${salon}/quote`, { body: basket() }), 409, "switched_off"));
});

describe("stock at each outlet (FC-04)", () => {
  it("one switch stops the item at that outlet at once, and only there", async () => {
    await ok(call("PUT", `/tenants/${site}/outlets/${branch}/stock/${item["Firni"]}`, { as: BRANCH, body: { inStock: false } }));
    const f = { items: [{ id: item["Firni"], qty: 1 }] };
    expect((await quote({ ...f, place: NEAR_BRANCH })).problem).toBe("unavailable"); expect((await quote(f)).problem).toBeNull();
    await refused(call("POST", `/site/${site}/orders`, { body: await body({ ...f, place: NEAR_BRANCH }) }), 409, "unavailable");
    await ok(call("PUT", `/tenants/${site}/outlets/${branch}/stock/${item["Firni"]}`, { as: BRANCH, body: { inStock: true } }));
  });
  it("outlet staff cannot switch another outlet's stock", async () => refused(call("PUT", `/tenants/${site}/outlets/${main}/stock/${item["Firni"]}`, { as: BRANCH, body: { inStock: false } }), 404));
  it("a paused outlet takes no orders", async () => {
    await ok(call("PUT", `/tenants/${site}/outlets/${branch}/accepting`, { as: BRANCH, body: { accepting: false } }));
    expect((await quote({ place: NEAR_BRANCH })).outlet?.id).not.toBe(branch);
    await ok(call("PUT", `/tenants/${site}/outlets/${branch}/accepting`, { as: BRANCH, body: { accepting: true } }));
  });
});

describe("who sees which orders (FC-01)", () => {
  it("a branch sees its own orders; head office sees all; another client sees none", async () => {
    const a = await paid(), b = await paid({ place: NEAR_BRANCH });
    const ids = async (as: string) => (await ok<OrderSummary[]>(call("GET", `/tenants/${site}/orders`, { as }))).map((o) => o.id);
    expect(await ids(OWNER)).toEqual(expect.arrayContaining([a.id, b.id]));
    const mine = await ids(BRANCH); expect(mine).toContain(b.id); expect(mine).not.toContain(a.id);
    await refused(call("GET", `/tenants/${site}/orders/${a.id}`, { as: BRANCH }), 404);
    await refused(call("POST", `/tenants/${site}/orders/${a.id}/move`, { as: BRANCH, body: { to: "ACCEPTED", version: 2 } }), 404);
    expect((await call("GET", `/tenants/${site}/orders`, { as: OTHER })).status).toBeGreaterThanOrEqual(403);
    expect((await call("GET", `/tenants/${site}/orders`)).status).toBe(401);
  });
  it("only the agency adds outlets and changes payment settings", async () => {
    await refused(call("POST", `/tenants/${site}/outlets`, { as: OWNER, body: { name: "New one" } }), 403);
    await refused(call("PUT", `/tenants/${site}/payment-keys`, { as: OWNER, body: { keyId: "rzp_test_abcdefgh1234", keySecret: "0123456789", webhookSecret: "0123456789" } }), 403);
  });
});

describe("placing an order (FC-02, FC-06)", () => {
  it("a double tap makes one order", async () => {
    const b = await body(), [x, y] = await Promise.all([1, 2].map(() => ok<{ token: string }>(call("POST", `/site/${site}/orders`, { body: b }))));
    expect(x!.token).toBe(y!.token); expect(await sql("select 1 from orders where request_key = $1", [b.key])).toHaveLength(1);
  });
  it("an unpaid order never reaches the outlet", async () => {
    const { token } = await place(), id = await idOf(token);
    expect((await ok<OrderSummary[]>(call("GET", `/tenants/${site}/orders`, { as: OWNER }))).some((o) => o.id === id)).toBe(false);
    await refused(call("POST", `/tenants/${site}/orders/${id}/move`, { as: OWNER, body: { to: "ACKNOWLEDGED", version: 1 } }), 409);
  });
  it("two people pressing at once: one wins, the other is told", async () => {
    const o = await paid(), { version } = await open(o.id);
    const r = await Promise.all(["ACCEPTED", "ACCEPTED"].map((to) => call("POST", `/tenants/${site}/orders/${o.id}/move`, { as: OWNER, body: { to, version } })));
    expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
  });
  it("a press made on an out-of-date screen is refused, even when the step itself is allowed", async () => {
    const o = await paid(), { version } = await open(o.id); await ok(move(o.id, "ACCEPTED"));
    await refused(call("POST", `/tenants/${site}/orders/${o.id}/move`, { as: OWNER, body: { to: "CANCELLED", version, reason: "Out of stock" } }), 409, "order_changed");
    expect((await open(o.id)).status).toBe("ACCEPTED");
  });
  it("cannot skip steps, or be refused without a reason", async () => {
    const o = await paid();
    await refused(move(o.id, "DELIVERED"), 409); await refused(move(o.id, "REJECTED"), 400);
  });
  it("tells the customer once when the outlet accepts, with a promised time", async () => {
    const o = await paid(); await ok(move(o.id, "ACCEPTED")); await runJobs(); await runJobs();
    expect(await templates(o.id, "accelsmb_order_accepted")).toBe(1);
    expect(new Date((await ok<TrackedOrder>(visit("track", o.token))).etaAt!).getTime()).toBeGreaterThan(Date.now());
  });
  it("the order page opens only with its private key, on its own client's site", async () => {
    const o = await paid();
    await refused(visit("track", "A".repeat(24)), 404); await refused(call("POST", `/site/${salon}/orders/track`, { body: { token: o.token } }), 404);
  });
  it("a pickup order is handed over at the counter", async () => {
    const o = await paid({ fulfilment: "pickup", place: null, outletId: main, address: "" });
    for (const to of ["ACCEPTED", "PACKING", "READY_FOR_DISPATCH", "DELIVERED"]) await ok(move(o.id, to));
    expect((await open(o.id)).feePaise).toBe(0);
  });
  it("news that could not be sent at once goes out with the timed work", async () => {
    const o = await paid();
    await sql("update order_events set published_at = null where order_id = $1 and event_type = 'order.ACKNOWLEDGED'", [o.id]);
    expect((await runJobs()).news).toBeGreaterThan(0);
    expect(await sql("select 1 from order_events where order_id = $1 and published_at is null", [o.id])).toHaveLength(0);
  });
});

describe("cash orders and fake-order guard (FC-05)", () => {
  const cash = async () => { const p = phone(), { token } = await place({ payment: "cod", phone: p }), id = await idOf(token); return { p, token, id, code: (await sql<{ c: string }>("select confirm_code as c from orders where id = $1", [id]))[0]!.c }; };
  it("waits for the customer, and the code is never shown on the order page", async () => {
    const o = await cash(), t = await visit("track", o.token), text = await t.text();
    expect(JSON.parse(text).status).toBe("COD_CONFIRM"); expect(text).not.toContain(o.code);
    expect(await templates(o.id, "accelsmb_cod_confirm")).toBe(1);
    await refused(visit("confirm", o.token, { code: "B".repeat(24) }), 404);
    expect((await ok<TrackedOrder>(visit("confirm", o.token, { code: o.code }))).status).toBe("ACKNOWLEDGED");
    expect((await ok<TrackedOrder>(visit("confirm", o.token, { code: o.code }))).status).toBe("ACKNOWLEDGED");
  });
  it("a WhatsApp YES from that number confirms it; from another number does nothing", async () => {
    const o = await cash();
    const yes = (from: string) => {
      const raw = JSON.stringify({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: NUMBER }, messages: [{ id: `wamid.o${++n}`, from: from.slice(1), type: "text", text: { body: "Yes" } }] } }] }] });
      return ok(call("POST", "/webhooks/whatsapp", { raw, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "test-app-secret").update(raw).digest("hex")}` } }));
    };
    await yes(phone()); expect((await open(o.id)).status).toBe("COD_CONFIRM");
    await yes(o.p); expect((await open(o.id)).status).toBe("ACKNOWLEDGED");
  });
  it("lapses after 30 minutes without an answer", async () => {
    const o = await cash();
    await sql("update orders set created_at = now() - interval '31 minutes' where id = $1", [o.id]); await runJobs();
    expect((await open(o.id)).status).toBe("CANCELLED");
  });
  it("stops one number making many unconfirmed orders", async () => {
    const p = phone(); for (let i = 0; i < 5; i++) await place({ payment: "cod", phone: p });
    await refused(call("POST", `/site/${site}/orders`, { body: await body({ payment: "cod", phone: p }) }), 429);
  });
  it("is not offered above the limit", async () => {
    const big = { items: [{ id: item["Mutton Biryani"], qty: 6 }] };
    expect((await quote(big)).cod).toBe(false); await refused(call("POST", `/site/${site}/orders`, { body: await body({ ...big, payment: "cod" }) }), 409, "payment_choice");
  });
});

describe("the outlet's alarm (FC-06)", () => {
  it("rings again every 3 minutes until somebody accepts", async () => {
    const o = await paid(), later = (min: number) => new Date(Date.now() + min * 60_000), rung = async (at: Date) => { await runJobs(at); return (await sql<{ a: Date }>("select alerted_at as a from orders where id = $1", [o.id]))[0]!.a.getTime() === at.getTime(); };
    expect(await rung(later(1))).toBe(false); expect(await rung(later(4))).toBe(true); expect(await rung(later(5))).toBe(false); expect(await rung(later(8))).toBe(true);
    await ok(move(o.id, "ACCEPTED")); expect(await rung(later(12))).toBe(false);
  });
});

describe("the rider's page (FC-07)", () => {
  const codeOf = async (id: string) => (await sql<{ code: string }>("select code from fulfillments where order_id = $1 and status in ('assigned','started')", [id]))[0]!.code;
  it("delivers with the customer's code, and the link then forgets the customer", async () => {
    const o = await withRider();
    const job = await ok<RiderJob>(rider("job", o.rider)); expect(job.address).toBe("5 Sample Lane"); expect(JSON.stringify(job)).not.toContain(await codeOf(o.id));
    expect((await ok<TrackedOrder>(visit("track", o.token))).rider).toBeNull();
    await refused(rider("deliver", o.rider, { code: await codeOf(o.id) }), 409);
    await ok(rider("start", o.rider)); await ok(rider("place", o.rider, { lat: 22.555, lng: 88.355 }));
    const seen = await ok<TrackedOrder>(visit("track", o.token)); expect(seen.rider!.place).toEqual({ lat: 22.555, lng: 88.355 }); expect(seen.rider!.code).toBe(await codeOf(o.id));
    const done = await ok<RiderJob>(rider("deliver", o.rider, { code: seen.rider!.code })); expect(done.status).toBe("delivered"); expect(done.phone).toBe(""); expect(done.address).toBe("");
    expect((await sql<{ lat: number | null }>("select lat from fulfillments where order_id = $1", [o.id]))[0]!.lat).toBeNull();
    expect((await open(o.id)).status).toBe("DELIVERED");
  });
  it("locks after 5 wrong codes, and a photo still works", async () => {
    const o = await withRider(); await ok(rider("start", o.rider));
    const right = await codeOf(o.id), wrong = right === "0000" ? "0001" : "0000";
    for (let i = 0; i < 5; i++) await refused(rider("deliver", o.rider, { code: wrong }), 409, "wrong_code");
    await refused(rider("deliver", o.rider, { code: right }), 409, "code_locked");
    await refused(rider("deliver", o.rider, { photo: Buffer.from("not a picture").toString("base64") }), 400);
    const { default: sharp } = await import("sharp"), png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#888" } }).png().toBuffer();
    await ok(rider("deliver", o.rider, { photo: png.toString("base64") }));
    expect((await call("GET", `/tenants/${site}/orders/${o.id}/photo`, { as: OWNER })).headers.get("content-type")).toBe("image/webp");
    expect((await call("GET", `/tenants/${site}/orders/${o.id}/photo`, { as: BRANCH })).status).toBe(404);
  });
  it("a replaced rider's link stops working", async () => {
    const o = await withRider(), [r] = await ok<{ id: string }[]>(call("GET", `/tenants/${site}/riders`, { as: OWNER }));
    await ok(call("POST", `/tenants/${site}/orders/${o.id}/assign`, { as: OWNER, body: { riderId: r!.id } }));
    expect((await ok<RiderJob>(rider("job", o.rider))).phone).toBe(""); await ok(rider("start", o.rider));
    expect((await open(o.id)).status).toBe("DISPATCHED");
  });
});

describe("orders from WhatsApp and calls (FC-02)", () => {
  it("a caller's basket becomes a link, and unclear names are read back", async () => {
    const send = (secret: string) => call("POST", "/webhooks/voice/order", { headers: { "x-accelsmb-secret": secret }, body: { to: VOICE, from: phone(), items: [{ name: "mutton biryani", qty: 2 }, { name: "biryani", qty: 1 }, { name: "pizza", qty: 1 }] } });
    expect((await send("wrong")).status).toBe(403);
    expect(await ok(send("voice-secret"))).toEqual({ linkSent: true, notFound: ["biryani", "pizza"] });
  });
});

// Last, because once real keys are saved the practice payment page disappears.
describe("Razorpay (FC-05, PAY-01)", () => {
  const KEY = "rzp_test_abcdefgh1234", SECRET = "test-key-secret", HOOK = "test-hook-secret";
  let refunds: { path: string; key: string | null; body: unknown }[] = [], captured: { id: string; amount: number; order_id: string } | null = null, seq = 0, refundAnswer: () => Response;
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const razorpay = () => vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = url.replace("https://api.razorpay.com/v1", ""); expect(new Headers(init.headers).get("authorization")).toBe(`Basic ${Buffer.from(`${KEY}:${SECRET}`).toString("base64")}`);
    if (path === "/orders") return json({ id: `order_T${++seq}` });
    if (/^\/orders\/.*\/payments$/.test(path)) return json({ items: captured && path.includes(captured.order_id) ? [{ ...captured, status: "captured" }] : [] });
    if (path.endsWith("/refund")) { refunds.push({ path, key: new Headers(init.headers).get("x-refund-idempotency"), body: JSON.parse(String(init.body)) }); return refundAnswer(); }
    if (path.startsWith("/payments/")) return captured ? json({ ...captured, status: "captured" }) : json({}, 404);
    return json({}, 404);
  });
  const hook = (event: object, secret = HOOK, to = site) => { const raw = JSON.stringify(event); return call("POST", `/webhooks/razorpay/${to}`, { raw, headers: { "x-razorpay-signature": createHmac("sha256", secret).update(raw).digest("hex"), "x-razorpay-event-id": `evt_${++n}` } }); };
  const capture = (ref: string, amount: number, id: string) => ({ event: "payment.captured", payload: { payment: { entity: { id, order_id: ref, amount, status: "captured" } } } });
  async function ordered(over: Record<string, unknown> = {}) { const { token, pay } = await place(over); expect(pay!.provider).toBe("razorpay"); return { token, id: await idOf(token), pay: pay as Extract<PayWith, { provider: "razorpay" }>, payment: `pay_T${String(++n).padStart(10, "0")}` }; }
  const status = async (id: string) => (await open(id)).status;

  beforeAll(() => ok(call("PUT", `/tenants/${site}/payment-keys`, { as: ADMIN, body: { keyId: KEY, keySecret: SECRET, webhookSecret: HOOK } })));
  const fresh = () => { refunds = []; captured = null; refundAnswer = () => json({ id: `rfnd_T${++seq}`, status: "processed" }); razorpay(); };

  it("keeps the client's keys encrypted, and tied to that client", async () => {
    const row = JSON.stringify(await sql("select * from tenant_secrets")); expect(row).not.toContain(SECRET); expect(row).not.toContain(HOOK);
    expect(() => unseal(seal("x", site), salon)).toThrow();
  });
  it("the practice payment page is gone, even for an order begun with it", async () => {
    fresh(); const o = await ordered(); await sql("update payments set provider = 'practice' where order_id = $1", [o.id]);
    await refused(visit("practice-pay", o.token), 404); expect(await status(o.id)).toBe("PLACED");
  });
  it("a signed payment event rings the outlet; a forged one, or one for another client, does not", async () => {
    fresh(); const o = await ordered(), e = capture(o.pay.orderId, o.pay.amountPaise, o.payment);
    expect((await hook(e, "wrong")).status).toBe(403); expect((await hook(e, HOOK, salon)).status).toBe(403); expect(await status(o.id)).toBe("PLACED");
    await ok(hook(e)); await ok(hook(e)); expect(await status(o.id)).toBe("ACKNOWLEDGED");
    expect(await sql("select 1 from order_events where order_id = $1 and event_type = 'order.ACKNOWLEDGED'", [o.id])).toHaveLength(1);
  });
  it("ten copies of one event at the same moment count once", async () => {
    fresh(); const o = await ordered(), e = capture(o.pay.orderId, o.pay.amountPaise, o.payment);
    await Promise.all(Array.from({ length: 10 }, () => ok(hook(e))));
    expect(await sql("select 1 from order_events where order_id = $1 and event_type = 'order.ACKNOWLEDGED'", [o.id])).toHaveLength(1); expect(refunds).toHaveLength(0);
  });
  it("a payment of the wrong amount is not accepted", async () => { fresh(); const o = await ordered(); await ok(hook(capture(o.pay.orderId, 100, o.payment))); expect(await status(o.id)).toBe("PLACED"); });
  it("checks the browser's proof, then asks Razorpay", async () => {
    fresh(); const o = await ordered(), sign = (s: string) => createHmac("sha256", s).update(`${o.pay.orderId}|${o.payment}`).digest("hex"), send = (signature: string) => visit("paid", o.token, { orderId: o.pay.orderId, paymentId: o.payment, signature });
    await refused(send(sign("wrong")), 403);
    await ok(send(sign(SECRET))); expect(await status(o.id)).toBe("PLACED"); // signed, but Razorpay has not collected it
    captured = { id: o.payment, amount: o.pay.amountPaise, order_id: o.pay.orderId };
    expect((await ok<TrackedOrder>(send(sign(SECRET)))).status).toBe("ACKNOWLEDGED");
  });
  it("finds a payment whose event was lost, before treating the order as abandoned", async () => {
    fresh(); const o = await ordered(); captured = { id: o.payment, amount: o.pay.amountPaise, order_id: o.pay.orderId };
    await sql("update orders set created_at = now() - interval '40 minutes' where id = $1", [o.id]); await sql("update payments set created_at = now() - interval '40 minutes' where order_id = $1", [o.id]);
    await runJobs(); expect(await status(o.id)).toBe("ACKNOWLEDGED");
  });
  it("trying again uses the same payment order", async () => { fresh(); const o = await ordered(); expect(await ok(visit("pay", o.token))).toMatchObject({ orderId: o.pay.orderId }); });
  it("returns the full amount once when a paid order is refused", async () => {
    fresh(); const o = await ordered(); await ok(hook(capture(o.pay.orderId, o.pay.amountPaise, o.payment)));
    await ok(move(o.id, "REJECTED", OWNER, { reason: "Kitchen closed early" })); await runJobs();
    expect(refunds).toHaveLength(1); expect(refunds[0]).toMatchObject({ path: `/payments/${o.payment}/refund`, body: { amount: o.pay.amountPaise } }); expect(refunds[0]!.key).toMatch(/^[\w-]{10,}$/);
    expect((await open(o.id)).refund).toBe("done"); expect((await open(o.id)).paymentStatus).toBe("refunded");
  });
  it("money that arrives after cancelling goes straight back", async () => {
    fresh(); const o = await ordered(); await ok(visit("cancel", o.token)); await ok(hook(capture(o.pay.orderId, o.pay.amountPaise, o.payment)));
    expect(await status(o.id)).toBe("CANCELLED"); expect(refunds).toHaveLength(1);
  });
  it("a refund that got no answer is asked again with the same key", async () => {
    fresh(); refundAnswer = () => { throw new Error("no answer"); };
    const o = await ordered(); await ok(hook(capture(o.pay.orderId, o.pay.amountPaise, o.payment))); await ok(visit("cancel", o.token));
    expect((await open(o.id)).refund).toBe("due"); refundAnswer = () => json({ id: "rfnd_later", status: "processed" }); await runJobs();
    expect(new Set(refunds.map((r) => r.key)).size).toBe(1); expect(refunds.length).toBeGreaterThan(1); expect((await open(o.id)).refund).toBe("done");
  });
  it("a refused refund is shown to the business, not hidden", async () => {
    fresh(); refundAnswer = () => json({ error: { description: "Not enough balance" } }, 400);
    const o = await ordered(); await ok(hook(capture(o.pay.orderId, o.pay.amountPaise, o.payment))); await ok(visit("cancel", o.token));
    expect((await open(o.id)).refund).toBe("failed");
  });
});
