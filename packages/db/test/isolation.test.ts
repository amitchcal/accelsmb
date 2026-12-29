import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { VERIFY_SQL, migrate, openDb, seedSample, type Db } from "../src/index.ts";

// Runs on PostgreSQL inside Node. Set TEST_DATABASE_URL (an EMPTY, throwaway database) to run the same tests on a server.
let db: Db, a: string, b: string;
const op = (tenantId: string) => ({ role: "owner" as const, tenantId });
const shop = (tenantId: string) => ({ role: "operator" as const, tenantId });
const REACH = ["site_visits", "search_checks", "baselines", "organisations", "organisation_touches", "outreach_settings", "outreach_campaigns", "outreach_members", "outreach_mails"];
const admin = { role: "agency_admin" as const, tenantId: null };
const TENANT_TABLES = ["nodes", "catalog_items", "node_inventory", "leads_crm", "knowledge_chunks", "orders", "fulfillments", "order_events", "push_subscriptions", "tenant_users", "faqs", "media", "conversations", "messages", "calls", "followups", "reviews", "daily_briefs", "site_audits", "payments", "riders",
  "source_links", "coupons", "reward_ledger", "campaigns", "campaign_recipients", "sequences", "sequence_enrolments", "emails", "nudges", "change_requests", "resources", "appointments", "memberships", "checkins", "progress_notes", "bills", "stock_batches", "customer_files", "connections", "google_reviews", "google_posts", "pos_sales", "reports", "call_requests", "shifts", "cash_closes", "holdings", "applications", "content_items", "content_photos", "content_visits", "content_photo_asks", "content_settings", "search_results", ...REACH];
// These may be added to but not rewritten, so an update is refused outright.
const FIXED = ["daily_briefs", "site_audits", "reward_ledger", "reports", "pos_sales", "cash_closes", "checkins", "progress_notes", "search_checks", "organisation_touches"];

