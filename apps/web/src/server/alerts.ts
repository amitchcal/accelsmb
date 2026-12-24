import { translate, type Locale, type MessageKey } from "@accelsmb/core";
import { getDb } from "./db";
import { deliverPush } from "./push";

/** Tells everyone in a business who turned alerts on, each in their own language. Never fails the work that caused it. */
export async function alertBusiness(tenantId: string, title: MessageKey, body: string, url: string, outletId: string | null = null): Promise<void> {
  try {
    const subs = await (await getDb()).system((tx) => tx.query<{ id: string; endpoint: string; keys: { p256dh: string; auth: string }; locale: Locale }>(
      "select p.id, p.endpoint, p.keys, u.locale from push_subscriptions p join tenant_users u on u.id = p.user_id where p.tenant_id = $1 and u.is_active and ($2::uuid is null or u.node_id is null or u.node_id = $2)", [tenantId, outletId]));
    await Promise.all(Map.groupBy(subs, (s) => s.locale).entries().map(([locale, list]) => deliverPush(list, { title: translate(locale, title), body: body.slice(0, 160), url })).toArray());
  } catch (e) { console.error("Alert failed", e); }
}
