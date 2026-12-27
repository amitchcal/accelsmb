import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { VERIFY_SQL, migrate, openDb, seedSample, seedShowcase, type Db } from "@accelsmb/db";
import { HEALTH_RULES, addDays, istDay, type ContentView, type GoogleView, type SearchView, type Topic } from "@accelsmb/core";
import { handle } from "@/server/api";
import { tenantOf } from "@/server/common";
import { draftPost } from "@/server/google";
import { runJobs } from "@/server/jobs";
import { practiceLlm, type Llm } from "@/server/llm";
import { livePages, photoAddress } from "@/server/pages";
import { duePosts, sendDue } from "@/server/posting";
import { dueSearch, readSearch } from "@/server/search";
import { seal } from "@/server/secrets";
import { getSite } from "@/server/site";
import { articleData, articleMeta, oncePerPage, sitemap } from "@/server/storefront";
import { bot } from "@/server/usage";

vi.mock("server-only", () => ({}));
const ADMIN = "+916000000001", OWNER = "+916000000011", SALON = "+916000000021", BRANCH = "+916000000013";
const holder = globalThis as unknown as { __accelsmbDb: Promise<Db>; __accelsmbLlm?: Llm };
let db: Db, picture = "";
const tokens: Record<string, string> = {}, T: Record<string, string> = {}, today = istDay(), noon = new Date(`${today}T12:00:00+05:30`), URL_ = "https://biryani.example.com";
const sql = <R = Record<string, unknown>>(q: string, p: unknown[] = []) => db.system((tx) => tx.query<R>(q, p));
const call = (method: string, path: string, as?: string, body: unknown = {}) => handle(new Request(`http://localhost:3000/api/v1${path}`, { method, headers: { host: "localhost:3000", "content-type": "application/json", ...(as ? { authorization: `Bearer ${tokens[as]}` } : {}) }, ...(method === "GET" ? {} : { body: JSON.stringify(body) }) }));
const ok = async <R = { ok: true }>(r: Promise<Response>): Promise<R> => { const x = await r, b = await x.json(); expect(x.status, JSON.stringify(b)).toBe(200); return b as R; };
const refused = async (r: Promise<Response>, status: number, code?: string) => { const x = await r, b = await x.text(); expect(x.status, b).toBe(status); if (code) expect(b).toContain(`"${code}"`); };
const at = (path = "", t = "biryani") => `/tenants/${T[t]}/content${path}`;
const view = (as: string) => ok<ContentView>(call("GET", at(), as));
const piece = async (as: string, id: string) => (await view(as)).pieces.find((p) => p.id === id)!;
const GOOD = "Chicken Biryani, ₹280. Slow-cooked all day.", BN = "চিকেন বিরিয়ানি, ₹280। সারা দিন ধীরে রান্না হয়।", HI = "चिकन बिरयानी, ₹280। दिन भर धीमी आँच पर पकती है।";
const add = async (over: Record<string, unknown> = {}) => (await ok<{ id: string }>(call("POST", at(), ADMIN, { title: "Test post", kind: "post", channel: "facebook", day: today, body: GOOD, ...over }))).id;
const photo = (id: string, more = false) => ok(call("PUT", at(`/${id}/photo`), ADMIN, { data: picture, alt: "A pot", more }));
const approve = async (id: string) => { await ok(call("POST", at(`/${id}/send`), ADMIN)); const { version } = await piece(OWNER, id); await ok(call("POST", at(`/${id}/open`), OWNER, { version })); await ok(call("POST", at("/decide"), OWNER, { pieces: [{ id, version }], approve: true })); return id; };
const settings = (over: object = {}) => call("PUT", at("/settings"), ADMIN, { locales: ["bn", "hi"], autoPost: false, ...over });
const copy = (id: string, channel: string, locale = "en") => call("POST", at(`/${id}/copy`), ADMIN, { channel, locale });
const connect = async (provider: string, external: string) => { await sql("insert into tenant_secrets (tenant_id, meta_token) values ($1,$2) on conflict (tenant_id) do update set meta_token = excluded.meta_token", [T.biryani, seal("secret-token", T.biryani!)]); await sql("insert into connections (tenant_id, provider, external_id) values ($1,$2,$3) on conflict (tenant_id, provider) do update set external_id = excluded.external_id, status = 'connected', error = null", [T.biryani, provider, external]); };
/** Stands in for Meta. It remembers what was asked and answers what the test wants. */
const pretend = (answer: (path: string, body: URLSearchParams) => unknown) => { const seen: { method: string; url: string; body: URLSearchParams }[] = []; vi.stubGlobal("fetch", async (url: string, init: RequestInit) => { const body = new URLSearchParams(init.body as URLSearchParams), u = new URL(url); seen.push({ method: init.method!, url, body }); const r = answer(u.pathname, body); if (r instanceof Error) throw r; return Response.json(r, { status: (r as { error?: unknown }).error ? 400 : 200 }); }); return seen; };