beforeAll(async () => {
  db = await openDb(process.env.TEST_DATABASE_URL ? { url: process.env.TEST_DATABASE_URL } : {});
  await migrate(db, join(import.meta.dirname, "../migrations"));
  await seedSample(db);
  const t = await db.system((tx) => tx.query<{ id: string }>("select id from tenants order by slug"));
  a = t[0]!.id; b = t[1]!.id;
  await db.system(async (tx) => {
    for (const id of [a, b]) {
      const [n] = await tx.query<{ id: string }>("select id from nodes where tenant_id=$1", [id]);
      const [i] = await tx.query<{ id: string }>("select id from catalog_items where tenant_id=$1 limit 1", [id]);
      const [u] = await tx.query<{ id: string }>("select id from tenant_users where tenant_id=$1 order by role = 'owner' desc limit 1", [id]);
      await tx.query("insert into node_inventory (tenant_id,node_id,item_id) values ($1,$2,$3)", [id, n!.id, i!.id]);
      await tx.query("insert into knowledge_chunks (tenant_id,source,content,embedding) values ($1,'faq','x',array_fill(0.1, array[768])::vector)", [id]);
      const [o] = await tx.query<{ id: string }>("insert into orders (tenant_id,node_id,channel,payment_mode) values ($1,$2,'pwa','cod') returning id", [id, n!.id]);
      await tx.query("insert into fulfillments (tenant_id,order_id) values ($1,$2)", [id, o!.id]);
      await tx.query("insert into payments (tenant_id,order_id,provider,provider_order_id,amount_paise) values ($1,$2,'practice',$3,100)", [id, o!.id, `p-${id}`]);
      await tx.query("insert into riders (tenant_id,name,phone) values ($1,'x','+916000000092')", [id]);
      await tx.query("insert into tenant_secrets (tenant_id,razorpay_key_id) values ($1,'x')", [id]);
      await tx.query("insert into order_events (tenant_id,order_id,event_type) values ($1,$2,'placed')", [id, o!.id]);
      await tx.query("insert into push_subscriptions (tenant_id,user_id,endpoint,keys) values ($1,$2,$3,'{}')", [id, u!.id, `https://x/${id}`]);
      const [l] = await tx.query<{ id: string }>("insert into leads_crm (tenant_id,phone,source) values ($1,'+916000000091','x') returning id", [id]);
      const [c] = await tx.query<{ id: string }>("insert into conversations (tenant_id,lead_id,channel,external_id) values ($1,$2,'whatsapp','+916000000091') returning id", [id, l!.id]);
      await tx.query("insert into messages (tenant_id,conversation_id,author,status) values ($1,$2,'customer','received')", [id, c!.id]);
      await tx.query("insert into calls (tenant_id,lead_id,provider,provider_call_id,direction,outcome) values ($1,$2,'x',$3,'inbound','missed')", [id, l!.id, id]);
      await tx.query("insert into followups (tenant_id,lead_id,step,due_at) values ($1,$2,1,now())", [id, l!.id]);
      await tx.query("insert into reviews (tenant_id,lead_id,token) values ($1,$2,$3)", [id, l!.id, id]);
      await tx.query("insert into faqs (tenant_id,question,answer) values ($1,'q','a')", [id]);
      await tx.query("insert into media (tenant_id,kind,width,height,bytes) values ($1,'hero',1,1,'x')", [id]);
      await tx.query("insert into daily_briefs (tenant_id,day,data) values ($1,'2026-01-01','{}')", [id]);
      await tx.query("insert into site_audits (tenant_id,result) values ($1,'{}')", [id]);
      const add = async (sql: string, more: unknown[] = []) => (await tx.query<{ id: string }>(`${sql} returning id`, [id, ...more]))[0]!.id;
      await add("insert into source_links (tenant_id,code,label,medium,target) values ($1,'test1','x','qr','site')");
      await add("insert into coupons (tenant_id,code,label,kind,value) values ($1,'TEST1','x','flat',100)");
      await add("insert into reward_ledger (tenant_id,lead_id,points,reason,ref) values ($1,$2,1,'x','x')", [l!.id]);
      const camp = await add("insert into campaigns (tenant_id,name,template) values ($1,'x','x')");
      await add("insert into campaign_recipients (tenant_id,campaign_id,lead_id) values ($1,$2,$3)", [camp, l!.id]);
      const seq = await add("insert into sequences (tenant_id,name,steps) values ($1,'x','[1]')");
      await add("insert into sequence_enrolments (tenant_id,sequence_id,lead_id,next_at) values ($1,$2,$3,now())", [seq, l!.id]);
      await add("insert into emails (tenant_id,lead_id,to_address,subject,body,token) values ($1,$2,'x','x','x',gen_random_uuid()::text)", [l!.id]);
      await add("insert into nudges (tenant_id,lead_id,kind,ref,template,due_at) values ($1,$2,'x','x','x',now())", [l!.id]);
      await add("insert into change_requests (tenant_id,body) values ($1,'x')");
      const res = await add("insert into resources (tenant_id,node_id,name,kind) values ($1,$2,'x','appointment')", [n!.id]);
      await add("insert into appointments (tenant_id,node_id,resource_id,day,name,phone,token) values ($1,$2,$3,'2026-01-01','x','x',gen_random_uuid()::text)", [n!.id, res]);
      await add("insert into memberships (tenant_id,lead_id,plan,price_paise,months,starts_on,expires_on) values ($1,$2,'x',1,1,'2026-01-01','2026-02-01')", [l!.id]);
      await add("insert into holdings (tenant_id,lead_id,category,product) values ($1,$2,'loans','x')", [l!.id]);
      await add("insert into applications (tenant_id,lead_id,category,product) values ($1,$2,'loans','x')", [l!.id]);
      await add("insert into checkins (tenant_id,lead_id,day) values ($1,$2,'2026-01-01')", [l!.id]);
      await add("insert into progress_notes (tenant_id,lead_id,title) values ($1,$2,'x')", [l!.id]);
      await add("insert into bills (tenant_id,kind,title,total_paise,token) values ($1,'invoice','x',1,gen_random_uuid()::text)");
      await add("insert into stock_batches (tenant_id,node_id,item_id,quantity) values ($1,$2,$3,1)", [n!.id, i!.id]);
      await add("insert into customer_files (tenant_id,kind,mime,bytes) values ($1,'photo','x','x')");
      await add("insert into connections (tenant_id,provider) values ($1,'google')");
      await add("insert into google_reviews (tenant_id,google_id,rating,reviewed_at) values ($1,'x',5,now())");
      await add("insert into google_posts (tenant_id,summary) values ($1,'x')");
      await add("insert into pos_sales (tenant_id,node_id,provider,external_id,channel,total_paise,sold_at) values ($1,$2,'x','x','other',1,now())", [n!.id]);
      await add("insert into reports (tenant_id,kind,starts_on,data) values ($1,'weekly','2026-01-05','{}')");
      await add("insert into call_requests (tenant_id,lead_id,purpose) values ($1,$2,'x')", [l!.id]);
      await add("insert into shifts (tenant_id,node_id,user_id) values ($1,$2,$3)", [n!.id, u!.id]);
      const photo = await add("insert into content_photos (tenant_id,width,height,bytes) values ($1,1,1,'x')");
      const post = await add("insert into content_items (tenant_id,title,kind,channel,day,photo_id) values ($1,'x','post','facebook','2026-01-01',$2)", [photo]);
      await tx.query("insert into content_visits (tenant_id,content_id,day,visits) values ($1,$2,'2026-01-01',1)", [id, post]);
      await add("insert into content_photo_asks (tenant_id,week,wanted) values ($1,'2026-01-05','[]')");
      await tx.query("insert into content_settings (tenant_id) values ($1)", [id]);
      await tx.query("insert into search_results (tenant_id,day,page,clicks,views,position) values ($1,'2026-01-01','/',1,2,3)", [id]);
      await add("insert into cash_closes (tenant_id,node_id,day,expected_paise,counted_paise) values ($1,$2,'2026-01-01',1,1)", [n!.id]);
      await tx.query("insert into site_visits (tenant_id,day,medium) values ($1,'2026-01-01','maps')", [id]); await tx.query("insert into baselines (tenant_id) values ($1)", [id]); await tx.query("insert into outreach_settings (tenant_id) values ($1)", [id]);
      await add("insert into search_checks (tenant_id,place,question,found,checked_on) values ($1,'google','x',true,'2026-01-01')");
      const org = await add("insert into organisations (tenant_id,name) values ($1,'x')"), cold = await add("insert into outreach_campaigns (tenant_id,name,steps) values ($1,'x','[1]')");
      await add("insert into organisation_touches (tenant_id,organisation_id,kind) values ($1,$2,'call')", [org]);
      await add("insert into outreach_members (tenant_id,campaign_id,organisation_id) values ($1,$2,$3)", [cold, org]);
      await add("insert into outreach_mails (tenant_id,campaign_id,organisation_id,step,to_address,subject,body,token,message_id) values ($1,$2,$3,0,'x','x','x',gen_random_uuid()::text,gen_random_uuid()::text)", [cold, org]);
    }
  });
});
afterAll(() => db.close());

