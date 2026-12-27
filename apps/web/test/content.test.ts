import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { VERIFY_SQL, migrate, openDb, seedSample, seedShowcase, type Db } from "@accelsmb/db";
import { addDays, istDay, type ContentRow, type ContentView } from "@accelsmb/core";
import { handle } from "@/server/api";
import { practiceLlm, type Llm } from "@/server/llm";

const ADMIN = "+916000000001", OWNER = "+916000000011", MANAGER = "+916000000012", BRANCH = "+916000000013", SALON = "+916000000021";
const holder = globalThis as unknown as { __accelsmbDb: Promise<Db>; __accelsmbLlm?: Llm };
let db: Db, picture = "";
const tokens: Record<string, string> = {}, T: Record<string, string> = {}, soon = addDays(istDay(), 3);
const sql = <R = Record<string, unknown>>(q: string, p: unknown[] = []) => db.system((tx) => tx.query<R>(q, p));
const call = (method: string, path: string, as?: string, body: unknown = {}) => handle(new Request(`http://localhost:3000/api/v1${path}`, { method, headers: { host: "localhost:3000", "content-type": "application/json", ...(as ? { authorization: `Bearer ${tokens[as]}` } : {}) }, ...(method === "GET" ? {} : { body: JSON.stringify(body) }) }));
const ok = async <R = { ok: true }>(r: Promise<Response>): Promise<R> => { const x = await r, b = await x.json(); expect(x.status, JSON.stringify(b)).toBe(200); return b as R; };
const refused = async (r: Promise<Response>, status: number, code?: string) => { const x = await r, b = await x.text(); expect(x.status, b).toBe(status); if (code) expect(b).toContain(`"${code}"`); };
const at = (path = "", t = "biryani") => `/tenants/${T[t]}/content${path}`;
const view = (as: string) => ok<ContentView>(call("GET", at(), as));
const piece = async (as: string, id: string) => (await view(as)).pieces.find((p) => p.id === id)!;
const GOOD = "Chicken Biryani, ₹280. Slow-cooked all day.";
const add = async (over: Record<string, unknown> = {}) => (await ok<{ id: string }>(call("POST", at(), ADMIN, { title: "Test post", kind: "post", channel: "facebook", day: soon, body: GOOD, ...over }))).id;
const sent = async (over = {}) => { const id = await add(over); await ok(call("POST", at(`/${id}/send`), ADMIN)); return id; };
const decide = (as: string, ids: { id: string; version: number }[], approve = true, note = "") => call("POST", at("/decide"), as, { pieces: ids, approve, note });
const read = async (id: string) => { const { version } = await piece(OWNER, id); await ok(call("POST", at(`/${id}/open`), OWNER, { version })); return { id, version }; };
const approved = async (over = {}) => { const id = await sent(over); await ok(decide(OWNER, [await read(id)])); return id; };

beforeAll(async () => {
  const codes = new Map<string, string>();
  vi.spyOn(console, "log").mockImplementation((l: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(l)); if (m) codes.set(m[1]!, m[2]!); });
  db = await openDb(); holder.__accelsmbDb = Promise.resolve(db);
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations")); await seedSample(db); await seedShowcase(db);
  for (const t of await sql<{ id: string; slug: string }>("select id, slug from tenants")) T[t.slug.slice(5)] = t.id;
  for (const p of [ADMIN, OWNER, MANAGER, BRANCH, SALON]) { await call("POST", "/auth/code", undefined, { phone: p }); tokens[p] = (await ok<{ token: string }>(call("POST", "/auth/verify", undefined, { phone: p, code: codes.get(p), client: "mobile" }))).token; }
  picture = (await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#aa3300" } }).png().toBuffer()).toString("base64");
});
afterEach(() => { delete holder.__accelsmbLlm; });
afterAll(() => db.close());