beforeAll(async () => {
  const codes = new Map<string, string>();
  vi.spyOn(console, "log").mockImplementation((l: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(l)); if (m) codes.set(m[1]!, m[2]!); });
  db = await openDb(); holder.__accelsmbDb = Promise.resolve(db);
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations")); await seedSample(db); await seedShowcase(db);
  for (const t of await sql<{ id: string; slug: string }>("select id, slug from tenants")) T[t.slug.slice(5)] = t.id;
  for (const p of [ADMIN, OWNER, SALON, BRANCH]) { await call("POST", "/auth/code", undefined, { phone: p }); tokens[p] = (await ok<{ token: string }>(call("POST", "/auth/verify", undefined, { phone: p, code: codes.get(p), client: "mobile" }))).token; }
  await sql("update tenants set custom_domain = 'biryani.example.com' where id = $1", [T.biryani]);
  picture = (await sharp({ create: { width: 900, height: 900, channels: 3, background: "#aa3300" } }).png().toBuffer()).toString("base64");
});
afterEach(async () => { vi.unstubAllGlobals(); delete holder.__accelsmbLlm; await sql("delete from connections where tenant_id = $1 and provider in ('instagram','meta_page')", [T.biryani]); await sql("update content_items set status = 'cancelled', live = null, live_at = null where tenant_id = $1 and status in ('approved','failed')", [T.biryani]); });
afterAll(() => db.close());

describe("Google posts in the calendar (ORG-12)", () => {
  const google = () => ok<GoogleView>(call("GET", `/tenants/${T.biryani}/google`, ADMIN));
  it("moves an old draft and prepares one weekly draft, while posts that went out stay in the history", async () => {
    await sql("insert into google_posts (tenant_id, summary, link_target, status) values ($1,'Already out','site','posted'),($1,'Old draft','order','draft')", [T.biryani]);
    const run = async () => draftPost(await db.as(bot(T.biryani!), (tx) => tenantOf(tx, T.biryani!))); await run(); await run();
    const mine = (await view(ADMIN)).pieces.filter((p) => p.channel === "google" && p.status === "draft"); expect(mine.filter((p) => p.weekly)).toHaveLength(1); expect(mine.find((p) => p.body === "Old draft")).toMatchObject({ linkTarget: "order", locale: "en" });
    const weekly = mine.find((p) => p.weekly)!; await ok(call("POST", at(`/${weekly.id}/cancel`), ADMIN)); await run(); expect((await view(ADMIN)).pieces.filter((p) => p.weekly && p.status === "draft")).toHaveLength(0);
    const g = await google(); expect(g.inCalendar).toBe(true); expect(g.posts.find((p) => p.summary === "Already out")!.status).toBe("posted"); expect(g.posts.some((p) => p.status === "draft")).toBe(false);
  });
  it("cannot be sent from the Google screen without the approval", async () => { await refused(call("POST", `/tenants/${T.biryani}/google/posts`, ADMIN, { summary: "Around the back", linkTarget: "site" }), 409, "not_set_up"); });
  it("makes one idea into posts for three places, each with its own words and approval", async () => {
    const ig = await add({ channel: "instagram", body: `${GOOD}\n#biryani #kolkata` }); await photo(ig); const { id: g } = await ok<{ id: string }>(copy(ig, "google")), { id: fb } = await ok<{ id: string }>(copy(ig, "facebook"));
    expect(await piece(ADMIN, g)).toMatchObject({ body: GOOD, status: "draft", photo: { alt: "A pot" } }); expect((await piece(ADMIN, ig)).family.map((f) => f.channel).sort()).toEqual(["facebook", "google"]);
    await ok(call("PATCH", at(`/${g}`), ADMIN, { body: "Only for Google. Chicken Biryani, ₹280." })); expect((await piece(ADMIN, fb)).body).toBe(GOOD);
    await approve(g); expect((await piece(ADMIN, fb)).status).toBe("draft"); await refused(copy(ig, "google"), 409, "already_there"); await refused(copy(ig, "website"), 400);
    expect((await piece(OWNER, g)).family).toEqual([]);
  });
});