describe("each client's data is separate", () => {
  it.each(TENANT_TABLES)("%s: shows a client only its own rows", async (t) => {
    const rows = await db.as(op(a), (tx) => tx.query<{ tenant_id: string }>(`select tenant_id from ${t}`));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.tenant_id === a)).toBe(true);
    const all = await db.as(admin, (tx) => tx.query<{ tenant_id: string }>(`select distinct tenant_id from ${t} where tenant_id is not null`));
    expect(all.length).toBeGreaterThan(1);
  });
  it.each(TENANT_TABLES.filter((t) => !FIXED.includes(t)))("%s: cannot change another client's rows", async (t) => {
    expect(await db.as(op(a), (tx) => tx.query(`update ${t} set tenant_id = tenant_id where tenant_id = $1 returning 1`, [b]))).toHaveLength(0);
  });
  it("cannot add a row for another client", async () => {
    await expect(db.as(op(a), (tx) => tx.query("insert into catalog_items (tenant_id,name,category,price_paise) values ($1,'x','x',1)", [b]))).rejects.toThrow(/row-level security/);
  });
  it("cannot link its stock to another client's item, even as the agency", async () => {
    await expect(db.as(admin, (tx) => tx.query("insert into node_inventory (tenant_id,node_id,item_id) select $1, (select id from nodes where tenant_id=$1 limit 1), (select id from catalog_items where tenant_id=$2 limit 1)", [a, b]))).rejects.toThrow(/foreign key/);
  });
  it("cannot attach a message to another client's chat, even as the agency", async () => {
    await expect(db.as(admin, (tx) => tx.query("insert into messages (tenant_id,conversation_id,author,status) select $1, id, 'staff', 'sent' from conversations where tenant_id=$2", [a, b]))).rejects.toThrow(/foreign key/);
  });
  it("cannot erase what was said or reported", async () => {
    for (const t of ["messages", "calls", "reviews", "daily_briefs"]) await expect(db.as(op(a), (tx) => tx.query(`delete from ${t}`)), t).rejects.toThrow(/permission denied/);
    for (const t of FIXED) await expect(db.as(op(a), (tx) => tx.query(`update ${t} set tenant_id = tenant_id`)), t).rejects.toThrow(/permission denied/);
  });
  it("the agency's own records are invisible to every client", async () => {
    await db.system(async (tx) => { await tx.query("insert into prospects (name, source) values ('x','manual')"); await tx.query("insert into agency_settings (data) values ('{}')"); await tx.query("insert into quota_alerts values ($1,'2026-01-01','soft')", [a]); });
    await db.system((tx) => tx.query("insert into prospect_audits (prospect_id, token, answers) select id, 'x', '{}' from prospects limit 1"));
    for (const t of ["prospects", "agency_settings", "quota_alerts", "prospect_audits"]) { expect(await db.as(op(a), (tx) => tx.query(`select 1 from ${t}`)), t).toHaveLength(0); expect((await db.as(admin, (tx) => tx.query(`select 1 from ${t}`))).length, t).toBeGreaterThan(0); }
  });
  it.each([...REACH, "reports", "daily_briefs", "holdings"])("%s: closed to the person in the shop, open to the owner (OWN-01)", async (t) => {
    expect(await db.as(shop(a), (tx) => tx.query(`select 1 from ${t}`))).toHaveLength(0);
    expect((await db.as(op(a), (tx) => tx.query(`select 1 from ${t}`))).length).toBeGreaterThan(0);
  });
  it("letters to companies cannot start without a name against the approval, and never join another client's company (COR-04)", async () => {
    await expect(db.as(admin, (tx) => tx.query("update outreach_campaigns set status = 'running' where tenant_id = $1", [a]))).rejects.toThrow(/check constraint/);
    await expect(db.as(admin, (tx) => tx.query("insert into outreach_members (tenant_id,campaign_id,organisation_id) select $1, c.id, o.id from outreach_campaigns c, organisations o where c.tenant_id = $1 and o.tenant_id = $2", [a, b]))).rejects.toThrow(/foreign key/);
  });
  it("a campaign cannot be marked for sending unless someone approved it, even as the agency", async () => {
    await expect(db.as(admin, (tx) => tx.query("update campaigns set status = 'approved' where tenant_id = $1", [a]))).rejects.toThrow(/campaign_needs_approval/);
  });
  it("a payment belongs to an order or an invoice, never both and never neither", async () => {
    await expect(db.as(admin, (tx) => tx.query("insert into payments (tenant_id,provider,provider_order_id,amount_paise) values ($1,'practice','none',1)", [a]))).rejects.toThrow(/payments_one_owner/);
  });
  it("shows nothing when nobody is identified", async () => {
    expect(await db.as({ role: "" as never, tenantId: a }, (tx) => tx.query("select 1 from orders"))).toHaveLength(0);
  });
  it("does not leak identity into the next request", async () => {
    await db.as(admin, (tx) => tx.query("select 1"));
    const [r] = await db.system((tx) => tx.query<{ r: string; u: string }>("select app_role() as r, current_user as u"));
    expect(r!.r).toBe(""); expect(r!.u).not.toBe("accelsmb_app");
  });
});

