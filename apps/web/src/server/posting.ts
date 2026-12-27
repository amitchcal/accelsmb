import { LANGUAGE_CODES, addDays, canSend, istDay, type ContentChannel, type ContentKind, type Locale, type Principal } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { as, log, tenantOf, type Tenant } from "./common";
import { allowed, changed, giveLink, judge, known, open, piece, type Row } from "./content";
import { getDb } from "./db";
import { HttpError } from "./errors";
import { localPost } from "./google";
import { alertAgency } from "./insights";
import { isLocal } from "./llm";
import { photoAddress } from "./pages";
import { unseal } from "./secrets";
import { linkUrl } from "./sources";
import { bot } from "./usage";

// Sends an approved post to the client's own connected page, once (ORG-11, ORG-12).

type Went = { id: string; url: string };
/** What the other side said, in words for the screen. `again` means the client has to connect the account once more. */
class Refused extends Error { again: boolean; constructor(message: string, again = false) { super(message); this.again = again; } }
const PROVIDER = { instagram: "instagram", facebook: "meta_page", google: "google" } as const;
const NAME = { instagram: "Instagram", facebook: "Facebook", google: "Google" } as const;
type Place = keyof typeof PROVIDER;
interface Post { channel: Place; words: string; locale: Locale; photos: string[]; link: { url: string; target: Row["linkTarget"] } }