describe("sending to a connected page (ORG-11)", () => {
  it("only tries it while nothing is connected, and never says it was posted", async () => {
    const id = await add(); await refused(call("POST", at(`/${id}/push`), ADMIN), 409, "order_changed"); await approve(id);
    expect(await ok(call("POST", at(`/${id}/push`), ADMIN))).toEqual({ state: "test" }); expect(await piece(ADMIN, id)).toMatchObject({ status: "approved", postedAt: null, sent: { state: "test" } }); await refused(call("POST", at(`/${id}/push`), OWNER), 403);
    const story = await approve(await add({ kind: "story" })); await refused(call("POST", at(`/${story}/push`), ADMIN), 409, "invalid");
  });
  it("posts once on its day, even when two jobs run together", async () => {
    await connect("meta_page", "111"); const id = await add({ title: "Once" }); await approve(id); const later = await approve(await add({ day: addDays(today, 2) }));
    const seen = pretend(() => ({ id: "111_1" })); await runJobs(noon); expect(seen).toHaveLength(0); // the client has not chosen this yet
    await ok(settings({ autoPost: true })); expect(await duePosts(new Date(`${today}T12:00:00+05:30`))).toEqual([{ id, tenantId: T.biryani }]);
    await Promise.all([sendDue(T.biryani!, id), sendDue(T.biryani!, id)]); await runJobs(noon); await runJobs(noon);
    expect(seen).toHaveLength(1); expect(seen[0]!.url).toContain("graph.facebook.com/v27.0/111/feed"); expect(seen[0]!.body.get("message")).toBe(GOOD);
    expect(await piece(OWNER, id)).toMatchObject({ status: "published", postedUrl: "https://www.facebook.com/111_1", sent: { state: "sent" } }); expect((await piece(ADMIN, later)).status).toBe("approved"); await refused(call("POST", at(`/${id}/push`), ADMIN), 409); await ok(settings());
  });
  it("sends several photos to Instagram in order, from addresses that end", async () => {
    await connect("instagram", "222"); const id = await add({ channel: "instagram" }); await photo(id); await photo(id, true); await photo(id, true); expect((await piece(ADMIN, id)).more).toHaveLength(2); await approve(id);
    let n = 0; const seen = pretend((path) => (path.endsWith("/media") ? { id: `box${++n}` } : path.endsWith("/media_publish") ? { id: "900" } : path.endsWith("/900") ? { permalink: "https://www.instagram.com/p/x/" } : { status_code: "FINISHED" }));
    expect(await ok(call("POST", at(`/${id}/push`), ADMIN))).toEqual({ state: "sent" }); const made = seen.filter((s) => s.url.endsWith("/222/media")).map((s) => s.body);
    expect(made).toHaveLength(4); expect(made[3]!.get("children")).toBe("box1,box2,box3"); expect(made[3]!.get("caption")).toBe(GOOD); expect(seen.find((s) => s.url.endsWith("media_publish"))!.body.get("creation_id")).toBe("box4"); expect((await piece(ADMIN, id)).postedUrl).toBe("https://www.instagram.com/p/x/");
    const u = new URL(made[0]!.get("image_url")!), path = u.pathname.replace("/api/v1", ""); const r = await call("GET", path + u.search); expect(r.status).toBe(200); expect(r.headers.get("content-type")).toBe("image/jpeg");
    await refused(call("GET", path), 404); u.searchParams.set("until", String(Date.now() + 9e9)); await refused(call("GET", path + u.search), 404); vi.useFakeTimers({ now: Date.now() - 7_200_000, toFake: ["Date"] }); const old = new URL(photoAddress(path.split("/").at(-1)!)); vi.useRealTimers(); await refused(call("GET", path + old.search), 404);
  });
  it("shows a failure with its reason, asks to connect again, and still offers the pack", async () => {
    await connect("meta_page", "111"); const id = await approve(await add()); pretend(() => ({ error: { code: 190, message: "Session has expired" } }));
    expect(await ok(call("POST", at(`/${id}/push`), ADMIN))).toEqual({ state: "failed" }); const p = await piece(ADMIN, id); expect(p).toMatchObject({ status: "failed", postedAt: null, sent: { state: "failed" } }); expect(p.sent!.error).toMatch(/connect again/); expect(p.approvedAt).not.toBeNull(); expect((await view(ADMIN)).connected.facebook).toBe("again");
    await connect("meta_page", "111"); const seen = pretend(() => new Error("no line")); expect(await ok(call("POST", at(`/${id}/push`), ADMIN))).toEqual({ state: "failed" }); expect((await piece(ADMIN, id)).sent!.error).toMatch(/may already be there/); expect(seen).toHaveLength(1);
    await ok(call("POST", at(`/${id}/posted`), ADMIN, { url: "" })); expect((await piece(ADMIN, id)).status).toBe("published");
  });
  it("does not send words whose price has changed, and reports a send that was cut off", async () => {
    await connect("meta_page", "111"); await ok(settings({ autoPost: true })); const id = await approve(await add()), seen = pretend(() => ({ id: "1" })), price = (p: number) => sql("update catalog_items set price_paise = $2 where tenant_id = $1 and name = 'Chicken Biryani'", [T.biryani, p]);
    await price(29000); await runJobs(noon); expect(seen).toHaveLength(0); expect(await piece(ADMIN, id)).toMatchObject({ status: "failed", sent: { state: "failed" } }); await price(28000); await ok(settings());
    const cut = await approve(await add()); await sql("update content_items set send_state = 'sending', send_at = $2::timestamptz - interval '20 minutes' where id = $1", [cut, noon.toISOString()]); await refused(call("PATCH", at(`/${cut}`), ADMIN, { body: "x" }), 409); await refused(call("POST", at(`/${cut}/posted`), ADMIN, {}), 409); await runJobs(noon); expect((await piece(ADMIN, cut)).sent!.error).toMatch(/interrupted/);
  });
  it("is held back by the database without an approval", async () => { await expect(sql("update content_items set send_state = 'sending' where id = $1", [await add()])).rejects.toThrow(/only an approved piece/); });
});

