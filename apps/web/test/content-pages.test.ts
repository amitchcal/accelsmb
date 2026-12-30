import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { VERIFY_SQL, migrate, openDb, seedSample, seedShowcase, type Db } from "@accelsmb/db";
import { addDays, istDay, type ContentView, type ReportData, type SourceRow } from "@accelsmb/core";
import { handle } from "@/server/api";
import { reportData } from "@/server/insights";
import { livePages } from "@/server/pages";
import { askForPhotos } from "@/server/photos";
import { getSite } from "@/server/site";
import { follow } from "@/server/sources";
import { articleData, llmsText, sitemap } from "@/server/storefront";
import { bot } from "@/server/usage";

vi.mock("server-only", () => ({})); // the pages of the website may only be drawn on the server; this test is one
const ADMIN = "+916000000001", OWNER = "+916000000011", BRANCH = "+916000000013", SALON = "+916000000021";
let db: Db, picture = "", n = 0, HOME = { lat: 0, lng: 0 };
const tokens: Record<string, string> = {}, T: Record<string, string> = {}, soon = addDays(istDay(), 3), URL_ = "https://biryani.example.com";
const sql = <R = Record<string, unknown>>(q: string, p: unknown[] = []) => db.system((tx) => tx.query<R>(q, p));
const call = (method: string, path: string, as?: string, body: unknown = {}, cookie = "") => handle(new Request(`http://localhost:3000/api/v1${path}`, { method, headers: { host: "localhost:3000", "content-type": "application/json", ...(cookie ? { cookie } : {}), ...(as ? { authorization: `Bearer ${tokens[as]}` } : {}) }, ...(method === "GET" ? {} : { body: JSON.stringify(body) }) }));
const ok = async <R = { ok: true }>(r: Promise<Response>): Promise<R> => { const x = await r, b = await x.json(); expect(x.status, JSON.stringify(b)).toBe(200); return b as R; };
const refused = async (r: Promise<Response>, status: number, code?: string) => { const x = await r, b = await x.text(); expect(x.status, b).toBe(status); if (code) expect(b).toContain(`"${code}"`); };
const at = (path = "", t = "biryani") => `/tenants/${T[t]}/content${path}`;
const view = (as: string) => ok<ContentView>(call("GET", at(), as));
const piece = async (as: string, id: string) => (await view(as)).pieces.find((p) => p.id === id)!;
const site = async () => (await getSite("demo-biryani"))!;
const WORDS = "How long does it take?\n\n## Our way\n\nWe cook in sealed pots, in small batches. Chicken Biryani is ₹280.\n\n- Raita\n- Salad";
const plan = async (over: Record<string, unknown> = {}) => (await ok<{ id: string }>(call("POST", at(), ADMIN, { title: `How we cook biryani ${++n}`, kind: "article", channel: "website", day: soon, body: WORDS, ...over }))).id;
const article = async (over: Record<string, unknown> = {}) => { const id = await plan(over); await ok(call("PATCH", at(`/${id}`), ADMIN, { description: "Why our biryani is cooked slowly in sealed pots." })); await ok(call("PUT", at(`/${id}/photo`), ADMIN, { data: picture, alt: "A sealed pot" })); return id; };
const approve = async (id: string) => { await ok(call("POST", at(`/${id}/send`), ADMIN)); const { version } = await piece(OWNER, id); await ok(call("POST", at(`/${id}/open`), OWNER, { version })); await ok(call("POST", at("/decide"), OWNER, { pieces: [{ id, version }], approve: true })); };
const publish = async (id: string) => { await approve(id); await ok(call("POST", at(`/${id}/publish`), ADMIN)); return (await piece(ADMIN, id)).page!.slug; };
const AREA = { name: "Lake Side", facts: ["Our rider meets you at the lake gate, because cars cannot enter the lane", "Orders for the Sunday lake fair close at noon", "The temple steps are a good place to wait for your order"] };
const areaPage = async (area: object = {}, body = "People by the lake often order for the evening. We pack each pot so that it stays warm on the walk along the water.") => { const id = await plan({ kind: "area", title: `Biryani by the lake ${++n}`, body }); await ok(call("PATCH", at(`/${id}`), ADMIN, { description: "Biryani near the lake, cooked slowly.", area: { ...HOME, ...AREA, ...area } })); return id; };

