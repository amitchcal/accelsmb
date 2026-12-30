import { createHmac } from "node:crypto";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { migrate, openDb, seedSample, type Db } from "@accelsmb/db";
import type { Chat, ChatSummary, Lead, LeadDetail, VisitorChat } from "@accelsmb/core";
import { handle } from "@/server/api";
import { auditSite, blocked } from "@/server/audit";
import { runJobs } from "@/server/jobs";
import { gemini, practiceLlm, type Llm } from "@/server/llm";

const OWNER = "+916000000011", OWNER2 = "+916000000021", ADMIN = "+916000000001", NUMBER = "100000000000001";
let db: Db, site: string, other: string, n = 0;
const tokens: Record<string, string> = {};
const g = globalThis as unknown as { __accelsmbDb: Promise<Db>; __accelsmbLlm?: Llm };
const sql = <T = Record<string, unknown>>(q: string, p: unknown[] = []) => db.system((tx) => tx.query<T>(q, p));

function call(method: string, path: string, opts: { as?: string; body?: unknown; raw?: string; headers?: Record<string, string> } = {}) {
  return handle(new Request(`http://localhost:3000/api/v1${path}`, {
    method, headers: { host: "localhost:3000", "content-type": "application/json", ...(opts.as ? { authorization: `Bearer ${tokens[opts.as]}` } : {}), ...opts.headers },
    ...(method === "GET" ? {} : { body: opts.raw ?? JSON.stringify(opts.body ?? {}) }),
  }));
}
const ok = async <T>(r: Promise<Response>): Promise<T> => { const x = await r; const b = await x.json(); expect(x.status, JSON.stringify(b)).toBe(200); return b as T; };
/** A WhatsApp event exactly as Meta sends it, signed the way Meta signs it. */
function whatsapp(value: object, secret = "test-app-secret") {
  const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "x", phone_number_id: NUMBER }, ...value } }] }] });
  return call("POST", "/webhooks/whatsapp", { raw, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}` } });
}
const says = (from: string, text: string, id = `wamid.${++n}`, name = "Asha") => whatsapp({ contacts: [{ wa_id: from.slice(1), profile: { name } }], messages: [{ id, from: from.slice(1), timestamp: "1", type: "text", text: { body: text } }] });
const chatOf = async (phone: string) => (await ok<ChatSummary[]>(call("GET", `/tenants/${site}/chats`, { as: OWNER }))).find((c) => c.phone === phone && c.channel === "whatsapp")!;
const open = async (phone: string) => ok<Chat>(call("GET", `/tenants/${site}/chats/${(await chatOf(phone)).id}`, { as: OWNER }));
const visitor = () => `visitor_${String(++n).padStart(32, "0")}`;

beforeAll(async () => {
  Object.assign(process.env, { META_APP_SECRET: "test-app-secret", META_VERIFY_TOKEN: "verify-me", VOICE_WEBHOOK_SECRET: "voice-secret", JOBS_SECRET: "jobs-secret" });
  const codes = new Map<string, string>();
  vi.spyOn(console, "log").mockImplementation((l: unknown) => { const m = /code for (\S+): (\d{6})/.exec(String(l)); if (m) codes.set(m[1]!, m[2]!); });
  vi.spyOn(console, "error").mockImplementation(() => {});
  db = await openDb(); g.__accelsmbDb = Promise.resolve(db);
  await migrate(db, join(import.meta.dirname, "../../../packages/db/migrations")); await seedSample(db);
  site = (await sql<{ id: string }>("select id from tenants where slug = 'demo-biryani'"))[0]!.id; other = (await sql<{ id: string }>("select id from tenants where slug = 'demo-salon'"))[0]!.id;
  for (const p of [OWNER, OWNER2, ADMIN]) { await call("POST", "/auth/code", { body: { phone: p } }); tokens[p] = (await ok<{ token: string }>(call("POST", "/auth/verify", { body: { phone: p, code: codes.get(p), client: "mobile" } }))).token; }
  await ok(call("PATCH", `/tenants/${site}`, { as: ADMIN, body: { whatsappPhoneNumberId: NUMBER, voiceAgentId: "11111111-1111-4111-8111-111111111111", voiceNumber: "+918000000001" } }));
});
afterEach(() => { delete g.__accelsmbLlm; vi.unstubAllGlobals(); });
afterAll(() => db.close());

describe("chatbot on WhatsApp (BOT-01)", () => {
  it("accepts only events signed by Meta", async () => {
    expect((await whatsapp({ messages: [] }, "wrong")).status).toBe(403);
    expect((await call("POST", "/webhooks/whatsapp", { body: {} })).status).toBe(403);
    expect((await call("GET", "/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=no&hub.challenge=5")).status).toBe(403);
    expect(await (await call("GET", "/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=5")).text()).toBe("5");
  });
  it("answers from the client's own price list, saves the customer, and is marked as a test", async () => {
    await ok(says("+919830000001", "What is the price of Mutton Biryani?"));
    const c = await open("+919830000001");
    expect(c.name).toBe("Asha"); expect(c.messages.map((m) => m.author)).toEqual(["customer", "ai"]);
    expect(c.messages[1]!.body).toContain("₹380"); expect(c.messages[1]!.status).toBe("test");
    expect((await sql("select 1 from knowledge_chunks where tenant_id = $1", [other])).length).toBe(0);
  });
  it("follows a price or stock change in the very next answer", async () => {
    const [i] = await sql<{ id: string }>("select id from catalog_items where name = 'Firni'");
    await ok(call("PUT", `/tenants/${site}/catalog/${i!.id}/stock`, { as: OWNER, body: { inStock: false } }));
    await ok(says("+919830000001", "Do you have firni?"));
    expect((await open("+919830000001")).messages.at(-1)!.body).toContain("not available today");
  });
  it("handles a repeated event once", async () => {
    await ok(says("+919830000002", "timings?", "wamid.same")); await ok(says("+919830000002", "timings?", "wamid.same"));
    expect((await open("+919830000002")).messages).toHaveLength(2);
  });
  it("ignores numbers that belong to no client", async () => {
    const before = await sql("select 1 from messages");
    const raw = JSON.stringify({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "999" }, messages: [{ id: "x", from: "919830000009", type: "text", text: { body: "hi" } }] } }] }] });
    expect((await call("POST", "/webhooks/whatsapp", { raw, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", "test-app-secret").update(raw).digest("hex")}` } })).status).toBe(200);
    expect(await sql("select 1 from messages")).toHaveLength(before.length);
  });
  it("calls the team when it cannot answer, or a person is wanted", async () => {
    await ok(says("+919830000003", "I want to speak to the manager"));
    expect(await chatOf("+919830000003")).toMatchObject({ needsHuman: true, mode: "ai", unread: 1 });
    expect((await chatOf("+919830000003")).summary.split("\n")).toHaveLength(2);
  });
  it("still tells the customer a person will come when the AI is down", async () => {
    g.__accelsmbLlm = { ...practiceLlm, answer: async () => { throw new Error("down"); } };
    await ok(says("+919830000004", "price of veg biryani"));
    expect((await open("+919830000004")).messages.at(-1)).toMatchObject({ author: "ai", body: expect.stringContaining("team") });
    expect((await chatOf("+919830000004")).needsHuman).toBe(true);
  });
  it("stops everything automatic after STOP, but still answers questions", async () => {
    await ok(says("+919830000005", "timings?")); await ok(says("+919830000005", "STOP"));
    const [l] = await sql<{ opted_out: boolean; id: string }>("select id, opted_out from leads_crm where phone = '+919830000005'");
    expect(l!.opted_out).toBe(true);
    expect(await sql("select 1 from followups where lead_id = $1 and status = 'scheduled'", [l!.id])).toHaveLength(0);
    await ok(says("+919830000005", "what are the timings?"));
    expect((await open("+919830000005")).messages.at(-1)!.body).toMatch(/11 am to 10 pm/);
    expect(await sql("select 1 from followups where lead_id = $1 and status = 'scheduled'", [l!.id])).toHaveLength(0);
    expect((await call("POST", `/tenants/${site}/leads/${l!.id}/review`, { as: OWNER })).status).toBe(409);
  });
  it("records delivery states and never goes backwards", async () => {
    await sql("update messages set provider_id = 'wamid.out', status = 'sent' where id = (select id from messages where author = 'ai' limit 1)");
    for (const status of ["read", "delivered"]) await ok(whatsapp({ statuses: [{ id: "wamid.out", status }] }));
    expect((await sql<{ status: string }>("select status from messages where provider_id = 'wamid.out'"))[0]!.status).toBe("read");
  });
});