describe("Hindi and Bengali (ORG-14)", () => {
  const read = async (id: string, name = "Sample Reader") => call("POST", at(`/${id}/read`), ADMIN, { version: (await piece(ADMIN, id)).version, name });
  it("uses only the languages chosen for the client", async () => {
    await ok(settings({ locales: ["bn"] })); expect((await view(ADMIN)).locales).toEqual(["en", "bn"]); await refused(call("POST", at(), ADMIN, { title: "Hindi", kind: "post", channel: "facebook", day: today, locale: "hi" }), 400, "invalid"); await refused(call("PUT", at("/settings"), OWNER, { locales: [], autoPost: true }), 403); await ok(settings());
  });
  it("needs the right script and then a reader, whose check ends when the words change", async () => {
    for (const [locale, words] of [["bn", BN], ["hi", HI]] as const) {
      const id = await add({ locale }); expect((await piece(ADMIN, id)).notReady).toEqual(["script"]); await ok(call("PATCH", at(`/${id}`), ADMIN, { body: words })); expect((await piece(ADMIN, id)).notReady).toEqual(["reader"]); await refused(call("POST", at(`/${id}/send`), ADMIN), 409, "not_ready"); await refused(call("POST", at(`/${id}/read`), OWNER, { version: 1, name: "Me" }), 403);
      await ok(read(id)); expect(await piece(ADMIN, id)).toMatchObject({ readBy: "Sample Reader", notReady: [] }); await ok(call("PATCH", at(`/${id}`), ADMIN, { day: addDays(today, 1) })); expect((await piece(ADMIN, id)).notReady).toEqual([]);
      await ok(call("PATCH", at(`/${id}`), ADMIN, { body: `${words} ₹280` })); expect(await piece(ADMIN, id)).toMatchObject({ readBy: null, notReady: ["reader"] }); await ok(read(id)); await approve(id);
    }
    await refused(read(await add()), 409, "not_ready");
  });
  it("gives each version of a page its own address, and they point to each other", async () => {
    const en = await add({ kind: "article", channel: "website", title: "How we cook", body: "We cook slowly in sealed pots." }); await ok(call("PATCH", at(`/${en}`), ADMIN, { description: "Slow cooking, explained." })); await photo(en);
    const { id: bn } = await ok<{ id: string }>(copy(en, "website", "bn")); expect((await piece(ADMIN, bn)).page!.slug).toBe("how-we-cook-bn"); expect((await piece(ADMIN, bn)).notReady).toEqual(["script"]);
    await ok(call("PATCH", at(`/${bn}`), ADMIN, { title: "আমরা কীভাবে রান্না করি", description: "ধীরে রান্নার কথা।", body: "আমরা বন্ধ হাঁড়িতে ধীরে রান্না করি।" })); await ok(read(bn));
    const s = (await getSite("demo-biryani"))!, page = async (path: string) => (await livePages(s)).find((p) => p.path === path)!; await approve(en); await ok(call("POST", at(`/${en}/publish`), ADMIN)); expect(articleMeta({ site: s, url: URL_ }, await page("/articles/how-we-cook")).alternates!.languages).toBeUndefined();
    await approve(bn); await ok(call("POST", at(`/${bn}/publish`), ADMIN));
    const both = { en: `${URL_}/articles/how-we-cook`, bn: `${URL_}/articles/how-we-cook-bn`, "x-default": `${URL_}/articles/how-we-cook` }, a = articleMeta({ site: s, url: URL_ }, await page("/articles/how-we-cook")), b = articleMeta({ site: s, url: URL_ }, await page("/articles/how-we-cook-bn"));
    expect(a.alternates!.languages).toEqual(both); expect(b.alternates!.languages).toEqual(both); expect(b.alternates!.canonical).toBe(both.bn); expect(articleData(s, URL_, await page("/articles/how-we-cook-bn"))).toContain('"inLanguage":"bn"');
    expect(oncePerPage(s, await livePages(s)).map((p) => p.path)).not.toContain("/articles/how-we-cook-bn"); expect(await sitemap(s, URL_)).toContain("how-we-cook-bn"); await ok(call("POST", at(`/${en}/take-down`), ADMIN)); expect(oncePerPage(s, await livePages(s)).map((p) => p.path)).toContain("/articles/how-we-cook-bn");
  });
  it("asks the AI to write in the language of the piece, guided by the first version", async () => {
    const en = await add({ channel: "facebook" }), { id } = await ok<{ id: string }>(copy(en, "facebook", "bn")), seen: string[] = []; holder.__accelsmbLlm = { ...practiceLlm, write: async (system, text) => { seen.push(system, text); return { value: BN, tokensIn: 0, tokensOut: 0 }; } };
    await ok(call("POST", at(`/${id}/write`), ADMIN)); expect(seen[0]).toContain("Write in Bengali"); expect(seen[1]).toContain(`EARLIER VERSION (say the same in the language and length asked for):\n${GOOD}`); expect(await piece(ADMIN, id)).toMatchObject({ body: BN, notReady: ["reader"] });
  });
});

