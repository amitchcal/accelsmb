import { VERTICAL_PRESETS, detailsSchema, istDay, searchQuestions, type AuditResult, type DiscoveryView, type Principal, type SearchCheck, type searchCheckSchema } from "@accelsmb/core";
import type { z } from "zod";
import { as, iso, staffId, tenantOf } from "./common";

const average = (r: AuditResult) => { const s = r.scores.flatMap((x) => (x.score === null ? [] : [x.score])); return s.length ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : 0; };
/** What helps nearby people, Google and AI assistants find this business, and what is still missing (GET-01). */
export const discovery = (who: Principal, id: string): Promise<DiscoveryView> => as(who, async (tx) => {
  const t = await tenantOf(tx, id), p = t.profile, today = istDay();
  const [c] = await tx.query<{ items: number; faqs: number; photos: number; google: boolean; tag: boolean }>(
    `select (select count(*)::int from catalog_items where tenant_id = $1 and is_active) as items, (select count(*)::int from faqs where tenant_id = $1) as faqs, (select count(*)::int from media where tenant_id = $1) as photos,
       exists (select 1 from connections where tenant_id = $1 and provider = 'google' and external_id is not null) as google, exists (select 1 from source_links where tenant_id = $1 and medium = 'maps' and is_active) as tag`, [id]);
  const searches = (await tx.query<SearchCheck>(`select id, place, question, found, position, note, checked_on::text as "checkedOn" from search_checks where tenant_id = $1 order by checked_on desc, created_at desc limit 60`, [id]));
  const visits = await tx.query<DiscoveryView["visits"][number]>(`select medium, coalesce(sum(visits) filter (where day > $2::date - 30), 0)::int as now, coalesce(sum(visits) filter (where day <= $2::date - 30), 0)::int as before from site_visits where tenant_id = $1 and day > $2::date - 60 group by 1 order by 2 desc`, [id, today]);
  const audits = await tx.query<{ at: Date; result: AuditResult }>(`(select created_at as at, result from site_audits where tenant_id = $1 order by created_at limit 1) union all (select created_at, result from site_audits where tenant_id = $1 order by created_at desc limit 1)`, [id]);
  const mark = (a?: { at: Date; result: AuditResult }) => (a ? { at: iso(a.at)!, score: average(a.result) } : null), site = { first: mark(audits[0]), last: mark(audits[1]) };
  const recent = searches.some((s) => s.checkedOn > new Date(Date.parse(today) - 35 * 86_400_000).toISOString().slice(0, 10));
  return {
    url: t.modules.website ? t.url : null, details: detailsSchema.parse(p), questions: searchQuestions(VERTICAL_PRESETS[t.vertical].searchWord, p.city, p.areas), searches, visits, site,
    checks: [
      { id: "live", ok: t.modules.website, by: "agency" }, { id: "contact", ok: !!(p.phone && p.address && p.city), by: "owner" }, { id: "hours", ok: Object.keys(p.hours).length === 7, by: "owner" }, { id: "mapsLink", ok: !!p.mapsUrl, by: "owner" },
      { id: "areas", ok: p.areas.length > 0, by: "owner" }, { id: "about", ok: p.about.length >= 150, by: "owner" }, { id: "items", ok: c!.items >= 5, by: "agency" }, { id: "questions", ok: c!.faqs >= 3, by: "agency" }, { id: "photos", ok: c!.photos >= 3, by: "agency" },
      { id: "reviewLink", ok: !!p.googleReviewUrl, by: "owner" }, { id: "google", ok: c!.google, by: "agency" }, { id: "site", ok: (site.last?.score ?? 0) >= 80, by: "agency" }, { id: "searched", ok: recent, by: "owner" }, { id: "mapsTag", ok: c!.tag, by: "agency" },
    ],
  };
});
/** A person looks, and writes down what they saw. The software never searches by itself, because Google and the assistants forbid it. */
export const addSearchCheck = (who: Principal, id: string, v: z.output<typeof searchCheckSchema>) => as(who, async (tx) => {
  const [c] = await tx.query<{ id: string }>("insert into search_checks (tenant_id, place, question, found, position, note, checked_on, checked_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id", [id, v.place, v.question, v.found, v.found ? v.position : null, v.note, istDay(), staffId(who)]);
  return { id: c!.id };
});