describe("voice notes (BOT-02)", () => {
  const note = (from: string) => whatsapp({ contacts: [], messages: [{ id: `wamid.${++n}`, from: from.slice(1), type: "audio", audio: { id: "555", mime_type: "audio/ogg; codecs=opus", voice: true } }] });
  it("writes down what was said and answers in that language", async () => {
    Object.assign(process.env, { META_GRAPH_VERSION: "v0", META_WA_ACCESS_TOKEN: "test" });
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (u: string | URL, init?: RequestInit) => {
      const url = String(u);
      if (url.endsWith("/555")) return Response.json({ url: "https://lookaside.fbsbx.com/x", mime_type: "audio/ogg; codecs=opus", file_size: 3 });
      if (url.startsWith("https://lookaside.fbsbx.com/")) return new Response(new Uint8Array([1, 2, 3]));
      sent.push(String(init?.body)); return Response.json({ messages: [{ id: "wamid.sent" }] });
    });
    let mime = "";
    g.__accelsmbLlm = { ...practiceLlm, transcribe: async (_, m) => { mime = m; return { value: "मटन बिरयानी कितने की है?", tokensIn: 1000, tokensOut: 100 }; }, answer: async (q) => ({ value: { reply: q.turns.at(-1)!.text.includes("मटन") ? "₹380" : "?", locale: "hi", handoff: false, summary: "a\nb" }, tokensIn: 1000, tokensOut: 100 }) };
    await ok(note("+919830000010"));
    delete process.env.META_GRAPH_VERSION; delete process.env.META_WA_ACCESS_TOKEN;
    const c = await open("+919830000010");
    expect(mime).toBe("audio/ogg"); expect(c.messages[0]).toMatchObject({ kind: "audio", body: "मटन बिरयानी कितने की है?" });
    expect(c.messages[1]).toMatchObject({ body: "₹380", status: "sent" }); expect(JSON.parse(sent[0]!)).toMatchObject({ to: "919830000010", text: { body: "₹380" } });
    expect((await sql<{ c: string }>("select cost_paise as c from usage_ledger where metric = 'llm_tokens'"))[0]!.c).toBe("10.2179"); // 2,000 in at $0.30/M + 200 out at $2.50/M, at 92.89
  });
  it("hands a note it cannot hear to the team", async () => { await ok(note("+919830000011")); expect((await chatOf("+919830000011")).needsHuman).toBe(true); });
});