describe("what customers ask about (ORG-16)", () => {
  const ask = async (who: string, text: string) => { const [l] = await sql<{ id: string }>("insert into leads_crm (tenant_id, name, source, medium) select $1, $2, 'web', 'website' where not exists (select 1 from leads_crm where tenant_id = $1 and name = $2) returning id", [T.biryani, who]), lead = l?.id ?? (await sql<{ id: string }>("select id from leads_crm where tenant_id = $1 and name = $2", [T.biryani, who]))[0]!.id; const [c] = await sql<{ id: string }>("insert into conversations (tenant_id, lead_id, channel, external_id) values ($1,$2,'web',gen_random_uuid()::text) returning id", [T.biryani, lead]); await sql("insert into messages (tenant_id, conversation_id, author, body, status) values ($1,$2,'customer',$3,'received')", [T.biryani, c!.id, text]); };
  it("shows a subject only when three different people asked, and never who", async () => {
    const list = () => ok<Topic[]>(call("GET", at("/topics"), ADMIN)); expect(await list()).toEqual([]);
    await ask("Zubin Test", "Do you deliver to Salt Lake? I am Zubin, call 9830012345"); await ask("Zubin Test", "Do you deliver on Sunday?"); await ask("Yasmin Test", "Can you deliver to Salt Lake at 8, flat 42?"); expect(await list()).toEqual([]);
    await ask("Xavier Test", "Kya Salt Lake mein delivery hoti hai, Zubin Yasmin bole?"); await ask("Lone Test", "Is there parking for my red Maruti?");
    const topics = await list(), d = topics.find((x) => x.key === "delivery")!; expect(d).toMatchObject({ kind: "subject", people: 3, questions: 4 }); expect(d.words).toEqual(expect.arrayContaining(["salt", "lake"])); expect(JSON.stringify(topics)).not.toMatch(/zubin|yasmin|9830|42|maruti|parking/i);
    await refused(call("GET", at("/topics"), OWNER), 403); await refused(call("GET", at("/topics"), SALON), 403);
  });
});

