import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "./client.ts";

/** Applies each new numbered file once, recording it in the same transaction. */
export async function migrate(db: Db, dir: string): Promise<string[]> {
  await db.exec("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now()); alter table schema_migrations enable row level security;");
  const done = new Set((await db.system((tx) => tx.query<{ name: string }>("select name from schema_migrations"))).map((r) => r.name));
  const todo = readdirSync(dir).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f) && !done.has(f)).sort();
  for (const f of todo) await db.exec(`${readFileSync(join(dir, f), "utf8")}\ninsert into schema_migrations (name) values ('${f}');`);
  return todo;
}

/** Every row should read "ok"; anything else names the problem. */
export const VERIFY_SQL = `
with expected(name) as (values ('tenants'),('tenant_users'),('nodes'),('catalog_items'),('node_inventory'),('leads_crm'),('knowledge_chunks'),('orders'),('fulfillments'),('order_events'),('processed_webhooks'),('usage_ledger'),('push_subscriptions'),('audit_log'),('otp_challenges'),('sessions'),('faqs'),('media'),('conversations'),('messages'),('calls'),('followups'),('reviews'),('daily_briefs'),('site_audits'),('payments'),('riders'),('order_counters'),('tenant_secrets'))
select e.name, case
  when c.oid is null then 'missing table'
  when not c.relrowsecurity then 'row-level security is off'
  when e.name in ('otp_challenges','sessions','order_counters','tenant_secrets') and has_table_privilege('accelsmb_app', c.oid, 'select') then 'the app role can read secrets'
  when e.name not in ('otp_challenges','sessions','order_counters','tenant_secrets') and not exists (select 1 from pg_policy p where p.polrelid = c.oid) then 'no access rule'
  when e.name in ('orders','node_inventory','payments','fulfillments','order_events','riders') and not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'outlet_rows' and not p.polpermissive) then 'no outlet rule'
  else 'ok' end as result
from expected e left join pg_class c on c.relname = e.name and c.relnamespace = 'public'::regnamespace
order by e.name`;