beforeAll(async () => {
  const codes = new Map<string, string>();
  vi.spyOn(console, "log").mockImplementation((l: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(l)); if (m) codes.set(m[1]!, m[2]!); });
  db = await openDb(); (globalThis as unknown as { __accelsmbDb: Promise<Db> }).__accelsmbDb = Promise.resolve(db);
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations")); await seedSample(db); await seedShowcase(db);
  for (const t of await sql<{ id: string; slug: string }>("select id, slug from tenants")) T[t.slug.slice(5)] = t.id;
  for (const p of [ADMIN, OWNER, BRANCH, SALON]) { await call("POST", "/auth/code", undefined, { phone: p }); tokens[p] = (await ok<{ token: string }>(call("POST", "/auth/verify", undefined, { phone: p, code: codes.get(p), client: "mobile" }))).token; }
  // This file starts from its own pieces, whatever the samples hold.
  await sql("update content_items set live = null, live_at = null, status = 'cancelled' where tenant_id = $1 and channel = 'website'", [T.biryani]);
  await sql(`update tenants set custom_domain = 'biryani.example.com', modules = modules || '{"content":true,"content_articles":true,"content_areas":true}' where id = $1`, [T.biryani]);
  HOME = (await sql<{ lat: number; lng: number }>("select lat, lng from nodes where tenant_id = $1 and is_hq", [T.biryani]))[0]!;
  picture = (await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#aa3300" } }).jpeg().withExif({ IFD0: { Make: "SecretPhone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "22/1 34/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "88/1 21/1 0/1" } }).toBuffer()).toString("base64");
});
afterAll(() => db.close());