const version = () => process.env.META_GRAPH_VERSION || "v27.0";
async function meta<T>(host: "graph.instagram.com" | "graph.facebook.com", token: string, method: "GET" | "POST", path: string, body: Record<string, string> = {}, last = false): Promise<T> {
  const url = `https://${host}/${version()}/${path}`, name = host === "graph.instagram.com" ? "Instagram" : "Facebook";
  const res = await fetch(method === "GET" ? `${url}?${new URLSearchParams(body)}` : url, { method, headers: { authorization: `Bearer ${token}` }, ...(method === "POST" ? { body: new URLSearchParams(body) } : {}), signal: AbortSignal.timeout(20_000) })
    // When the last step gets no answer, the post may be out. Nobody should send it again without looking.
    .catch(() => { throw new Refused(last ? `${name} did not answer. Look at the page first: the post may already be there.` : `${name} did not answer`); });
  const r = (await res.json().catch(() => null)) as (T & { error?: { code?: number; message?: string } }) | null;
  if (!res.ok || !r || r.error) throw new Refused(r?.error?.code === 190 ? `${name} asks the client to connect again` : `${name} refused it${r?.error?.message ? `: ${r.error.message.slice(0, 160)}` : ` (${res.status})`}`, r?.error?.code === 190);
  return r;
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Instagram first fetches each photo into a container, then publishes the container. */
async function toInstagram(account: string, token: string, p: Post): Promise<Went> {
  const make = async (body: Record<string, string>) => (await meta<{ id: string }>("graph.instagram.com", token, "POST", `${account}/media`, body)).id;
  const several = p.photos.length > 1, children: string[] = [];
  if (several) for (const image_url of p.photos) children.push(await make({ image_url, is_carousel_item: "true" }));
  const box = await make(several ? { media_type: "CAROUSEL", children: children.join(","), caption: p.words } : { image_url: p.photos[0]!, caption: p.words });
  for (let n = 0; ; n++) {
    const { status_code: s } = await meta<{ status_code?: string }>("graph.instagram.com", token, "GET", box, { fields: "status_code" });
    if (s === "FINISHED") break;
    if (s === "ERROR" || s === "EXPIRED" || n >= 10) throw new Refused("Instagram could not prepare the photos");
    await pause(2000);
  }
  const { id } = await meta<{ id: string }>("graph.instagram.com", token, "POST", `${account}/media_publish`, { creation_id: box }, true);
  // It is out now. Without its address it is still posted.
  const link = await meta<{ permalink?: string }>("graph.instagram.com", token, "GET", id, { fields: "permalink" }).catch(() => null);
  return { id, url: link?.permalink ?? "" };
}
async function toFacebook(account: string, token: string, p: Post): Promise<Went> {
  const send = (path: string, body: Record<string, string>, last = false) => meta<{ id: string; post_id?: string }>("graph.facebook.com", token, "POST", `${account}/${path}`, body, last);
  let r: { id: string; post_id?: string };
  if (p.photos.length === 1) r = await send("photos", { url: p.photos[0]!, message: p.words }, true);
  else {
    const body: Record<string, string> = { message: p.words };
    for (const [i, url] of p.photos.entries()) body[`attached_media[${i}]`] = JSON.stringify({ media_fbid: (await send("photos", { url, published: "false" })).id });
    r = await send("feed", body, true);
  }
  const id = r.post_id ?? r.id;
  return { id, url: `https://www.facebook.com/${id}` };
}

/** Whether the client has connected this place, with the key to it. The key never leaves the server. */
async function account(tenantId: string, place: Place): Promise<{ id: string; token: string | null; status: string } | null> {
  const [c] = await (await getDb()).system((tx) => tx.query<{ id: string | null; status: string; token: string | null }>("select c.external_id as id, c.status, s.meta_token as token from connections c left join tenant_secrets s on s.tenant_id = c.tenant_id where c.tenant_id = $1 and c.provider = $2", [tenantId, PROVIDER[place]]));
  return c?.id ? { id: c.id, status: c.status, token: c.token && place !== "google" ? unseal(c.token, tenantId) : null } : null;
}

/** Marks a piece as on its way. Only one caller can do this, so a post goes out once even if two jobs run together. */
async function claim(tx: Tx, t: Tenant, c: Row): Promise<void> {
  if (!["approved", "failed"].includes(c.status) || c.approvedVersion !== c.version || c.sendState === "sending") throw changed();
  if (!canSend(c.channel, c.kind)) throw new HttpError(409, "invalid", "This one is posted by hand");
  allowed(t, c.channel, c.kind);
  if (judge(c, await known(tx, t)).notReady.length) throw new HttpError(409, "not_ready", "This post no longer matches the saved details. Correct it and send it for approval again.");
  await giveLink(tx, t.id, c);
  await tx.query("update content_items set status = 'approved', send_state = 'sending', send_error = '', send_at = now() where tenant_id = $1 and id = $2", [t.id, c.id]);
}
/** Sends a claimed piece and writes down what truly happened. Never throws. */
async function send(tenantId: string, pieceId: string): Promise<"sent" | "test" | "failed"> {
  let state: "sent" | "test" | "failed" = "failed", error = "", went: Went | null = null, title = "", name = "", place: Place = "facebook", again = false;
  try {
    const { t, c, code } = await as(bot(tenantId), async (tx) => { const t = await tenantOf(tx, tenantId), c = await piece(tx, t, pieceId); return { t, c, code: (await tx.query<{ code: string }>("select code from source_links where tenant_id = $1 and content_id = $2", [tenantId, pieceId]))[0]!.code }; });
    title = c.title; name = t.name; place = c.channel as Place;
    const post: Post = { channel: place, words: c.body, locale: c.locale, photos: [c.photoId, ...c.morePhotos].filter((x): x is string => !!x).map(photoAddress), link: { url: linkUrl(t, code), target: c.linkTarget } }, to = await account(tenantId, place);
    if (!to) { if (isLocal()) state = "test"; else throw new Refused(`${NAME[place]} is not connected`); }
    else if (place === "google") went = await localPost(tenantId, { summary: post.words, target: post.link.target, url: post.link.url, language: LANGUAGE_CODES[post.locale], photo: post.photos[0] });
    else if (!to.token || to.status === "error") throw new Refused(`${NAME[place]} asks the client to connect again`, true);
    else went = await (place === "instagram" ? toInstagram : toFacebook)(to.id, to.token, post);
    if (went) state = "sent";
  } catch (e) { error = e instanceof Error ? e.message.slice(0, 300) : "It could not be sent"; again = e instanceof Refused && e.again; if (!(e instanceof Refused)) console.error("Post failed", error); }
  await as(bot(tenantId), async (tx) => {
    await tx.query(`update content_items set send_state = $3, send_error = $4, remote_id = $5, posted_url = case when $3 = 'sent' then $6 else posted_url end, posted_at = case when $3 = 'sent' then now() else posted_at end,
      status = case $3 when 'sent' then 'published' when 'failed' then 'failed' else status end where tenant_id = $1 and id = $2 and send_state = 'sending'`, [tenantId, pieceId, state, error, went?.id ?? null, went?.url ?? ""]);
    if (again) await tx.query("update connections set status = 'error', error = $3 where tenant_id = $1 and provider = $2", [tenantId, PROVIDER[place], error]);
  });
  if (state === "failed") await alertAgency(`${name}: a post did not go out`, `${title}. ${error}`.slice(0, 160), `/admin/tenants/${tenantId}/content`);
  return state;
}

/** A person sends an approved post now. */
export async function pushContent(who: Principal, id: string, pieceId: string): Promise<{ state: "sent" | "test" | "failed" }> {
  const [c] = await as(who, async (tx) => { await open(tx, id); return tx.query<{ channel: ContentChannel; kind: ContentKind }>("select channel, kind from content_items where tenant_id = $1 and id = $2", [id, pieceId]); });
  if (c && canSend(c.channel, c.kind) && !isLocal() && !(await account(id, c.channel as Place))) throw new HttpError(409, "not_set_up", `Connect ${NAME[c.channel as Place]} first, or post it by hand`);
  await as(who, async (tx) => { const t = await open(tx, id), p = await piece(tx, t, pieceId); await claim(tx, t, p); await log(tx, who, id, "content.push", { contentId: pieceId, version: p.version }); });
  return { state: await send(id, pieceId) };
}

/** From 10 am on its day, and on the day after if the server was away. A later post waits for a person. */
export async function duePosts(now: Date): Promise<{ id: string; tenantId: string }[]> {
  const db = await getDb(), today = istDay(now);
  // Nobody knows whether these went out, so a person has to look.
  for (const r of await db.system((tx) => tx.query<{ tenantId: string; name: string; title: string }>(`update content_items c set status = 'failed', send_state = 'failed', send_error = 'Sending was interrupted. Look at the page first: the post may already be there.' from tenants t where t.id = c.tenant_id and c.send_state = 'sending' and c.send_at < $1::timestamptz - interval '15 minutes' returning c.tenant_id as "tenantId", t.name, c.title`, [now.toISOString()])))
    await alertAgency(`${r.name}: a post was interrupted`, r.title, `/admin/tenants/${r.tenantId}/content`);
  return db.system((tx) => tx.query<{ id: string; tenantId: string }>(`select c.id, c.tenant_id as "tenantId" from content_items c join tenants t on t.id = c.tenant_id and t.status <> 'suspended' join content_settings s on s.tenant_id = t.id and s.auto_post
    where t.modules->>'content' = 'true' and c.status = 'approved' and c.send_state is null and c.kind = 'post' and c.channel in ('instagram','facebook','google') and c.day between $1::date and $2::date order by c.day, c.created_at limit 50`, [addDays(today, -1), today]));
}
export async function sendDue(tenantId: string, pieceId: string): Promise<boolean> {
  // A place the client has not connected is posted to by hand, so nothing is wrong and nothing is tried.
  const [c] = await as(bot(tenantId), (tx) => tx.query<{ channel: Place; title: string }>("select channel, title from content_items where tenant_id = $1 and id = $2", [tenantId, pieceId]));
  if (!c || (!isLocal() && !(await account(tenantId, c.channel)))) return false;
  try { await as(bot(tenantId), async (tx) => { const t = await open(tx, tenantId), p = await piece(tx, t, pieceId); if (p.status !== "approved" || p.sendState) throw changed(); await claim(tx, t, p); }); }
  catch (e) {
    if (!(e instanceof HttpError)) throw e;
    // Another run took it, or its switch is off. A price that has changed since is a real failure and is shown.
    if (e.code !== "not_ready") return false;
    if (!(await as(bot(tenantId), (tx) => tx.query("update content_items set status = 'failed', send_state = 'failed', send_error = $3, send_at = now() where tenant_id = $1 and id = $2 and status = 'approved' and send_state is null returning id", [tenantId, pieceId, e.message]))).length) return false;
    await alertAgency("A post did not go out", `${c.title}. ${e.message}`.slice(0, 160), `/admin/tenants/${tenantId}/content`);
    return true;
  }
  await send(tenantId, pieceId);
  return true;
}