describe("each outlet's work is separate (FC-01)", () => {
  let one: string, two: string;
  const branch = (nodeId: string) => ({ ...op(a), nodeId });
  beforeAll(async () => {
    await db.system(async (tx) => {
      one = (await tx.query<{ id: string }>("select id from nodes where tenant_id=$1", [a]))[0]!.id;
      two = (await tx.query<{ id: string }>("insert into nodes (tenant_id,code,name) values ($1,'TWO','Second') returning id", [a]))[0]!.id;
      const [o] = await tx.query<{ id: string }>("insert into orders (tenant_id,node_id,channel,payment_mode) values ($1,$2,'pwa','cod') returning id", [a, two]);
      const [r] = await tx.query<{ id: string }>("insert into riders (tenant_id,node_id,name,phone) values ($1,$2,'y','+916000000093') returning id", [a, two]);
      await tx.query("insert into fulfillments (tenant_id,order_id,rider_id) values ($1,$2,$3)", [a, o!.id, r!.id]);
      await tx.query("insert into order_events (tenant_id,order_id,event_type) values ($1,$2,'placed')", [a, o!.id]);
      await tx.query("insert into payments (tenant_id,order_id,provider,provider_order_id,amount_paise) values ($1,$2,'practice','p-two',100)", [a, o!.id]);
      await tx.query("insert into node_inventory (tenant_id,node_id,item_id) select $1,$2,id from catalog_items where tenant_id=$1 limit 1", [a, two]);
    });
  });
  it.each(["orders", "fulfillments", "order_events", "payments", "node_inventory"])("%s: branch staff see one outlet, head office sees both", async (t) => {
    const n = async (who: Parameters<Db["as"]>[0]) => (await db.as(who, (tx) => tx.query(`select 1 from ${t}`))).length;
    const [x, y, all] = [await n(branch(one)), await n(branch(two)), await n(op(a))];
    expect(x).toBeGreaterThan(0); expect(y).toBeGreaterThan(0); expect(all).toBe(x + y);
  });
  it("branch staff cannot change another outlet, its orders or its stock", async () => {
    for (const q of ["update nodes set name = 'x' where id = $1 returning 1", "update orders set note = 'x' where node_id = $1 returning 1", "update node_inventory set in_stock = false where node_id = $1 returning 1"])
      expect(await db.as(branch(one), (tx) => tx.query(q, [two])), q).toHaveLength(0);
    await expect(db.as(branch(one), (tx) => tx.query("insert into orders (tenant_id,node_id,channel,payment_mode) values ($1,$2,'pwa','cod')", [a, two]))).rejects.toThrow(/row-level security/);
    await expect(db.as(branch(one), (tx) => tx.query("update orders set node_id = $1", [two]))).rejects.toThrow(/row-level security/);
    await expect(db.as(branch(one), (tx) => tx.query("insert into nodes (tenant_id,code,name) values ($1,'X','X')", [a]))).rejects.toThrow(/row-level security/);
  });
  it("another client's outlet id opens nothing", async () => expect(await db.as({ ...op(b), nodeId: two }, (tx) => tx.query("select 1 from orders"))).toHaveLength(0));
  it("numbers orders separately for each client", async () => {
    expect((await db.system((tx) => tx.query<{ n: string }>("select order_number as n from orders where tenant_id=$1 order by 1", [a]))).map((r) => Number(r.n))).toEqual([1, 2]);
    expect((await db.system((tx) => tx.query<{ n: string }>("select order_number as n from orders where tenant_id=$1", [b]))).map((r) => Number(r.n))).toEqual([1]);
  });
  it("cannot erase an order or its history", async () => { for (const t of ["orders", "order_events", "fulfillments", "payments"]) await expect(db.as(admin, (tx) => tx.query(`delete from ${t}`)), t).rejects.toThrow(/permission denied/); });
});