describe("Google Search results (ORG-13)", () => {
  const see = (as = ADMIN) => ok<SearchView>(call("GET", at("/search"), as));
  it("reads once a day, keeps the history, and marks made-up figures", async () => {
    await sql("delete from search_results"); await sql("update content_settings set search_read_on = null, search_tried_at = null"); expect((await see()).pages).toEqual([]); expect((await dueSearch(noon)).map((r) => r.tenantId)).toEqual([T.biryani]); const j = await runJobs(noon); expect(j.search).toBe(1); expect(await dueSearch(noon)).toEqual([]);
    const v = await see(OWNER); expect(v).toMatchObject({ practice: true, connected: false, latest: addDays(today, -2), problem: null }); expect(v.pages[0]!.views).toBeGreaterThan(0); expect(v.views).toBe(v.pages.reduce((n, p) => n + p.views, 0));
    const days = async () => (await sql<{ n: number; first: string }>("select count(distinct day)::int as n, min(day)::text as first from search_results where tenant_id = $1", [T.biryani]))[0]!, was = await days(); expect(was.n).toBe(90);
    await readSearch(T.biryani!, new Date(noon.getTime() + 86_400_000)); expect(await days()).toEqual({ n: 91, first: was.first }); await refused(call("GET", at("/search"), BRANCH), 403);
  });
  it("lists pages that are seen often and rarely opened", async () => {
    await sql("delete from search_results where tenant_id = $1", [T.biryani]); await sql("insert into search_results (tenant_id, practice, day, page, word, clicks, views, position) values ($1,true,$2,'/articles/a','',1,400,4),($1,true,$2,'/articles/b','',40,400,2),($1,true,$2,'/articles/c','',0,20,30),($1,true,$2,'/articles/a','party biryani',1,90,4),($1,true,$3,'/articles/a','',0,100,9)", [T.biryani, addDays(today, -2), addDays(today, -3)]);
    const v = await see(); expect(v.pages.filter((p) => p.low).map((p) => p.path)).toEqual(["/articles/a"]); expect(v.pages[0]).toMatchObject({ path: "/articles/a", views: 500, clicks: 1, position: 5, words: [{ word: "party biryani", views: 90, clicks: 1 }] });
  });
  it("never shows made-up figures on a real server", async () => { vi.stubEnv("NODE_ENV", "production"); try { expect(await readSearch(T.biryani!, noon)).toBe(false); } finally { vi.unstubAllEnvs(); } });
  it("has its own switch", async () => { const flag = (on: boolean) => sql("update tenants set modules = modules || jsonb_build_object('content_search_results', $2::boolean) where id = $1", [T.biryani, on]); await flag(false); await refused(call("GET", at("/search"), ADMIN), 409, "not_set_up"); expect((await view(ADMIN)).searchOn).toBe(false); expect(await dueSearch(new Date(noon.getTime() + 9e8))).toEqual([]); await flag(true); });
});