describe("the calendar (ORG-03)", () => {
  it("adds, moves and cancels a piece, and shows what is late for every client", async () => {
    const id = await add({ title: "Move me", body: "" });
    expect(await piece(ADMIN, id)).toMatchObject({ status: "idea", day: soon, channel: "facebook", kind: "post", late: false });
    await ok(call("PATCH", at(`/${id}`), ADMIN, { day: addDays(istDay(), -1), body: GOOD })); expect(await piece(ADMIN, id)).toMatchObject({ status: "draft", late: true });
    expect((await ok<ContentRow[]>(call("GET", "/content", ADMIN))).find((r) => r.id === id)).toMatchObject({ tenantName: "Demo Biryani House", late: true });
    await refused(call("GET", "/content", OWNER), 403);
    await ok(call("POST", at(`/${id}/cancel`), ADMIN)); await refused(call("PATCH", at(`/${id}`), ADMIN, { title: "Again" }), 409, "order_changed"); expect((await ok<ContentRow[]>(call("GET", "/content", ADMIN))).some((r) => r.id === id)).toBe(false);
  });
  it("lets only those who prepare offers plan, and keeps clients apart", async () => {
    for (const p of [OWNER, BRANCH]) await refused(call("POST", at(), p, { title: "Mine", kind: "post", channel: "facebook", day: soon }), 403);
    await refused(call("GET", at(), BRANCH), 403); await refused(call("GET", at(), SALON), 404);
    await refused(call("POST", at(), ADMIN, { title: "No such pair", kind: "post", channel: "whatsapp_status", day: soon }), 400, "invalid");
  });
  it("is refused while a switch is off, and cannot be turned on for a clinic", async () => {
    await refused(call("GET", at("", "salon"), SALON), 409, "switched_off"); await refused(call("POST", at("", "salon"), ADMIN, { title: "Salon", kind: "post", channel: "facebook", day: soon }), 409, "switched_off");
    const flags = async (more: object) => { const [t] = await sql<{ modules: object }>("select modules from tenants where id = $1", [T.biryani]); await ok(call("PATCH", `/tenants/${T.biryani}`, ADMIN, { modules: { ...t!.modules, ...more } })); };
    await flags({ content_google_posts: false }); await refused(call("POST", at(), ADMIN, { title: "Google", kind: "post", channel: "google", day: soon }), 409, "not_set_up"); expect((await view(ADMIN)).choices.map((c) => c.channel)).not.toContain("google"); await flags({ content_google_posts: true });
    await refused(call("PATCH", `/tenants/${T.clinic}`, ADMIN, { modules: { content: true } }), 409, "not_set_up"); expect((await sql<{ on: string | null }>("select modules->>'content' as on from tenants where id = $1", [T.clinic]))[0]!.on).not.toBe("true");
  });
});

describe("drafts (ORG-04)", () => {
  const writer = (value: string, seen: string[] = []): Llm => ({ ...practiceLlm, write: async (system, text) => { seen.push(system, text); return { value, tokensIn: 1000, tokensOut: 200 }; } });
  it("keeps a wrong price, offer or time away from the client", async () => {
    for (const [body, what] of [["Chicken Biryani, ₹199.", "₹199"], ["Chicken Biryani, 50% off!", "50%"], ["Open till 3 am", "3 am"]] as const) {
      const id = await add({ body }); expect((await piece(ADMIN, id)).problems[0]!.found).toBe(what);
      const r = await call("POST", at(`/${id}/send`), ADMIN); expect(r.status).toBe(409); expect(await r.text()).toContain(what);
      const seen = await piece(OWNER, id); expect(seen).toMatchObject({ status: "draft", body: "", notes: "", problems: [] });
    }
  });
  it("asks for words, and for a photo on Instagram", async () => {
    await refused(call("POST", at(`/${await add({ body: "" })}/send`), ADMIN), 409, "not_ready"); await refused(call("POST", at(`/${await add({ channel: "instagram" })}/send`), ADMIN), 409, "not_ready");
  });
  it("is written by hand when there is no AI account", async () => { expect((await view(ADMIN)).canWrite).toBe(false); await refused(call("POST", at(`/${await add()}/write`), ADMIN), 409, "not_set_up"); });
  it("gives the AI only saved details and the notes, and charges the client", async () => {
    const seen: string[] = []; holder.__accelsmbLlm = writer("Chicken Biryani for ₹280, today.", seen);
    const spent = async () => Number((await sql<{ s: string }>("select sum(cost_paise) as s from usage_ledger where tenant_id = $1", [T.biryani]))[0]!.s), before = await spent();
    const id = await add({ body: "", notes: "Mention the winter evening" }); await ok(call("POST", at(`/${id}/write`), ADMIN));
    const p = await piece(ADMIN, id); expect(p).toMatchObject({ status: "draft", body: "Chicken Biryani for ₹280, today.", problems: [] }); expect(p.used.map((u) => u.text).join()).toContain("Chicken Biryani: ₹280");
    expect(seen[1]).toContain("Mention the winter evening"); expect(seen[1]).toContain("Chicken Biryani: ₹280"); expect(seen[1]).not.toContain("+917000000001"); expect(await spent()).toBeGreaterThan(before);
  });
  it("treats what the AI wrote as a draft, even on a piece the client was about to see", async () => {
    const id = await sent(); holder.__accelsmbLlm = writer("Chicken Biryani for ₹99."); await ok(call("POST", at(`/${id}/write`), ADMIN));
    expect(await piece(ADMIN, id)).toMatchObject({ status: "draft", notReady: ["facts"] });
  });
  it("stops when the month's budget is used up", async () => {
    holder.__accelsmbLlm = writer("x"); const id = await add(), [b] = await sql<{ b: string }>("select monthly_budget_paise as b from tenants where id = $1", [T.biryani]);
    await sql("update tenants set monthly_budget_paise = 1 where id = $1", [T.biryani]); expect((await view(ADMIN)).budgetLeft).toBe(false);
    await refused(call("POST", at(`/${id}/write`), ADMIN), 409, "budget_used"); await ok(call("PATCH", at(`/${id}`), ADMIN, { body: "Written by hand." }));
    await sql("update tenants set monthly_budget_paise = $2 where id = $1", [T.biryani, b!.b]);
  });
});