describe("inbox and take-over (BOT-03)", () => {
  it("lets a person take over, keeps the AI quiet, and gives the chat back", async () => {
    await ok(says("+919830000020", "timings?"));
    const { id } = await chatOf("+919830000020"), path = `/tenants/${site}/chats/${id}`;
    expect(await ok<Chat>(call("PUT", `${path}/mode`, { as: OWNER, body: { mode: "human" } }))).toMatchObject({ mode: "human", needsHuman: false });
    await ok(says("+919830000020", "and the price of firni?"));
    expect((await open("+919830000020")).messages.at(-1)!.author).toBe("customer");
    expect((await ok<Chat>(call("POST", `${path}/messages`, { as: OWNER, body: { text: "It is 90 rupees" } }))).messages.at(-1)).toMatchObject({ author: "staff", body: "It is 90 rupees" });
    await ok(call("PUT", `${path}/mode`, { as: OWNER, body: { mode: "ai" } })); await ok(says("+919830000020", "price of veg biryani?"));
    expect((await open("+919830000020")).messages.at(-1)!.author).toBe("ai");
  });
  it("throws away an AI reply if a person takes over while it is being written", async () => {
    let id = "";
    g.__accelsmbLlm = { ...practiceLlm, answer: async (q) => { id = (await sql<{ id: string }>("select id from conversations where external_id = '+919830000021'"))[0]!.id; await ok(call("POST", `/tenants/${site}/chats/${id}/messages`, { as: OWNER, body: { text: "I am here" } })); return practiceLlm.answer(q); } };
    await ok(says("+919830000021", "timings?"));
    expect((await open("+919830000021")).messages.map((m) => m.author)).toEqual(["customer", "staff"]);
  });
  it("answers once when the customer writes again while the AI is thinking", async () => {
    let first = true;
    g.__accelsmbLlm = { ...practiceLlm, answer: async (q) => { if (first) { first = false; await says("+919830000022", "price of veg biryani?"); } return practiceLlm.answer(q); } };
    await ok(says("+919830000022", "timings?"));
    const c = await open("+919830000022");
    expect(c.messages.map((m) => m.author)).toEqual(["customer", "customer", "ai"]); expect(c.messages[2]!.body).toContain("₹220");
  });
  it("refuses a free WhatsApp reply after 24 hours", async () => {
    await sql("update conversations set last_customer_at = now() - interval '25 hours' where external_id = '+919830000020'");
    const r = await call("POST", `/tenants/${site}/chats/${(await chatOf("+919830000020")).id}/messages`, { as: OWNER, body: { text: "hello" } });
    expect(r.status).toBe(409); expect(((await r.json()) as { error: { code: string } }).error.code).toBe("window_closed");
  });
  it("finishes a reply that a crash left behind", async () => {
    await sql("update conversations set reply_due_at = now() - interval '5 minutes', mode = 'ai' where external_id = '+919830000002'");
    expect((await runJobs()).replies).toBe(1);
    expect((await open("+919830000002")).messages.filter((m) => m.author === "ai")).toHaveLength(2);
  });
  it("never shows a chat to another client", async () => {
    const { id } = await chatOf("+919830000001");
    expect((await call("GET", `/tenants/${other}/chats/${id}`, { as: OWNER2 })).status).toBe(404);
    expect((await call("POST", `/tenants/${other}/chats/${id}/messages`, { as: OWNER2, body: { text: "x" } })).status).toBe(404);
  });
});