describe("articles (ORG-07)", () => {
  it("go live only after approval, with their own address and matching details", async () => {
    const id = await article({ title: "Why slow cooking matters" }); await refused(call("POST", at(`/${id}/publish`), ADMIN), 409, "order_changed");
    expect(await livePages(await site())).toHaveLength(0); expect(await publish(id)).toBe("why-slow-cooking-matters");
    const s = await site(), [p] = await livePages(s); expect(p).toMatchObject({ path: "/articles/why-slow-cooking-matters", title: "Why slow cooking matters", author: "", photo: { alt: "A sealed pot" } });
    const graph = JSON.parse(articleData(s, URL_, p!))["@graph"] as Record<string, unknown>[], a = graph.find((g) => g["@type"] === "Article")!;
    expect(a).toMatchObject({ headline: p!.title, description: p!.description, datePublished: p!.firstAt, author: { "@id": `${URL_}#business` } }); expect(graph[0]!.name).toBe(s.name);
    const map = await sitemap(s, URL_); for (const path of ["/articles", "/articles/why-slow-cooking-matters", "/book", "/estimate", "/order"]) expect(map).toContain(`<loc>${URL_}${path}</loc>`); expect(await llmsText(s, URL_)).toContain(`(${URL_}/articles/why-slow-cooking-matters)`);
    const photo = await call("GET", `/content-photos/${p!.photo!.id}`); expect(photo.status).toBe(200); expect(photo.headers.get("content-type")).toBe("image/jpeg");
    await ok(call("POST", at(`/${id}/take-down`), ADMIN)); expect(await livePages(await site())).toHaveLength(0); const gone = await sitemap(await site(), URL_); expect(gone).not.toContain("/articles"); await refused(call("GET", `/content-photos/${p!.photo!.id}`), 404);
    expect((await piece(ADMIN, id)).status).toBe("approved"); await ok(call("POST", at(`/${id}/publish`), ADMIN)); expect(await livePages(await site())).toHaveLength(1); await ok(call("POST", at(`/${id}/cancel`), ADMIN)); expect(await livePages(await site())).toHaveLength(0);
  });
  it("show today's price, and refuse a price that is not saved", async () => {
    const id = await article(); expect((await piece(ADMIN, id)).body).toContain("Chicken Biryani is [price: Chicken Biryani]."); const slug = await publish(id), body = async () => (await livePages(await site())).find((p) => p.slug === slug)!.body, price = (p: number) => sql("update catalog_items set price_paise = $2 where tenant_id = $1 and name = 'Chicken Biryani'", [T.biryani, p]);
    expect(await body()).toContain("Chicken Biryani is ₹280."); await price(30000); expect(await body()).toContain("Chicken Biryani is ₹300."); await price(28000);
    await sql("update catalog_items set is_active = false where tenant_id = $1 and name = 'Chicken Biryani'", [T.biryani]); expect(await body()).not.toMatch(/₹|\[price/); await sql("update catalog_items set is_active = true where tenant_id = $1 and name = 'Chicken Biryani'", [T.biryani]);
    for (const [words, found] of [["Chicken Biryani is ₹199.", "₹199"], ["Ask for [price: Dragon Biryani].", "[price: Dragon Biryani]"]] as const) { const bad = await article({ body: words }); expect((await piece(ADMIN, bad)).problems[0]!.found).toBe(found); await refused(call("POST", at(`/${bad}/send`), ADMIN), 409, "not_ready"); }
  });
  it("keep the approved version on the website while a new one waits", async () => {
    const id = await article(), slug = await publish(id), title = async () => (await livePages(await site())).find((p) => p.slug === slug)!.title, was = await title();
    await ok(call("PATCH", at(`/${id}`), ADMIN, { title: "A better title" })); expect(await piece(ADMIN, id)).toMatchObject({ status: "waiting", approvedAt: null }); expect(await title()).toBe(was);
    await refused(call("PATCH", at(`/${id}`), ADMIN, { slug: "new-address" }), 409); await refused(call("POST", at(`/${id}/publish`), ADMIN), 409);
    const { version } = await piece(OWNER, id); await ok(call("POST", at(`/${id}/open`), OWNER, { version })); await ok(call("POST", at("/decide"), OWNER, { pieces: [{ id, version }], approve: true })); expect(await title()).toBe(was);
    await ok(call("POST", at(`/${id}/publish`), ADMIN)); expect(await title()).toBe("A better title");
    await expect(sql("update content_items set live = '{\"title\":\"x\"}' where id = $1 and tenant_id = $2", [await article(), T.biryani])).rejects.toThrow();
  });
  it("need a photo, a description, the switch and the client's own domain", async () => {
    const id = await plan(); expect((await piece(ADMIN, id)).notReady).toEqual(["photo", "description"]);
    const good = await article(); await approve(good); await sql("update tenants set custom_domain = null where id = $1", [T.biryani]); await refused(call("POST", at(`/${good}/publish`), ADMIN), 409, "not_set_up"); expect((await view(ADMIN)).ownDomain).toBe(false); expect(await livePages(await site())).toHaveLength(0); await sql("update tenants set custom_domain = 'biryani.example.com' where id = $1", [T.biryani]);
    const off = (on: boolean) => sql("update tenants set modules = modules || jsonb_build_object('content_articles', $2::boolean) where id = $1", [T.biryani, on]); expect((await livePages(await site())).length).toBeGreaterThan(0); await off(false); expect(await livePages(await site())).toHaveLength(0); await refused(call("POST", at(), ADMIN, { title: "Off", kind: "article", channel: "website", day: soon }), 409, "not_set_up"); await off(true);
    await refused(call("PATCH", at(`/${good}`), ADMIN, { channel: "facebook", kind: "post" }), 400); await refused(call("POST", at(`/${good}/posted`), ADMIN, {}), 409);
  });
  it("give two articles with one title two addresses", async () => { const a = await plan({ title: "Same name" }), b = await plan({ title: "Same name" }); expect([(await piece(ADMIN, a)).page!.slug, (await piece(ADMIN, b)).page!.slug]).toEqual(["same-name", "same-name-2"]); expect((await piece(ADMIN, await plan({ title: "বিরিয়ানি" }))).page!.slug).toBe("article"); await refused(call("PATCH", at(`/${b}`), ADMIN, { slug: "same-name" }), 409); });
});

describe("area pages (ORG-08)", () => {
  it("are allowed only where the business really serves", async () => {
    const far = await areaPage({ lat: 28.61, lng: 77.2 }); expect(await piece(ADMIN, far)).toMatchObject({ notReady: ["place"], page: { service: null } }); await refused(call("POST", at(`/${far}/send`), ADMIN), 409, "not_ready"); await ok(call("POST", at(`/${far}/cancel`), ADMIN));
    const id = await areaPage(), slug = await publish(id), [p] = (await livePages(await site())).filter((x) => x.kind === "area"); expect(p).toMatchObject({ slug, service: { how: "delivery" }, area: { name: "Lake Side" } }); expect(await sitemap(await site(), URL_)).toContain(`<loc>${URL_}/areas/${slug}</loc>`);
    await sql("update nodes set is_active = false where tenant_id = $1", [T.biryani]); expect((await livePages(await site())).some((x) => x.kind === "area")).toBe(false); await sql("update nodes set is_active = true where tenant_id = $1", [T.biryani]);
  });
  it("need three facts of their own, and words of their own", async () => {
    expect((await piece(ADMIN, await areaPage({ name: "Hill Top", facts: ["Look for the red water tank", "Two wheelers only after dark"] }, "Up here we come before the evening rush and the road stays open all night for riders."))).notReady).toEqual(["local"]);
    const copy = await areaPage({ name: "River Bend", facts: AREA.facts.map((f) => f.replace("Lake Side", "River Bend")) }); expect((await piece(ADMIN, copy)).notReady).toEqual(["local", "same"]);
    await ok(call("PATCH", at(`/${copy}`), ADMIN, { body: "River families call us for boat day lunches. A second rider starts at eleven and takes the ferry road.", area: { ...HOME, name: "River Bend", facts: ["Ask for the blue ferry shed", "We reach the school lane before two", "The bridge is shut on Tuesdays, so allow more time"] } })); expect((await piece(ADMIN, copy)).notReady).toEqual([]);
  });
});

describe("results (ORG-09)", () => {
  const visit = async (path: string, ref = "", cookie = "") => { const r = await call("POST", `/site/${T.biryani}/visit`, undefined, { path, ref, again: !!cookie }, cookie); expect(r.status).toBe(200); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") || cookie; };
  const enquire = async (cookie: string) => { const phone = `+9170000${String(50000 + ++n)}`; await ok(call("POST", `/site/${T.biryani}/lead`, undefined, { name: "Reader", phone, message: "Party for 30", consent: false }, cookie)); return (await sql<{ id: string; medium: string; piece: string | null }>("select id, medium, first_piece_id as piece from leads_crm where phone = $1", [phone]))[0]!; };
  const report = async () => (await db.as(bot(T.biryani!), (tx) => reportData(tx, T.biryani!, istDay(), istDay()))) as ReportData;
  it("keep the first page a person arrived on, and call a search a search", async () => {
    const id = await article({ title: "Party food guide" }), slug = await publish(id), other = await publish(await article());
    const c = await visit(`/articles/${slug}`, "https://www.google.co.in/"); expect(await visit(`/articles/${other}`, "", c)).toBe(c);
    const lead = await enquire(c); expect(lead).toMatchObject({ medium: "search", piece: id });
    expect(await enquire(await visit("/", "https://www.bing.com/search?q=biryani"))).toMatchObject({ medium: "search", piece: null }); expect(await enquire(await visit("/", "https://mail.google.com/"))).toMatchObject({ medium: "website" }); expect(await enquire("")).toMatchObject({ medium: "website", piece: null });
    await sql("insert into orders (tenant_id, node_id, lead_id, channel, fulfilment, customer, items, subtotal_paise, total_paise, payment_mode, status, token, confirm_code, request_key) select $1, n.id, $2, 'pwa', 'pickup', '{}', '[]', 50000, 50000, 'cod', 'DELIVERED', 'tok-result-test', 'code-result-test', 'key-result-test' from nodes n where n.tenant_id = $1 and n.is_hq", [T.biryani, lead.id]);
    expect((await report()).content!.find((r) => r.id === id)).toMatchObject({ traced: true, visits: 1, leads: 1, orders: 1, salesPaise: 50000 });
    expect((await ok<SourceRow[]>(call("GET", `/tenants/${T.biryani}/sources?days=30`, OWNER))).find((s) => s.medium === "search")!.leads).toBe(2);
  });
  it("say so when a post cannot be traced, and count one that has its link", async () => {
    const id = await plan({ title: "Evening post", kind: "post", channel: "facebook", body: "Come hungry." }); await approve(id); await ok(call("POST", at(`/${id}/posted`), ADMIN, {})); expect((await report()).content!.find((r) => r.id === id)).toMatchObject({ traced: false, visits: 0 });
    await ok(call("POST", at(`/${id}/link`), ADMIN)); await ok(call("POST", at(`/${id}/link`), ADMIN)); const { link } = await piece(ADMIN, id), code = link.split("/").pop()!; expect(code).toMatch(/^[a-z0-9]{6}$/);
    const went = await follow(T.biryani!, "", code); const lead = await enquire(went!.cookies.map((c) => c.split(";")[0]).join("; ")); expect(lead).toMatchObject({ medium: "social", piece: id });
    expect((await report()).content!.find((r) => r.id === id)).toMatchObject({ traced: true, visits: 1, leads: 1 }); expect((await ok<{ code: string }[]>(call("GET", `/tenants/${T.biryani}/links`, OWNER))).some((l) => l.code === code)).toBe(false);
    await refused(call("POST", at(`/${id}/link`), OWNER), 403);
  });
  it("open the page itself through its own link, and ignore made-up cookies", async () => {
    const id = await article(), slug = await publish(id), code = (await piece(ADMIN, id)).link.split("/").pop()!, p = (await livePages(await site())).find((x) => x.slug === slug)!; expect(p.code).toBe(code); expect((await follow(T.biryani!, "", code))!.to).toBe(`/articles/${slug}`);
    const fake = `accelsmb_first_${T.biryani!.slice(0, 8)}=00000000-0000-4000-8000-000000000000~s`; expect(await enquire(fake)).toMatchObject({ piece: null, medium: "search" });
  });
});

describe("photos from the client (ORG-10)", () => {
  const share = (as: string, over: object = {}) => call("POST", at("/photos"), as, { data: picture, alt: "A plate of biryani", kind: "item", label: "Chicken Biryani", permission: true, hasPeople: false, ...over });
  it("ask once a week with a short list that empties as photos come", async () => {
    await sql("delete from content_photo_asks"); expect(await askForPhotos(T.biryani!, new Date())).toBe(true); expect(await askForPhotos(T.biryani!, new Date())).toBe(false); expect(await askForPhotos(T.salon!, new Date())).toBe(false);
    const { ask } = await view(OWNER); expect(ask.length).toBeGreaterThan(1); expect(ask.length).toBeLessThanOrEqual(4); expect(ask.map((a) => a.kind)).toEqual(expect.arrayContaining(["item", "outlet", "area"]));
    await ok(share(OWNER, ask[0]!)); expect((await view(OWNER)).ask).toHaveLength(ask.length - 1); expect(await askForPhotos(T.biryani!, new Date(Date.now() + 7 * 86400_000))).toBe(true);
  });
  it("need the client's own permission, and the agreement of people in them", async () => {
    await refused(share(OWNER, { permission: false }), 400); await refused(share(OWNER, { hasPeople: true }), 400); await refused(share(ADMIN), 403); await refused(share(BRANCH), 403); await refused(share(OWNER, { label: "" }), 400); await ok(share(OWNER, { hasPeople: true, peopleAgreed: true, kind: "other", label: "" }));
    await expect(sql("insert into content_photos (tenant_id,width,height,bytes,label_kind) values ($1,1,1,'x','item')", [T.biryani])).rejects.toThrow(/content_photo_permission/);
  });
  it("lose their location, and can be used and taken back", async () => {
    const raw = Buffer.from(picture, "base64"); expect((await sharp(raw).metadata()).exif).toBeTruthy(); expect(raw.includes("SecretPhone")).toBe(true);
    const { id } = await ok<{ id: string }>(share(OWNER)), kept = Buffer.from((await sql<{ bytes: Uint8Array }>("select bytes from content_photos where id = $1", [id]))[0]!.bytes); expect((await sharp(kept).metadata()).exif).toBeUndefined(); expect(kept.includes("SecretPhone")).toBe(false);
    expect((await call("GET", at(`/photos/${id}`), OWNER)).status).toBe(200); await refused(call("GET", at(`/photos/${id}`), SALON), 404); await refused(call("GET", `/content-photos/${id}`), 404);
    const p = await plan(); await ok(call("PUT", at(`/${p}/photo`), ADMIN, { photoId: id })); expect((await piece(ADMIN, p)).photo).toEqual({ id, alt: "A plate of biryani" }); await refused(call("POST", at(`/photos/${id}/remove`), OWNER), 409, "photo_in_use");
    await ok(call("POST", at(`/${p}/photo/remove`), ADMIN)); await refused(call("POST", at(`/photos/${id}/remove`), ADMIN), 403); await ok(call("POST", at(`/photos/${id}/remove`), OWNER)); await refused(call("PUT", at(`/${p}/photo`), ADMIN, { photoId: id }), 404); expect((await sql<{ n: number }>("select octet_length(bytes) as n from content_photos where id = $1", [id]))[0]!.n).toBe(0);
  });
});
it("every table keeps its access rule", async () => { expect((await sql<{ name: string; result: string }>(VERIFY_SQL)).filter((r) => r.result !== "ok")).toEqual([]); });
