import webpush from "web-push";
import type { Principal } from "@accelsmb/core";
import { getDb } from "./db";
import { HttpError } from "./errors";

const HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
export const pushPublicKey = () => (process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT && process.env.VAPID_PUBLIC_KEY) || null;

export async function subscribe(who: Principal, sub: { endpoint: string; keys: unknown }) {
  // The server later posts to this address, so only real browser push services are accepted.
  if (!HOSTS.some((h) => h.test(new URL(sub.endpoint).hostname))) throw new HttpError(400, "invalid", "Unsupported push service");
  // One browser belongs to whoever signed in last.
  await (await getDb()).system((tx) => tx.query(
    `insert into push_subscriptions (tenant_id, user_id, endpoint, keys) values ($1,$2,$3,$4)
     on conflict (endpoint) do update set tenant_id = excluded.tenant_id, user_id = excluded.user_id, keys = excluded.keys`,
    [who.tenantId, who.userId, sub.endpoint, JSON.stringify(sub.keys)]));
}

interface Sub { id: string; endpoint: string; keys: { p256dh: string; auth: string } }
/** Sends to each browser and forgets the ones that no longer exist. Does nothing until alerts are set up. */
export async function deliverPush(subs: Sub[], message: { title: string; body: string; url: string }): Promise<number> {
  const publicKey = pushPublicKey();
  if (!publicKey || !subs.length) return 0;
  const results = await Promise.allSettled(subs.map((s) => webpush.sendNotification(s, JSON.stringify(message), {
    vapidDetails: { subject: process.env.VAPID_SUBJECT!, publicKey, privateKey: process.env.VAPID_PRIVATE_KEY! }, timeout: 10_000,
  })));
  const gone = subs.filter((_, i) => { const r = results[i]!; return r.status === "rejected" && [404, 410].includes((r.reason as { statusCode?: number }).statusCode ?? 0); });
  if (gone.length) await (await getDb()).system((tx) => tx.query("delete from push_subscriptions where id = any($1::uuid[])", [gone.map((g) => g.id)]));
  return results.filter((r) => r.status === "fulfilled").length;
}

export async function pushToUser(who: Principal, message: { title: string; body: string; url: string }): Promise<number> {
  if (!pushPublicKey()) throw new HttpError(503, "push_unavailable", "Alerts are not set up yet");
  return deliverPush(await (await getDb()).system((tx) => tx.query<Sub>("select id, endpoint, keys from push_subscriptions where user_id = $1", [who.userId])), message);
}
