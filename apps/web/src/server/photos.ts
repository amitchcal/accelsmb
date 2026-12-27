import { addDays, can, contentOn, istDay, weekday, DAYS, type ContentView, type PhotoLabel, type Principal, type SharedPhoto, type sharePhotoSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { alertBusiness } from "./alerts";
import { as, iso, log, tenantOf, type Tenant } from "./common";
import { jpeg, open, type Known } from "./content";
import { HttpError, forbidden, notFound } from "./errors";
import { bot } from "./usage";

// ---- Photos that the client shares, with permission, and the weekly request for them (ORG-10)
type Wanted = { kind: PhotoLabel; label: string };
/** Head office gives the permission. The agency cannot give it in the client's place, nor can one branch for the whole business. */
const mayShare = (who: Principal) => who.role !== "agency_admin" && !who.nodeId && can(who, "campaigns.approve");
const areaNames = (t: Tenant, k: Pick<Known, "areas">) => [...new Set([...((t.profile as { areas?: string[] }).areas ?? []), ...k.areas.map((a) => a.area.name)])];

export async function libraryView(tx: Tx, who: Principal, t: Tenant, k: Known): Promise<Pick<ContentView, "library" | "ask" | "canShare" | "labels">> {
  const rows = await tx.query<Omit<SharedPhoto, "at"> & { at: Date }>(`select p.id, p.alt, p.label_kind as kind, p.label, p.has_people as "hasPeople", u.name as by, p.created_at as at, ${IN_USE} as "inUse" from content_photos p left join tenant_users u on u.id = p.shared_by where p.tenant_id = $1 and p.label_kind is not null and p.removed_at is null order by p.created_at desc limit 200`, [t.id]);
  const [a] = await tx.query<{ wanted: Wanted[]; at: Date }>("select wanted, created_at as at from content_photo_asks where tenant_id = $1 and week = $2", [t.id, monday()]);
  const sent = (w: Wanted) => rows.some((r) => r.kind === w.kind && r.label === w.label && new Date(r.at) >= new Date(a!.at));
  return { library: rows.map((r) => ({ ...r, at: iso(r.at)! })), ask: (a?.wanted ?? []).filter((w) => !sent(w)), canShare: mayShare(who), labels: { item: k.facts.items.map((i) => i.name), outlet: k.outlets.map((o) => o.name), area: areaNames(t, k) } };
}
const IN_USE = "exists (select 1 from content_items c where c.tenant_id = p.tenant_id and c.status <> 'cancelled' and (c.photo_id = p.id or p.id = any(c.more_photos) or c.live->>'photoId' = p.id::text))";
const monday = (now = new Date()) => { const d = istDay(now); return addDays(d, -DAYS.indexOf(weekday(d))); };

/** Saves a photo from the client. It is drawn again as a new JPEG, which leaves behind the place, the phone and everything else the file carried. */
export async function sharePhoto(who: Principal, id: string, v: z.output<typeof sharePhotoSchema>): Promise<{ id: string }> {
  if (!mayShare(who)) throw forbidden();
  const pic = await jpeg(Buffer.from(v.data, "base64"));
  return as(who, async (tx) => {
    await open(tx, id);
    const [n] = await tx.query<{ n: number }>("select count(*)::int as n from content_photos where tenant_id = $1 and label_kind is not null and created_at > now() - interval '1 day'", [id]);
    if (n!.n >= 40) throw new HttpError(429, "rate_limited", "That is enough photos for one day");
    const [p] = await tx.query<{ id: string }>("insert into content_photos (tenant_id, alt, width, height, bytes, label_kind, label, has_people, shared_by, agreed_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,now()) returning id", [id, v.alt, pic.info.width, pic.info.height, pic.data, v.kind, v.kind === "other" ? "" : v.label, v.hasPeople, who.userId]);
    await log(tx, who, id, "content.photo_shared", { photoId: p!.id, hasPeople: v.hasPeople, peopleAgreed: v.peopleAgreed });
    return { id: p!.id };
  });
}
export async function sharedPhoto(who: Principal, id: string, photoId: string): Promise<Response> {
  const [p] = await as(who, async (tx) => { await open(tx, id); return tx.query<{ bytes: Uint8Array }>("select bytes from content_photos where tenant_id = $1 and id = $2 and label_kind is not null and removed_at is null", [id, photoId]); });
  if (!p) throw notFound();
  return new Response(new Uint8Array(p.bytes), { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
/** The client takes a photo back. One that is on a post or page has to be changed there first, so that nothing breaks in public. */
export const removePhoto = (who: Principal, id: string, photoId: string) => as(who, async (tx) => {
  if (!mayShare(who)) throw forbidden();
  await open(tx, id);
  const [p] = await tx.query<{ used: boolean }>(`select ${IN_USE} as used from content_photos p where p.tenant_id = $1 and p.id = $2 and p.label_kind is not null and p.removed_at is null for update of p`, [id, photoId]);
  if (!p) throw notFound();
  if (p.used) throw new HttpError(409, "photo_in_use", "This photo is on a post or page. Change it there first.");
  await tx.query("update content_photos set removed_at = now(), bytes = ''::bytea where tenant_id = $1 and id = $2", [id, photoId]);
  await log(tx, who, id, "content.photo_removed", { photoId });
});

/** Two items, an outlet and an area: whatever has waited longest for a new photo. */
async function wanted(tx: Tx, t: Tenant): Promise<Wanted[]> {
  const last = new Map((await tx.query<{ key: string; at: Date }>("select label_kind || ':' || label as key, max(created_at) as at from content_photos where tenant_id = $1 and label_kind is not null group by 1", [t.id])).map((r) => [r.key, new Date(r.at).getTime()]));
  const pick = (kind: PhotoLabel, names: string[], n: number) => names.map((label) => ({ kind, label, at: last.get(`${kind}:${label}`) ?? 0 })).sort((a, b) => a.at - b.at).slice(0, n).map(({ at: _, ...w }) => w);
  const names = (sql: string) => tx.query<{ name: string }>(sql, [t.id]).then((r) => r.map((x) => x.name)), areas = await tx.query<{ area: { name: string } }>("select area from content_items where tenant_id = $1 and kind = 'area' and area is not null and status <> 'cancelled' order by created_at", [t.id]);
  return [...pick("item", await names("select name from catalog_items where tenant_id = $1 and is_active order by created_at, name"), 2), ...pick("outlet", await names("select name from nodes where tenant_id = $1 and is_active order by is_hq desc, name"), 1), ...pick("area", areaNames(t, { areas: areas as Known["areas"] }), 1)];
}
/** Asks once a week, from Monday 10 am. Running it again in the same week does nothing. */
export async function askForPhotos(tenantId: string, now: Date): Promise<boolean> {
  const list = await as(bot(tenantId), async (tx) => {
    const t = await tenantOf(tx, tenantId), week = monday(now);
    if (!contentOn(t)) return null;
    const w = await wanted(tx, t);
    return w.length && (await tx.query("insert into content_photo_asks (tenant_id, week, wanted) values ($1,$2,$3) on conflict (tenant_id, week) do nothing returning id", [tenantId, week, JSON.stringify(w)])).length ? w : null;
  });
  if (!list) return false;
  await alertBusiness(tenantId, "alertPhotos", list.map((w) => w.label).join(", "), "/app/content");
  return true;
}