describe("the client's approval (ORG-05)", () => {
  it("belongs to the client: not to the agency, and not to a branch", async () => {
    const id = await sent(), v = [{ id, version: 1 }]; await refused(decide(ADMIN, v), 403); await refused(decide(BRANCH, v), 403);
    const agency = { role: "agency_admin" as const, tenantId: null };
    await expect(db.as(agency, (tx) => tx.query("update content_items set status = 'approved', approved_at = now(), approved_version = version where id = $1", [id]))).rejects.toThrow(/agency cannot approve/);
    await expect(db.as(agency, (tx) => tx.query("insert into content_items (tenant_id,title,kind,channel,day,status,approved_at,approved_version) values ($1,'x','post','facebook','2027-01-01','approved',now(),1)", [T.biryani]))).rejects.toThrow(/agency cannot approve/);
  });
  it("comes after opening, several at once, all or none", async () => {
    const a = await sent({ title: "One" }), b = await sent({ title: "Two" }), one = await read(a);
    await refused(decide(OWNER, [one, { id: b, version: 1 }]), 409, "open_first"); expect((await piece(OWNER, a)).status).toBe("waiting");
    await ok(decide(OWNER, [one, await read(b)])); expect(await piece(ADMIN, a)).toMatchObject({ status: "approved", approvedBy: "Sample Owner One" }); expect((await piece(ADMIN, b)).status).toBe("approved");
    await refused(decide(OWNER, [one]), 409, "order_changed");
  });
  it("is for the exact words, photo, place and day that were read", async () => {
    const id = await sent(), old = await read(id); await ok(call("PATCH", at(`/${id}`), ADMIN, { body: `${GOOD} New words.` }));
    await refused(decide(OWNER, [old]), 409, "order_changed"); await refused(call("POST", at(`/${id}/open`), OWNER, { version: old.version }), 409); await refused(decide(OWNER, [{ id, version: 2 }]), 409, "open_first");
    await ok(decide(OWNER, [await read(id)]));
    for (const change of [{ body: GOOD }, { day: addDays(soon, 1) }, { channel: "google" }]) { await ok(call("PATCH", at(`/${id}`), ADMIN, change)); expect(await piece(ADMIN, id)).toMatchObject({ status: "waiting", approvedAt: null }); await ok(decide(OWNER, [await read(id)])); }
    await ok(call("PUT", at(`/${id}/photo`), ADMIN, { data: picture, alt: "A pot of biryani" })); expect((await piece(ADMIN, id)).status).toBe("waiting");
    await ok(decide(OWNER, [await read(id)])); await ok(call("PATCH", at(`/${id}`), ADMIN, { title: "Only our own name for it" })); expect((await piece(ADMIN, id)).status).toBe("approved");
    await ok(call("PATCH", at(`/${id}`), ADMIN, { body: "Chicken Biryani ₹1" })); expect((await piece(ADMIN, id)).status).toBe("draft");
  });
  it("can be a no with a reason, and the corrected piece can be sent again", async () => {
    const id = await sent(); await ok(decide(OWNER, [await read(id)], false, "Say it is spicy")); expect(await piece(ADMIN, id)).toMatchObject({ status: "declined", decisionNote: "Say it is spicy" });
    await ok(call("PATCH", at(`/${id}`), ADMIN, { body: `${GOOD} Spicy.` })); await ok(call("POST", at(`/${id}/send`), ADMIN)); expect((await piece(OWNER, id)).status).toBe("waiting");
  });
  it("is refused when a saved price changed after the piece was sent", async () => {
    const id = await sent(), v = await read(id), price = (p: number) => sql("update catalog_items set price_paise = $2 where tenant_id = $1 and name = 'Chicken Biryani'", [T.biryani, p]);
    await price(29000); await refused(decide(OWNER, [v]), 409, "not_ready"); await price(28000); await ok(decide(OWNER, [v]));
  });
  it("is enforced by the database itself", async () => {
    const id = await sent();
    await expect(sql("update content_items set status = 'published', posted_at = now() where id = $1", [id])).rejects.toThrow(/content_needs_approval/);
    const done = await approved(); await expect(sql("update content_items set body = 'Other words' where id = $1", [done])).rejects.toThrow(/content_needs_approval/);
  });
});