describe("a client cannot raise its own powers", () => {
  it("only the agency makes an owner, and shop staff add nobody (OWN-02)", async () => {
    const add = (who: Parameters<Db["as"]>[0], role: string, phone: string) => db.as(who, (tx) => tx.query("insert into tenant_users (tenant_id,name,phone,role) values ($1,'x',$2,$3) returning 1", [a, phone, role]));
    for (const role of ["owner", "delegated_manager", "operator"]) await expect(add(shop(a), role, "+916000000094"), role).rejects.toThrow(/row-level security/);
    for (const role of ["owner", "delegated_manager"]) await expect(add({ role: "delegated_manager", tenantId: a }, role, "+916000000094"), role).rejects.toThrow(/row-level security/);
    await expect(add(op(a), "owner", "+916000000094")).rejects.toThrow(/row-level security/);
    expect(await add(op(a), "delegated_manager", "+916000000094")).toHaveLength(1); expect(await add({ role: "delegated_manager", tenantId: a }, "operator", "+916000000095")).toHaveLength(1);
    expect(await db.as(shop(a), (tx) => tx.query("update tenant_users set role = 'owner' where phone = '+916000000094' returning 1"))).toHaveLength(0);
  });
  it("an owner corrects the business details of its own client only (GET-02)", async () => {
    const save = (who: Parameters<Db["as"]>[0], id: string) => db.as(who, (tx) => tx.query("select save_details($1, '{}')", [id]));
    await expect(save(shop(a), a)).rejects.toThrow(/only the owner/); await expect(save(op(a), b)).rejects.toThrow(/only the owner/); await save(op(b), b);
  });
  it("cannot edit its own tenant record", async () => expect(await db.as(op(a), (tx) => tx.query("update tenants set status='active' where id=$1 returning 1", [a]))).toHaveLength(0));
  it("cannot create or become an agency admin", async () => {
    await expect(db.as(op(a), (tx) => tx.query("insert into tenant_users (name,phone,role) values ('x','+916000000099','agency_admin')"))).rejects.toThrow();
    await expect(db.as(op(a), (tx) => tx.query("update tenant_users set role='agency_admin', tenant_id=null"))).rejects.toThrow();
  });
  it.each(["sessions", "otp_challenges", "tenant_secrets", "order_counters"])("cannot read %s, and neither can the agency", async (t) => {
    await expect(db.as(admin, (tx) => tx.query(`select * from ${t}`))).rejects.toThrow(/permission denied/);
  });
  it("cannot see usage, webhooks or the audit log", async () => {
    for (const t of ["usage_ledger", "processed_webhooks", "audit_log"]) expect(await db.as(op(a), (tx) => tx.query(`select 1 from ${t}`))).toHaveLength(0);
  });
  it("cannot erase history, even as the agency", async () => {
    for (const t of ["usage_ledger", "processed_webhooks", "audit_log"]) await expect(db.as(admin, (tx) => tx.query(`delete from ${t}`))).rejects.toThrow(/permission denied/);
  });
});

describe("migrations", () => {
  it("apply once", async () => expect(await migrate(db, join(import.meta.dirname, "../migrations"))).toEqual([]));
  it("verify clean, and the check notices a table left open", async () => {
    const check = () => db.system((tx) => tx.query<{ name: string; result: string }>(VERIFY_SQL));
    expect((await check()).filter((r) => r.result !== "ok")).toEqual([]);
    await db.exec("alter table orders disable row level security");
    expect((await check()).find((r) => r.name === "orders")!.result).toBe("row-level security is off");
    // Proves the isolation tests can fail: with the protection off, client A sees client B's orders.
    expect((await db.as(op(a), (tx) => tx.query<{ tenant_id: string }>("select tenant_id from orders"))).some((r) => r.tenant_id === b)).toBe(true);
    await db.exec("alter table orders enable row level security");
  });
});