describe("website chat", () => {
  it("answers a visitor, and joins their known history once they leave a number", async () => {
    const v = visitor();
    const c = await ok<VisitorChat>(call("POST", `/site/${site}/chat`, { body: { visitor: v, text: "Do you deliver?" } }));
    expect(c.messages.map((m) => m.author)).toEqual(["customer", "ai"]); expect(c.messages[1]!.body).toMatch(/5 km/);
    expect(await ok<VisitorChat>(call("POST", `/site/${site}/chat/contact`, { body: { visitor: v, name: "Someone else", phone: "98300 00001", consent: true } }))).toMatchObject({ hasPhone: true });
    const lead = (await ok<Lead[]>(call("GET", `/tenants/${site}/leads`, { as: OWNER }))).filter((l) => l.phone === "+919830000001");
    expect(lead).toHaveLength(1); expect(lead[0]!.name).toBe("Asha"); // a stranger cannot rename a known customer
    expect((await ok<LeadDetail>(call("GET", `/tenants/${site}/leads/${lead[0]!.id}`, { as: OWNER }))).chats.map((x) => x.channel).sort()).toEqual(["web", "whatsapp"]);
  });
  it("shows a chat only to the browser that holds its key", async () => {
    const v = visitor();
    await ok(call("POST", `/site/${site}/chat`, { body: { visitor: v, text: "timings?" } }));
    expect((await ok<VisitorChat>(call("POST", `/site/${site}/chat/sync`, { body: { visitor: visitor() } }))).messages).toHaveLength(0);
    expect((await ok<VisitorChat>(call("POST", `/site/${other}/chat/sync`, { body: { visitor: v } }))).messages).toHaveLength(0);
    expect(JSON.stringify(await sql("select external_id from conversations"))).not.toContain(v);
  });
  it("slows down a flood", async () => {
    const v = visitor(), codes = [];
    for (let i = 0; i < 9; i++) codes.push((await call("POST", `/site/${site}/chat`, { body: { visitor: v, text: "hi" } })).status);
    expect(codes).toEqual([...Array<number>(8).fill(200), 429]);
  });
  it("is closed for a suspended client or a client without the module", async () => {
    await sql("update tenants set status = 'suspended' where id = $1", [other]);
    expect((await call("POST", `/site/${other}/chat`, { body: { visitor: visitor(), text: "hi" } })).status).toBe(404);
    await sql("update tenants set status = 'active', modules = modules || '{\"chatbot\":false}' where id = $1", [other]);
    expect((await call("POST", `/site/${other}/chat`, { body: { visitor: visitor(), text: "hi" } })).status).toBe(404);
  });
});

