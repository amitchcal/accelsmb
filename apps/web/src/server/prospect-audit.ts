import { prospectAuditSchema, type AuditResult, type Principal, type ProspectAudit } from "@accelsmb/core";
import type { z } from "zod";
import { auditSite, type Fetcher } from "./audit";
import { agencyBrand } from "./agency";
import { as, iso, newToken } from "./common";
import { getDb } from "./db";
import { forbidden, notFound } from "./errors";
import { openFollowing, openPage } from "./safe-fetch";

type Site = { score: number | null; faults: string[]; problem: string | null };
/** Looks at a website that is not ours: the home page only, with the checks that are fair for any site. */
export async function lookAtSite(url: string, name: string, phone: string, get: Fetcher = openPage): Promise<Site> {
  try {
    const home = await openFollowing(url, get);
    if (home.res.status >= 400) return { score: null, faults: [], problem: "closed" };
    const r: AuditResult = await auditSite(home.url.replace(/[?#].*$/, "").replace(/\/$/, ""), { name, phone, social: 0 }, get, true);
    const scores = r.scores.flatMap((s) => (s.score === null ? [] : [s.score])), order = { critical: 0, high: 1, medium: 2, low: 3 } as Record<string, number>;
    return { score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null, faults: r.findings.filter((f) => f.status === "fail").sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9)).slice(0, 8).map((f) => f.title), problem: null };
  } catch (e) { console.error("Prospect site could not be opened", (e as Error).message); return { score: null, faults: [], problem: "closed" }; }
}
type Row = { id: string; token: string; createdAt: Date; expiresAt: Date; answers: unknown; site: Site | null };
const shape = (r: Row): ProspectAudit => ({ id: r.id, token: r.token, createdAt: iso(r.createdAt)!, expiresAt: iso(r.expiresAt)!, answers: prospectAuditSchema.parse(r.answers), siteScore: r.site?.score ?? null, siteFaults: r.site?.faults ?? [], siteProblem: r.site?.problem ?? null });
const ROW = `a.id, a.token, a.created_at as "createdAt", a.expires_at as "expiresAt", a.answers, a.site`;
export const listProspectAudits = (who: Principal, prospectId: string): Promise<ProspectAudit[]> => as(who, async (tx) => (await tx.query<Row>(`select ${ROW} from prospect_audits a where a.prospect_id = $1 order by a.created_at desc limit 20`, [prospectId])).map(shape));
export async function auditProspect(who: Principal, prospectId: string, v: z.output<typeof prospectAuditSchema>, get?: Fetcher): Promise<ProspectAudit> {
  if (who.role !== "agency_admin") throw forbidden();
  const [p] = await as(who, (tx) => tx.query<{ name: string; phone: string | null }>("select name, phone from prospects where id = $1", [prospectId]));
  if (!p) throw notFound();
  const site = v.website ? await lookAtSite(v.website, p.name, p.phone ?? "", get) : null;
  return as(who, async (tx) => {
    await tx.query("update prospects set website = $2, stage = case when stage = 'new' then 'contacted' else stage end where id = $1", [prospectId, v.website || null]);
    return shape((await tx.query<Row>(`with a as (insert into prospect_audits (prospect_id, token, answers, site) values ($1,$2,$3,$4) returning *) select ${ROW} from a`, [prospectId, newToken(), JSON.stringify(v), site && JSON.stringify(site)]))[0]!);
  });
}
/** The report behind its private link, for 60 days. The owner of the business needs no account to read it. */
export async function auditReport(token: string) {
  if (!/^[A-Za-z0-9_-]{24}$/.test(token)) return null;
  const [r] = await (await getDb()).system((tx) => tx.query<Row & { name: string; city: string }>(`select ${ROW}, p.name, p.city from prospect_audits a join prospects p on p.id = a.prospect_id where a.token = $1 and a.expires_at > now()`, [token]));
  return r ? { audit: shape(r), name: r.name, city: r.city, agency: await agencyBrand() } : null;
}
