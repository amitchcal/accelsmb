import { agencySchema, auditPoints, auditScore, prospectAuditSchema, growthSchema, normalisePhone, parseCsv, toCsv, type AgencyBrand, type GrowthSettings, type Principal, type Prospect, type prospectSchema, type updateProspectSchema } from "@accelsmb/core";
import type { z } from "zod";
import { cache } from "react";
import { as, iso, log } from "./common";
import { getDb } from "./db";
import { HttpError, forbidden, notFound } from "./errors";

const only = (who: Principal) => { if (who.role !== "agency_admin") throw forbidden(); };
/** The agency's own name and colour, used on staff screens and in the small credit on client sites (ADM-03). */
export const agencyBrand = cache(async (): Promise<AgencyBrand> => agencySchema.parse((await (await getDb()).system((tx) => tx.query<{ data: unknown }>("select data from agency_settings")))[0]?.data ?? {}));
export const saveAgency = (who: Principal, v: AgencyBrand) => { only(who); return as(who, (tx) => tx.query("insert into agency_settings (data) values ($1) on conflict (only_row) do update set data = excluded.data, updated_at = now()", [JSON.stringify(v)])).then(() => undefined); };
export const getGrowth = (who: Principal, id: string): Promise<GrowthSettings> => as(who, async (tx) => growthSchema.parse((await tx.query<{ growth: unknown }>("select growth from tenants where id = $1", [id]))[0]?.growth ?? {}));
export const saveGrowth = (who: Principal, id: string, v: GrowthSettings) => { only(who); return as(who, async (tx) => { if (!(await tx.query("update tenants set growth = $2, updated_at = now() where id = $1 returning id", [id, JSON.stringify(v)])).length) throw notFound(); await log(tx, who, id, "growth.updated", v); }); };

// ---- The agency's own prospects (ACQ-05)
export const listProspects = (who: Principal): Promise<Prospect[]> => as(who, async (tx) => (await tx.query<Omit<Prospect, "score"> & { answers: unknown; site: number | null }>(`select p.id, p.name, p.phone, p.email, p.city, p.category, p.stage, p.notes, p.source, p.website, p.tenant_id as "tenantId", p.created_at as "createdAt", a.answers, (a.site->>'score')::int as site
  from prospects p left join lateral (select answers, site from prospect_audits x where x.prospect_id = p.id order by x.created_at desc limit 1) a on true order by (p.stage in ('client','lost')), p.created_at desc limit 1000`)).map(({ answers, site, ...p }) => ({ ...p, createdAt: iso(p.createdAt)!, score: answers ? auditScore(auditPoints(prospectAuditSchema.parse(answers), site)) : null })));
export const addProspect = (who: Principal, v: z.output<typeof prospectSchema>) => as(who, async (tx) => { const [p] = await tx.query<{ id: string }>("insert into prospects (name, phone, email, city, category, notes, website, source) values ($1,$2,$3,$4,$5,$6,$7,'manual') returning id", [v.name, v.phone, v.email, v.city, v.category, v.notes, v.website || null]); return { id: p!.id }; });
export const updateProspect = (who: Principal, prospectId: string, v: z.output<typeof updateProspectSchema>) => as(who, async (tx) => { if (!(await tx.query("update prospects set stage = coalesce($2, stage), notes = coalesce($3, notes) where id = $1 returning id", [prospectId, v.stage ?? null, v.notes ?? null])).length) throw notFound(); });
/** A spreadsheet with a header row: name, phone, email, city, category. */
export const importProspects = (who: Principal, csv: string) => as(who, async (tx) => {
  const rows = parseCsv(csv);
  if (rows.length > 5000) throw new HttpError(400, "invalid", "Bring in up to 5,000 rows at a time");
  let added = 0, skipped = 0;
  for (const r of rows) {
    const name = (r.name ?? r.business ?? "").slice(0, 160), phone = normalisePhone(r.phone ?? r.mobile ?? ""), email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email ?? "") ? r.email! : null;
    if (name.length < 2 || (phone && (await tx.query("select 1 from prospects where phone = $1", [phone])).length)) { skipped++; continue; }
    await tx.query("insert into prospects (name, phone, email, city, category, source) values ($1,$2,$3,$4,$5,'csv')", [name, phone, email, (r.city ?? "").slice(0, 80), (r.category ?? "").slice(0, 80)]); added++;
  }
  return { added, skipped };
});
export async function exportProspects(who: Principal): Promise<Response> {
  const rows = await listProspects(who);
  return new Response(`\uFEFF${toCsv([["name", "phone", "email", "city", "category", "stage", "notes"], ...rows.map((p) => [p.name, p.phone, p.email, p.city, p.category, p.stage, p.notes])])}`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="prospects.csv"', "cache-control": "no-store" } });
}
/** Looks businesses up on Google Maps. Google's terms do not allow keeping or exporting these, so they are only shown. */
export async function findBusinesses(who: Principal, query: string): Promise<{ ready: boolean; places: { id: string; name: string; address: string; phone: string; website: string; mapsUrl: string }[] }> {
  only(who);
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return { ready: false, places: [] };
  const f = ["id", "displayName", "formattedAddress", "nationalPhoneNumber", "websiteUri", "googleMapsUri"];
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", { method: "POST", headers: { "content-type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": f.map((x) => `places.${x}`).join(",") }, body: JSON.stringify({ textQuery: query, pageSize: 20 }), signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok) throw new HttpError(502, "google_refused", "Google Maps did not answer");
  const r = (await res.json()) as { places?: { id: string; displayName?: { text?: string }; formattedAddress?: string; nationalPhoneNumber?: string; websiteUri?: string; googleMapsUri?: string }[] };
  return { ready: true, places: (r.places ?? []).map((p) => ({ id: p.id, name: p.displayName?.text ?? "", address: p.formattedAddress ?? "", phone: p.nationalPhoneNumber ?? "", website: p.websiteUri ?? "", mapsUrl: p.googleMapsUri ?? "" })) };
}