describe("voice agent and missed calls (VOC-01, VOC-02)", () => {
  const secret = { "x-accelsmb-secret": "voice-secret" };
  const bolna = (o: object, headers: Record<string, string> = secret) => call("POST", "/webhooks/voice/bolna", { headers, body: { id: "c1", agent_id: "11111111-1111-4111-8111-111111111111", status: "completed", conversation_duration: 42, transcript: "assistant: Hello\nuser: I need 20 plates", summary: null, total_cost: 4, telephony_data: { call_type: "inbound", from_number: "+919830000030", to_number: "+918000000001" }, ...o } });
  it("refuses a caller without the secret", async () => { expect((await bolna({}, {})).status).toBe(403); expect((await bolna({}, { "x-accelsmb-secret": "no" })).status).toBe(403); });
  it("saves the finished call once, with a summary and a WhatsApp message", async () => {
    await ok(bolna({ status: "in-progress" })); expect(await sql("select 1 from calls")).toHaveLength(0);
    await ok(bolna({})); await ok(bolna({}));
    expect(await sql("select outcome, duration_seconds, summary, recovered from calls")).toEqual([{ outcome: "answered", duration_seconds: 42, summary: "assistant: Hello\nuser: I need 20 plates", recovered: false }]);
    expect((await open("+919830000030")).messages.map((m) => [m.kind, m.status])).toEqual([["template", "test"]]);
    expect(await sql("select cost_paise from usage_ledger where metric = 'voice_seconds'")).toEqual([{ cost_paise: "371.5600" }]);
  });
  it("messages a missed caller within 5 seconds, once for repeated tries", async () => {
    const from = "+919830000031", start = Date.now();
    await ok(bolna({ id: "c2", status: "no-answer", conversation_duration: 0, transcript: "", telephony_data: { call_type: "inbound", from_number: from, to_number: "x" } }));
    expect(Date.now() - start).toBeLessThan(5000);
    expect((await open(from)).messages[0]!.body).toContain("Sorry we missed your call");
    await ok(call("POST", "/webhooks/voice/missed", { headers: secret, body: { callId: "e1", from, to: "+918000000001" } }));
    expect((await open(from)).messages).toHaveLength(1); expect(await sql("select 1 from calls where phone = $1", [from])).toHaveLength(2);
    expect(await sql("select 1 from followups f join leads_crm l on l.id = f.lead_id where l.phone = $1", [from])).toHaveLength(0); // calling is not agreeing to offers
  });
});

describe("follow-ups (CRM-02)", () => {
  const phone = "+919830000040", day = 86_400_000;
  const plan = () => sql<{ step: number; status: string }>("select f.step, f.status from followups f join leads_crm l on l.id = f.lead_id where l.phone = $1 order by step", [phone]);
  it("sends day 1, then stops for good once the customer replies", async () => {
    await ok(says(phone, "price of veg biryani?"));
    expect((await plan()).map((f) => f.status)).toEqual(["scheduled", "scheduled", "scheduled"]);
    await runJobs(new Date(Date.now() + 2 * day)); await runJobs(new Date(Date.now() + 2 * day));
    expect((await plan()).map((f) => f.status)).toEqual(["sent", "scheduled", "scheduled"]);
    expect((await open(phone)).messages.filter((m) => m.kind === "template")).toHaveLength(1);
    await ok(says(phone, "yes, still interested"));
    expect((await plan()).map((f) => f.status)).toEqual(["sent", "cancelled", "cancelled"]);
  });
  it("stops when the enquiry is won, and asks for a review two hours later", async () => {
    await ok(says("+919830000041", "timings?"));
    const lead = (await ok<Lead[]>(call("GET", `/tenants/${site}/leads`, { as: OWNER }))).find((l) => l.phone === "+919830000041")!;
    await ok(call("PATCH", `/tenants/${site}/leads/${lead.id}`, { as: OWNER, body: { stage: "won" } }));
    const d = await ok<LeadDetail>(call("GET", `/tenants/${site}/leads/${lead.id}`, { as: OWNER }));
    expect(d.followups.every((f) => f.status === "cancelled")).toBe(true); expect(d.reviews).toHaveLength(1);
    expect((await runJobs()).reviews).toBe(0); expect((await runJobs(new Date(Date.now() + 2.1 * 3_600_000))).reviews).toBe(1);
    expect((await open("+919830000041")).messages.at(-1)!.body).toMatch(/\/demo-biryani\/review\/[\w-]{24}/);
  });
});

