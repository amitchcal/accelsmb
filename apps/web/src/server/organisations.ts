import { randomInt } from "node:crypto";
import { ORG_KINDS, distanceKm, istDay, normalisePhone, parseCsv, webAddress, type FoundOrganisation, type OrgKind, type Organisation, type OrganisationDetail, type Principal, type addFoundSchema, type enquirySchema, type finderSchema, type organisationSchema, type touchSchema, type updateOrganisationSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { inBackground } from "./chat";
import { as, iso, log, staffId } from "./common";
import { HttpError, notFound } from "./errors";
import { isLocal } from "./llm";
import { openFollowing, openPage } from "./safe-fetch";
import { bot } from "./usage";

type Row = Omit<Organisation, "salesPaise" | "createdAt" | "lastTouchAt"> & { sales: string; createdAt: Date; lastTouchAt: Date | null };
const ORG = `o.id, o.name, o.kind, o.contact, o.phone, o.email, o.email_from as "emailFrom", o.website, o.area, o.headcount, o.distance_km::float8 as "distanceKm", o.stage, o.next_on::text as "nextOn", o.do_not_contact as "doNotContact", o.notes, o.source, o.created_at as "createdAt",
  (select max(created_at) from organisation_touches x where x.organisation_id = o.id) as "lastTouchAt", (select count(*)::int from leads_crm l where l.organisation_id = o.id) as enquiries,
  (select coalesce(sum(total_paise), 0) from orders r join leads_crm l on l.id = r.lead_id where l.organisation_id = o.id and r.status = 'DELIVERED') + (select coalesce(sum(total_paise), 0) from bills b join leads_crm l on l.id = b.lead_id where l.organisation_id = o.id and b.kind = 'invoice' and b.status = 'paid') as sales`;
const shape = ({ sales, ...r }: Row): Organisation => ({ ...r, distanceKm: r.distanceKm === null ? null : Math.round(r.distanceKm * 10) / 10, salesPaise: Number(sales), createdAt: iso(r.createdAt)!, lastTouchAt: iso(r.lastTouchAt) });
/** Follow-ups that are due come first. */
export const listOrganisations = (who: Principal, id: string): Promise<Organisation[]> => as(who, async (tx) => (await tx.query<Row>(`select ${ORG} from organisations o where o.tenant_id = $1 order by (o.next_on is null or o.do_not_contact), o.next_on, o.created_at desc, o.id limit 2000`, [id])).map(shape));
export const getOrganisation = (who: Principal, id: string, orgId: string): Promise<OrganisationDetail> => as(who, async (tx) => {
  const [o] = await tx.query<Row>(`select ${ORG} from organisations o where o.tenant_id = $1 and o.id = $2`, [id, orgId]);
  if (!o) throw notFound();
  const touches = await tx.query<{ id: string; kind: OrganisationDetail["touches"][number]["kind"]; note: string; by: string | null; at: Date }>("select x.id, x.kind, x.note, u.name as by, x.created_at as at from organisation_touches x left join tenant_users u on u.id = x.by_user where x.tenant_id = $1 and x.organisation_id = $2 order by x.created_at desc limit 100", [id, orgId]);
  const mails = await tx.query<{ id: string; subject: string; status: OrganisationDetail["mails"][number]["status"]; at: Date }>("select id, subject, status, created_at as at from outreach_mails where tenant_id = $1 and organisation_id = $2 order by created_at desc limit 50", [id, orgId]);
  const leads = await tx.query<{ id: string; name: string; createdAt: Date }>(`select id, name, created_at as "createdAt" from leads_crm where tenant_id = $1 and organisation_id = $2 order by created_at desc limit 50`, [id, orgId]);
  return { ...shape(o), touches: touches.map((x) => ({ ...x, at: iso(x.at)! })), mails: mails.map((x) => ({ ...x, at: iso(x.at)! })), leads: leads.map((x) => ({ ...x, createdAt: iso(x.createdAt)! })) };
});
const taken = () => new HttpError(409, "organisation_exists", "This organisation is already on your list");
async function insert(tx: Tx, id: string, v: z.output<typeof organisationSchema>, source: Organisation["source"], extra: { km?: number; from?: string; outsideId?: string } = {}): Promise<string | null> {
  const [o] = await tx.query<{ id: string }>(`insert into organisations (tenant_id, name, kind, contact, phone, email, website, area, headcount, notes, source, distance_km, email_from, outside_id)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict do nothing returning id`, [id, v.name, v.kind, v.contact, v.phone || null, v.email || null, v.website || null, v.area, v.headcount, v.notes, source, extra.km ?? null, v.email ? extra.from ?? null : null, extra.outsideId ?? null]);
  return o?.id ?? null;
}
export const addOrganisation = (who: Principal, id: string, v: z.output<typeof organisationSchema>) => as(who, async (tx) => {
  const made = await insert(tx, id, v, "manual");
  if (!made) throw taken();
  await log(tx, who, id, "organisation.added", { organisationId: made });
  return { id: made };
});
export const updateOrganisation = (who: Principal, id: string, orgId: string, v: z.output<typeof updateOrganisationSchema>) => as(who, async (tx) => {
  const cols: Record<string, unknown> = { name: v.name, kind: v.kind, contact: v.contact, phone: v.phone === "" ? null : v.phone, email: v.email === "" ? null : v.email, website: v.website === "" ? null : v.website, area: v.area, headcount: v.headcount, notes: v.notes, stage: v.stage, next_on: v.nextOn, do_not_contact: v.doNotContact };
  const set = Object.entries(cols).filter(([, x]) => x !== undefined);
  if (v.name && (await tx.query("select 1 from organisations where tenant_id = $1 and lower(name) = lower($3) and id <> $2", [id, orgId, v.name])).length) throw taken();
  const [old] = await tx.query<{ email: string | null }>("select email from organisations where tenant_id = $1 and id = $2 for update", [id, orgId]);
  if (!old) throw notFound();
  if (cols.email !== undefined && cols.email !== old.email) set.push(["email_from", null]);
  if (set.length) await tx.query(`update organisations set ${set.map(([k], i) => `${k} = $${i + 3}`).join(", ")} where tenant_id = $1 and id = $2`, [id, orgId, ...set.map(([, x]) => x)]);
  if (v.doNotContact || v.stage === "won" || v.stage === "lost") await stopLetters(tx, id, orgId, "stopped");
});
export const stopLetters = (tx: Tx, id: string, orgId: string, status: "replied" | "stopped" | "bounced") => tx.query("update outreach_members set status = $3 where tenant_id = $1 and organisation_id = $2 and status = 'active'", [id, orgId, status]);
/** Notes a call, a visit or an answer. An answer stops the letters at once. */
export const touch = (who: Principal, id: string, orgId: string, v: z.output<typeof touchSchema>) => as(who, async (tx) => {
  const stage = v.kind === "reply" ? "case when stage in ('new','contacted') then 'replied' else stage end" : "case when stage = 'new' then 'contacted' else stage end";
  if (!(await tx.query(`update organisations set stage = ${stage}, next_on = $3 where tenant_id = $1 and id = $2 returning id`, [id, orgId, v.nextOn])).length) throw notFound();
  await tx.query("insert into organisation_touches (tenant_id, organisation_id, kind, note, by_user) values ($1,$2,$3,$4,$5)", [id, orgId, v.kind, v.note, staffId(who)]);
  if (v.kind === "reply") await stopLetters(tx, id, orgId, "replied");
});
/** A spreadsheet with a header row: name, kind, contact, phone, email, website, area, people, notes. */
export const importOrganisations = (who: Principal, id: string, csv: string) => as(who, async (tx) => {
  const rows = parseCsv(csv);
  if (rows.length > 2000) throw new HttpError(400, "invalid", "Bring in up to 2,000 rows at a time");
  let added = 0, skipped = 0;
  for (const r of rows) {
    const name = (r.name ?? r.organisation ?? r.company ?? "").trim().slice(0, 160), kind = (r.kind ?? "").trim().toLowerCase(), people = Number.parseInt(r.people ?? r.headcount ?? "", 10), email = (r.email ?? "").trim().toLowerCase();
    if (name.length < 2) { skipped++; continue; }
    const made = await insert(tx, id, { name, kind: (ORG_KINDS as readonly string[]).includes(kind) ? (kind as OrgKind) : "office", contact: (r.contact ?? "").slice(0, 120), phone: normalisePhone(r.phone ?? r.mobile ?? "") ?? "", email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "", website: webAddress(r.website ?? "") ?? "", area: (r.area ?? "").slice(0, 120), headcount: people > 0 && people <= 1_000_000 ? people : null, notes: (r.notes ?? "").slice(0, 4000) }, "csv");
    if (made) added++; else skipped++;
  }
  await log(tx, who, id, "organisation.imported", { added, skipped });
  return { added, skipped };
});
/** Someone asked for an estimate and named their organisation. What a stranger types never changes the details already on the list. */
export async function linkOrganisation(tx: Tx, id: string, leadId: string, v: Pick<z.output<typeof enquirySchema>, "organisation" | "name">): Promise<void> {
  const name = v.organisation.trim().slice(0, 160);
  if (name.length < 2) return;
  const [known] = await tx.query<{ id: string }>("select id from organisations where tenant_id = $1 and lower(name) = lower($2)", [id, name]);
  const org = known?.id ?? (await insert(tx, id, { name, kind: "other", contact: v.name, phone: "", email: "", website: "", area: "", headcount: null, notes: "" }, "website"));
  if (!org) return;
  await tx.query("update leads_crm set organisation_id = coalesce(organisation_id, $3) where tenant_id = $1 and id = $2", [id, leadId, org]);
  await tx.query("update organisations set stage = case when stage in ('new','contacted','replied','lost') then 'quoted' else stage end, next_on = coalesce(next_on, $3::date) where tenant_id = $1 and id = $2", [id, org, istDay()]);
  await tx.query("insert into organisation_touches (tenant_id, organisation_id, kind, note) values ($1,$2,'reply','Asked for an estimate on the website')", [id, org]);
  await stopLetters(tx, id, org, "replied");
}

// ---- The finder (COR-02). OpenStreetMap allows its data to be kept, with its name shown beside it.
const TAGS: Record<OrgKind, string[]> = {
  office: ['["office"]["office"!~"^(government|diplomatic|political_party)$"]'], school: ['["amenity"~"^(school|college|university)$"]'], hospital: ['["amenity"~"^(hospital|clinic)$"]'], housing: ['["building"="apartments"]', '["landuse"="residential"]'],
  events: ['["amenity"~"^(events_venue|conference_centre)$"]'], government: ['["office"="government"]', '["amenity"="townhall"]'], club: ['["club"]', '["leisure"="sports_centre"]'], other: ['["amenity"="bank"]', '["man_made"="works"]', '["landuse"="industrial"]'],
};
const ROLE = /^(info|contact|contactus|hello|office|admin|administration|hr|enquiry|enquiries|inquiry|mail|reception|frontdesk|events|procurement|purchase|facilities|principal|secretary|society|support|sales)@/i;
/** Only a general address of the organisation is kept. A named person's address is left alone. */
export const roleAddress = (s: string | undefined | null) => { const e = (s ?? "").split(/[;,\s]/)[0]!.toLowerCase(); return /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e) && ROLE.test(e) ? e : ""; };
interface Place { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }
export function readPlaces(places: Place[], kinds: OrgKind[], from: { lat: number; lng: number }): Omit<FoundOrganisation, "known">[] {
  const kindOf = (t: Record<string, string>): OrgKind => t.office === "government" || t.amenity === "townhall" ? "government" : /^(school|college|university)$/.test(t.amenity ?? "") ? "school" : /^(hospital|clinic)$/.test(t.amenity ?? "") ? "hospital" : /^(events_venue|conference_centre)$/.test(t.amenity ?? "") ? "events" : t.club || t.leisure === "sports_centre" ? "club" : t.building === "apartments" || t.landuse === "residential" ? "housing" : t.office ? "office" : "other";
  const seen = new Set<string>();
  return places.flatMap((p) => {
    const t = p.tags ?? {}, lat = p.lat ?? p.center?.lat, lng = p.lon ?? p.center?.lon, name = (t["name:en"] ?? t.name ?? "").trim().slice(0, 160);
    if (name.length < 2 || lat === undefined || lng === undefined || seen.has(name.toLowerCase())) return [];
    const kind = kindOf(t);
    if (!kinds.includes(kind)) return [];
    seen.add(name.toLowerCase());
    const email = roleAddress(t.email ?? t["contact:email"]);
    return [{ outsideId: `osm:${p.type}/${p.id}`, name, kind, phone: normalisePhone((t.phone ?? t["contact:phone"] ?? "").split(/[;,]/)[0]!) ?? "", email, emailFrom: email ? "openstreetmap.org" : "", website: webAddress(t.website ?? t["contact:website"] ?? "") ?? "", area: (t["addr:suburb"] ?? t["addr:neighbourhood"] ?? t["addr:street"] ?? "").slice(0, 120), distanceKm: Math.round(distanceKm(from, { lat, lng }) * 10) / 10 }];
  }).sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 200);
}
const MADE_UP: [string, OrgKind, string, number][] = [["Sample Softworks", "office", "Sample Tech Park", 1.2], ["Example Accounts and Co", "office", "Sample Market Road", 0.6], ["Practice Public School", "school", "Sample Lake View", 2.1], ["Demo Care Hospital", "hospital", "Sample Station Road", 2.8], ["Sample Heights Housing Society", "housing", "Sample Lake View", 0.9], ["Example Convention Hall", "events", "Sample Bypass", 4.2], ["Demo Ward Office", "government", "Sample Market Road", 1.7], ["Practice Sports Club", "club", "Sample Park", 1.4], ["Sample Packaging Works", "other", "Sample Industrial Area", 4.6], ["Demo Design Studio", "office", "Sample Tech Park", 1.3], ["Example Logistics", "office", "Sample Bypass", 3.9], ["Practice College of Arts", "school", "Sample College Road", 3.3]];
const recent = new Map<string, { at: number; found: Omit<FoundOrganisation, "known">[] }>();
async function search(who: Principal, id: string, v: { kinds: OrgKind[]; radiusKm: number }) {
  const kinds = [...new Set(v.kinds)].sort(), key = `${id}:${kinds.join()}:${v.radiusKm}`, kept = recent.get(key);
  if (kept && Date.now() - kept.at < 15 * 60_000) return kept.found;
  const [n] = await as(who, (tx) => tx.query<{ lat: number; lng: number }>("select lat, lng from nodes where tenant_id = $1 and is_active and lat is not null and lng is not null order by created_at, id limit 1", [id]));
  if (!n) throw new HttpError(409, "no_place", "Put the shop on the map first, on the outlet's page");
  let found: Omit<FoundOrganisation, "known">[];
  // The practice copy never asks the outside world, and its names cannot be mistaken for real companies.
  if (isLocal() && !process.env.OVERPASS_URL) found = MADE_UP.filter(([, k, , km]) => kinds.includes(k) && km <= v.radiusKm).map(([name, kind, area, km], i) => { const site = `${name.toLowerCase().replace(/[^a-z]+/g, "-")}.example`; return { outsideId: `practice:${name.toLowerCase().replace(/[^a-z]+/g, "-")}`, name, kind, phone: "", email: i % 4 === 3 ? "" : `info@${site}`, emailFrom: i % 4 === 3 ? "" : `https://${site}/contact`, website: `https://${site}`, area, distanceKm: km }; }).sort((a, b) => a.distanceKm - b.distanceKm);
  else {
    const near = `(around:${v.radiusKm * 1000},${n.lat},${n.lng})`, ask = `[out:json][timeout:25];(${kinds.flatMap((k) => TAGS[k].map((t) => `nwr${t}["name"]${near};`)).join("")});out center tags 600;`;
    const res = await fetch(process.env.OVERPASS_URL || "https://overpass-api.de/api/interpreter", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "AccelSMB" }, body: new URLSearchParams({ data: ask }), signal: AbortSignal.timeout(30_000) }).catch(() => null);
    const body = res?.ok ? ((await res.json().catch(() => null)) as { elements?: Place[] } | null) : null;
    if (!body?.elements) throw new HttpError(502, "finder_down", "The map service did not answer. Try again in a few minutes");
    found = readPlaces(body.elements, kinds, n);
  }
  if (recent.size > 200) recent.clear();
  recent.set(key, { at: Date.now(), found });
  return found;
}
export async function findOrganisations(who: Principal, id: string, v: z.output<typeof finderSchema>): Promise<{ practice: boolean; found: FoundOrganisation[] }> {
  const found = await search(who, id, v), known = new Set((await as(who, (tx) => tx.query<{ k: string }>("select coalesce(outside_id, '') as k from organisations where tenant_id = $1 union select lower(name) from organisations where tenant_id = $1", [id]))).map((r) => r.k));
  return { practice: isLocal() && !process.env.OVERPASS_URL, found: found.map((f) => ({ ...f, known: known.has(f.outsideId) || known.has(f.name.toLowerCase()) })) };
}
/** The browser sends only which ones were ticked. The details come from our own search, so nothing can be slipped in. */
export async function addFound(who: Principal, id: string, v: z.output<typeof addFoundSchema>): Promise<{ added: number; skipped: number }> {
  const found = await search(who, id, v), look: { id: string; website: string }[] = [];
  const out = await as(who, async (tx) => {
    let added = 0;
    for (const f of found.filter((x) => v.ids.includes(x.outsideId))) {
      const made = await insert(tx, id, { name: f.name, kind: f.kind, contact: "", phone: f.phone, email: f.email, website: f.website, area: f.area, headcount: null, notes: "" }, "osm", { km: f.distanceKm, from: f.emailFrom, outsideId: f.outsideId });
      if (made) { added++; if (!f.email && f.website) look.push({ id: made, website: f.website }); }
    }
    await log(tx, who, id, "organisation.found", { added });
    return { added, skipped: v.ids.length - added };
  });
  if (look.length && !(isLocal() && !process.env.OVERPASS_URL)) await inBackground(async () => {
    for (const o of look) {
      const hit = await addressOnSite(o.website).catch(() => null);
      if (hit) await as(bot(id), (tx) => tx.query("update organisations set email = $3, email_from = $4 where tenant_id = $1 and id = $2 and email is null", [id, o.id, hit.email, hit.from]));
    }
  });
  return out;
}
/** Does the website's own rule file let ordinary readers open this page? */
export function mayRead(robots: string, path: string): boolean {
  let mine = false, inAgents = false; const rules: { allow: boolean; path: string }[] = [];
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase(), value = m[2]!.trim();
    if (key === "user-agent") { if (!inAgents) mine = false; inAgents = true; if (value === "*" || /^accelsmb/i.test(value)) mine = true; continue; }
    inAgents = false;
    if (mine && value) rules.push({ allow: key === "allow", path: value });
  }
  const fits = rules.filter((r) => new RegExp(`^${r.path.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\$(?=.)/g, "\\$")}`).test(path)).sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return fits[0]?.allow ?? true;
}
/** Reads the home page and one contact page of the organisation's own website, and keeps a general address if it is published there. */
export async function addressOnSite(website: string, get = openPage): Promise<{ email: string; from: string } | null> {
  const home = new URL(website), robots = await openFollowing(new URL("/robots.txt", home).href, get).then((r) => (r.res.ok ? r.res.text() : ""), () => "");
  const { parse } = await import("node-html-parser");
  const read = async (url: string) => { if (!mayRead(robots, new URL(url).pathname)) return null; const { url: at, res } = await openFollowing(url, get); return res.ok && /html/.test(res.headers.get("content-type") ?? "") ? { at, page: parse(await res.text()) } : null; };
  const pick = (p: { at: string; page: ReturnType<typeof parse> }) => {
    const host = new URL(p.at).hostname.replace(/^www\./, ""), written = [...p.page.querySelectorAll('a[href^="mailto:"]').map((a) => decodeURIComponent(a.getAttribute("href")!.slice(7).split("?")[0]!)), ...(p.page.text.match(/[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [])];
    const email = written.map(roleAddress).find((e) => e && (host.endsWith(e.split("@")[1]!) || e.split("@")[1]!.endsWith(host)));
    return email ? { email, from: p.at.slice(0, 300) } : null;
  };
  const first = await read(home.href);
  if (!first) return null;
  const hit = pick(first);
  if (hit) return hit;
  const link = first.page.querySelectorAll("a[href]").map((a) => ({ href: a.getAttribute("href")!, text: a.text })).find((a) => /contact|reach us/i.test(`${a.href} ${a.text}`) && !/^(mailto|tel):/i.test(a.href));
  const next = link && URL.canParse(link.href, first.at) ? new URL(link.href, first.at) : null;
  if (!next || next.hostname !== new URL(first.at).hostname) return null;
  await new Promise((r) => setTimeout(r, 500 + randomInt(500)));
  const second = await read(next.href);
  return second && pick(second);
}
/** Tells the owner once about each follow-up that has come due. */
export async function remindOrganisations(id: string, now: Date): Promise<number> {
  const day = istDay(now), due = await as(bot(id), (tx) => tx.query<{ name: string }>("update organisations set reminded_on = $2::date where tenant_id = $1 and next_on <= $2::date and not do_not_contact and stage not in ('won','lost') and (reminded_on is null or reminded_on < next_on) returning name", [id, day]));
  if (due.length) { const { alertBusiness } = await import("./alerts"); await alertBusiness(id, "alertCompanies", due.slice(0, 5).map((d) => d.name).join(", "), "/app/corporate"); }
  return due.length;
}