describe("the ready-to-post pack (ORG-06)", () => {
  it("gives the photo as a JPEG of a suitable size, only to this client's people", async () => {
    const id = await add({ channel: "instagram" }); await ok(call("PUT", at(`/${id}/photo`), ADMIN, { data: picture, alt: "Biryani" }));
    await refused(call("GET", at(`/${id}/photo`), OWNER), 404); await ok(call("POST", at(`/${id}/send`), ADMIN));
    const r = await call("GET", `${at(`/${id}/photo`)}?download`, OWNER); expect(r.headers.get("content-type")).toBe("image/jpeg"); expect(r.headers.get("content-disposition")).toContain("test-post.jpg");
    const m = await sharp(Buffer.from(await r.arrayBuffer())).metadata(); expect([m.format, m.width, m.height]).toEqual(["jpeg", 1080, 720]);
    await refused(call("GET", at(`/${id}/photo`), SALON), 404); await refused(call("PUT", at(`/${id}/photo`), ADMIN, { data: "aGVsbG8=", alt: "Not one" }), 400, "invalid");
  });
  it("takes a photo from the client's website, but never from another client's", async () => {
    const { id: media } = await ok<{ id: string }>(call("POST", `/tenants/${T.biryani}/media`, ADMIN, { kind: "gallery", alt: "Our kitchen", data: picture })), other = await ok<{ id: string }>(call("POST", `/tenants/${T.salon}/media`, ADMIN, { kind: "gallery", alt: "Chairs", data: picture }));
    const id = await add(); expect((await view(ADMIN)).photos.map((p) => p.id)).toContain(media);
    await ok(call("PUT", at(`/${id}/photo`), ADMIN, { mediaId: media })); expect((await piece(ADMIN, id)).photo!.alt).toBe("Our kitchen"); await refused(call("PUT", at(`/${id}/photo`), ADMIN, { mediaId: other.id }), 404);
  });
  it("is marked as posted by a person, only after approval", async () => {
    const waiting = await sent(); await refused(call("POST", at(`/${waiting}/posted`), ADMIN, {}), 409);
    const id = await approved(); await refused(call("POST", at(`/${id}/posted`), ADMIN, { url: "javascript:alert(1)" }), 400);
    await ok(call("POST", at(`/${id}/posted`), ADMIN, { url: "https://www.facebook.com/sample/posts/1" })); const p = await piece(OWNER, id); expect(p).toMatchObject({ status: "published", postedUrl: "https://www.facebook.com/sample/posts/1" }); expect(p.postedAt).toBeTruthy();
    await refused(call("PATCH", at(`/${id}`), ADMIN, { body: "Later change" }), 409);
  });
});
it("every table keeps its access rule", async () => { expect((await sql<{ name: string; result: string }>(VERIFY_SQL)).filter((r) => r.result !== "ok")).toEqual([]); });