describe("reviews (CRM-03)", () => {
  it("opens a private ticket for 1 to 3 stars, none for 4 or 5", async () => {
    const [r] = await sql<{ token: string }>("select token from reviews where status = 'requested'");
    expect((await call("POST", `/site/${site}/rate`, { body: { token: "x".repeat(24), rating: 1 } })).status).toBe(404);
    expect((await call("POST", `/site/${other}/rate`, { body: { token: r!.token, rating: 1 } })).status).toBe(404);
    expect(await ok(call("POST", `/site/${site}/rate`, { body: { token: r!.token, rating: 5 } }))).toEqual({ ticket: false });
    expect(await ok(call("POST", `/site/${site}/rate`, { body: { token: r!.token, rating: 2, comment: "Cold food" } }))).toEqual({ ticket: true });
    const [f] = await ok<{ id: string; ticket: string; comment: string }[]>(call("GET", `/tenants/${site}/feedback`, { as: OWNER }));
    expect(f).toMatchObject({ ticket: "open", comment: "Cold food", rating: 2 });
    expect(await ok(call("GET", "/home", { as: OWNER }))).toMatchObject({ tickets: 1 });
    await ok(call("POST", `/tenants/${site}/feedback/${f!.id}/close`, { as: OWNER }));
    expect(await ok(call("GET", "/home", { as: OWNER }))).toMatchObject({ tickets: 0 });
  });
  it("cannot be changed more than a day later", async () => {
    const [r] = await sql<{ id: string; token: string; rated_at: Date }>("select id, token, rated_at from reviews where status = 'rated' and rating = 2");
    await sql("update reviews set rated_at = now() - interval '25 hours' where id = $1", [r!.id]);
    expect((await call("POST", `/site/${site}/rate`, { body: { token: r!.token, rating: 5 } })).status).toBe(404);
    await sql("update reviews set rated_at = $2 where id = $1", [r!.id, r!.rated_at]);
  });
});

describe("9 PM summary (ANA-01)", () => {
  it("is made once a day, only after 9 PM Indian time", async () => {
    const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    await sql("delete from daily_briefs"); // earlier tests moved the clock past 9 PM
    expect((await runJobs(new Date(`${today}T20:59:00+05:30`))).briefs).toBe(0);
    const live = (await sql("select 1 from tenants where status <> 'suspended'")).length;
    expect((await runJobs(new Date(`${today}T21:00:00+05:30`))).briefs).toBe(live);
    expect((await runJobs(new Date(`${today}T21:01:00+05:30`))).briefs).toBe(0);
    const h = await ok<{ business: { brief: { day: string; data: Record<string, number> } } }>(call("GET", "/home", { as: OWNER }));
    expect(h.business.brief).toMatchObject({ day: today, data: { missedCalls: 2, calls: 3, recovered: 1, reviews: 1, averageRating: 2 } });
  });
  it("lets a scheduler in only with its secret", async () => { expect((await call("POST", "/jobs/run")).status).toBe(403); expect((await call("POST", "/jobs/run", { headers: { "x-accelsmb-secret": "jobs-secret" } })).status).toBe(200); });
  it("takes another time only on a practice copy, never on a live site", async () => {
    const odd = () => call("POST", "/jobs/run?at=nonsense", { headers: { "x-accelsmb-secret": "jobs-secret" } });
    expect((await odd()).status).toBe(400);
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("ACCELSMB_LOCAL", "");
    try { expect((await odd()).status).toBe(200); } finally { vi.unstubAllEnvs(); }
  });
});