describe("health businesses (ORG-15)", () => {
  const post = (body: string) => call("POST", at("", "clinic"), ADMIN, { title: "Clinic", kind: "post", channel: "facebook", day: today, body });
  it("stay off until a lawyer has confirmed the list, but the reviewer can be named before", async () => {
    expect(HEALTH_RULES.confirmedOn).toBeNull(); await sql(`update tenants set modules = modules || '{"content":true,"content_social":true}' where id = $1`, [T.clinic]); await refused(call("GET", at("", "clinic"), ADMIN), 409, "not_set_up"); await refused(post("We are open."), 409, "not_set_up");
    const people = await sql<{ id: string }>("select id from tenant_users where tenant_id = $1 and node_id is null order by created_at", [T.clinic]), save = (reviewerId: string, reviewerTitle = "MBBS") => call("PUT", at("/settings", "clinic"), ADMIN, { locales: [], autoPost: false, reviewerId, reviewerTitle });
    await refused(save(people[0]!.id, ""), 400); await refused(save((await sql<{ id: string }>("select id from tenant_users where tenant_id = $1 limit 1", [T.biryani]))[0]!.id), 400); await ok(save(people[0]!.id));
  });
  it("would then block claims and let only the reviewer approve", async () => {
    HEALTH_RULES.confirmedOn = "2027-01-01";
    try {
      const { id } = await ok<{ id: string }>(post("Our treatment cures diabetes. 100% safe. See before and after photos.")); await refused(call("POST", at(`/${id}/send`, "clinic"), ADMIN), 409, "not_ready");
      const v = await ok<ContentView>(call("GET", at("", "clinic"), ADMIN)), p = v.pieces.find((x) => x.id === id)!; expect(p.problems.filter((x) => x.kind === "claim")).toHaveLength(3); expect(v.settings).toMatchObject({ health: true, reviewerTitle: "MBBS" });
      await ok(call("PATCH", at(`/${id}`, "clinic"), ADMIN, { body: "Dr Sample sees patients in the clinic. Book a time on our website." })); await ok(call("POST", at(`/${id}/send`, "clinic"), ADMIN));
      const [u] = await sql<{ id: string; phone: string }>("select id, phone from tenant_users where tenant_id = $1 and node_id is null order by created_at limit 1", [T.clinic]); await sql("update content_settings set reviewer_id = null where tenant_id = $1", [T.clinic]);
      const who = { role: "operator" as const, tenantId: T.clinic!, userId: u!.id, nodeId: null, toggles: {} } as never, { decideContent, openContent } = await import("@/server/content"); await openContent(who, T.clinic!, id, 2);
      await expect(decideContent(who, T.clinic!, { pieces: [{ id, version: 2 }], approve: true, note: "" })).rejects.toThrow(/named reviewer/); await sql("update content_settings set reviewer_id = $2 where tenant_id = $1", [T.clinic, u!.id]); await decideContent(who, T.clinic!, { pieces: [{ id, version: 2 }], approve: true, note: "" });
      expect((await ok<ContentView>(call("GET", at("", "clinic"), ADMIN))).pieces.find((x) => x.id === id)!.status).toBe("approved");
    } finally { HEALTH_RULES.confirmedOn = null; }
  });
});
it("every table keeps its access rule", async () => { expect((await sql<{ result: string }>(VERIFY_SQL)).filter((r) => r.result !== "ok")).toEqual([]); });