describe("website content and audit (WEB-01, WEB-02)", () => {
  it("turns an uploaded picture into a small WebP, and refuses other files", async () => {
    const { default: sharp } = await import("sharp");
    const png = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#884422" } }).png().toBuffer();
    const { id } = await ok<{ id: string }>(call("POST", `/tenants/${site}/media`, { as: ADMIN, body: { kind: "hero", alt: "Our kitchen", data: png.toString("base64") } }));
    const r = await call("GET", `/media/${id}`);
    expect(r.headers.get("content-type")).toBe("image/webp"); expect(await sharp(Buffer.from(await r.arrayBuffer())).metadata()).toMatchObject({ format: "webp", width: 1600 });
    expect((await call("POST", `/tenants/${site}/media`, { as: ADMIN, body: { kind: "hero", alt: "x y", data: Buffer.from("<svg/>").toString("base64") } })).status).toBe(400);
    expect((await call("POST", `/tenants/${site}/media`, { as: OWNER, body: { kind: "hero", alt: "x y", data: "" } })).status).toBe(403);
  });
  it("reads robots rules the way search engines do", () => {
    expect(blocked("User-agent: *\nDisallow: /admin", "Googlebot")).toBe(false); expect(blocked("User-agent: *\nDisallow: /", "Googlebot")).toBe(true);
    expect(blocked("User-agent: GPTBot\nUser-agent: PerplexityBot\nDisallow: /\n\nUser-agent: *\nAllow: /", "PerplexityBot")).toBe(true); expect(blocked("User-agent: GPTBot\nDisallow: /", "Googlebot")).toBe(false);
  });
  it("scores a poor site low and names what is wrong", async () => {
    const r = await auditSite("https://x.example/shop", { name: "Shop", phone: "+911234567890", social: 0 }, async (u) => (u.endsWith("robots.txt") ? new Response("User-agent: *\nDisallow: /") : u.endsWith(".xml") || u.endsWith(".txt") ? new Response("", { status: 404 }) : new Response("<html><body><h1>a</h1><h1>b</h1></body></html>")));
    const of = (id: string) => r.findings.find((f) => f.id === id);
    expect(of("SEO-CRAWL-ROBOTS")).toMatchObject({ status: "fail", severity: "critical" }); expect(of("SEO-ONPAGE-TITLE-MISSING")!.status).toBe("fail"); expect(of("SEO-TECH-CWV")!.status).toBe("not_assessed");
    expect(r.scores.find((s) => s.skill === "seo-audit")!.score).toBeLessThan(60); expect(r.scores.find((s) => s.skill === "geo-audit")!.score).toBeLessThan(70); expect(r.total).toBe(71);
  });
});

describe("Gemini requests", () => {
  it("sends the documented shape and refuses an unusable answer", async () => {
    const seen: { url: string; body: Record<string, unknown>; key: string }[] = [];
    let text = JSON.stringify({ reply: " Hi ", locale: "en", handoff: false, summary: "s" });
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      seen.push({ url, body: JSON.parse(String(init.body)), key: (init.headers as Record<string, string>)["x-goog-api-key"]! });
      return Response.json(url.includes("embed") ? { embedding: { values: Array(768).fill(0.1) } } : { candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, thoughtsTokenCount: 2 } });
    });
    const llm = gemini("k", "gemini-3.5-flash-lite", "gemini-embedding-2"), q = { business: "B", facts: ["F1"], turns: [{ from: "customer" as const, text: "hello" }], fallback: "en" as const };
    expect(await llm.answer(q)).toEqual({ value: { reply: "Hi", locale: "en", handoff: false, summary: "s" }, tokensIn: 10, tokensOut: 5 });
    await llm.embed(["x"], "query");
    expect(seen[0]!.url).not.toContain("key="); expect(seen[0]).toMatchObject({ key: "k", body: { contents: [{ role: "user" }], generationConfig: { responseMimeType: "application/json" } } });
    expect(seen[1]!.body).toMatchObject({ output_dimensionality: 768, content: { parts: [{ text: "task: search result | query: x" }] } });
    text = JSON.stringify({ reply: "", locale: "en" }); await expect(llm.answer(q)).rejects.toThrow(/unusable/);
  });
});
