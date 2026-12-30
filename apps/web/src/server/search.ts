import { addDays, contentOn, istDay, seldomOpened, type Principal, type SearchView } from "@accelsmb/core";
import { as, tenantOf, ymd, type Tenant } from "./common";
import { open } from "./content";
import { getDb } from "./db";
import { HttpError } from "./errors";
import { searchToken } from "./google";
import { isLocal } from "./llm";
import { bot } from "./usage";

// What Google Search showed for the client's own domain, kept day by day (ORG-13). Reading only.

const DAYS_SHOWN = 28, API = "https://www.googleapis.com/webmasters/v3/sites";
type Line = { day: string; page: string; word: string; clicks: number; views: number; position: number };
const pathOf = (url: string) => { try { return decodeURIComponent(new URL(url).pathname).replace(/\/+$/, "") || "/"; } catch { return "/"; } };

async function ask<T>(token: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20_000) });
  if (res.status === 401 || res.status === 403) throw new Error("Google does not let us read Search Console. Connect Google again and allow it.");
  if (!res.ok) throw new Error(`Search Console answered ${res.status}`);
  return (await res.json()) as T;
}
/** Google gives figures two or three days late and corrects the newest, so the last days are read again each time. */
async function fromGoogle(token: string, domain: string, from: string, to: string): Promise<Line[]> {
  const { siteEntry = [] } = await ask<{ siteEntry?: { siteUrl: string; permissionLevel: string }[] }>(token, API), own = siteEntry.filter((s) => s.permissionLevel !== "siteUnverifiedUser").map((s) => s.siteUrl);
  const site = [`sc-domain:${domain}`, `https://${domain}/`, `sc-domain:${domain.split(".").slice(1).join(".")}`].find((s) => own.includes(s));
  if (!site) throw new Error(`${domain} is not in this Google account's Search Console`);
  const read = async (dimensions: string[]) => {
    const out: Line[] = [], most = 25_000;
    for (let startRow = 0; startRow < most * 4; startRow += most) {
      const { rows = [] } = await ask<{ rows?: { keys: string[]; clicks: number; impressions: number; position: number }[] }>(token, `${API}/${encodeURIComponent(site)}/searchAnalytics/query`, { startDate: from, endDate: to, dimensions, type: "web", rowLimit: most, startRow });
      out.push(...rows.filter((r) => new URL(r.keys[1]!).hostname === domain).map((r) => ({ day: r.keys[0]!, page: pathOf(r.keys[1]!), word: r.keys[2] ?? "", clicks: r.clicks, views: r.impressions, position: r.position })));
      if (rows.length < most) break;
    }
    return out;
  };
  // Google leaves rare searches out of the list of words, so a page's own total is asked for separately.
  return [...(await read(["date", "page"])), ...(await read(["date", "page", "query"])).filter((l) => l.word)];
}
/** Made-up figures that look the same every time, only to try the screen. They are saved apart from real ones. */
function madeUp(pages: { path: string; title: string }[], from: string, to: string): Line[] {
  const seed = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7), out: Line[] = [];
  for (const p of pages) for (let day = from; day <= to; day = addDays(day, 1)) {
    const n = seed(p.path), views = 6 + ((n + seed(day)) % 14), clicks = n % 2 ? Math.floor(views / 6) : seed(day) % 20 === 0 ? 1 : 0, position = 3 + (n % 12) + (seed(day) % 10) / 10;
    out.push({ day, page: p.path, word: "", clicks, views, position }, { day, page: p.path, word: p.title.toLowerCase(), clicks: 0, views: Math.ceil(views / 2), position });
  }
  return out;
}
const pagesOf = (t: Tenant) => as(bot(t.id), (tx) => tx.query<{ path: string; title: string }>("select case kind when 'area' then '/areas/' else '/articles/' end || slug as path, live->>'title' as title from content_items where tenant_id = $1 and live is not null", [t.id])).then((r) => [{ path: "/", title: t.name }, ...r]);

/** Once a day for each client. Running it again only writes the same figures over themselves. */
export async function syncSearch(tenantId: string, now = new Date()): Promise<boolean> {
  const t = await as(bot(tenantId), (tx) => tenantOf(tx, tenantId));
  if (!contentOn(t, "content_search_results") || !t.domain) return false;
  const token = await searchToken(tenantId), practice = !token;
  if (practice && !isLocal()) return false;
  const [last] = await as(bot(tenantId), (tx) => tx.query<{ day: Date | string | null }>("select max(day) as day from search_results where tenant_id = $1 and practice = $2", [tenantId, practice]));
  const to = addDays(istDay(now), -2), from = last?.day ? addDays(ymd(last.day), -4) : addDays(to, -89);
  const lines = token ? await fromGoogle(token, t.domain, from, to) : madeUp(await pagesOf(t), from, to);
  // One address can come back in two spellings, such as with and without a last slash. They count as one page.
  const one = new Map<string, Line>();
  for (const l of lines) { const key = `${l.day}|${l.page}|${l.word.slice(0, 200)}`, was = one.get(key); one.set(key, was ? { ...was, clicks: was.clicks + l.clicks, views: was.views + l.views, position: (was.position * was.views + l.position * l.views) / Math.max(1, was.views + l.views) } : { ...l, word: l.word.slice(0, 200) }); }
  const all = [...one.values()];
  await as(bot(tenantId), async (tx) => {
    for (let i = 0; i < all.length; i += 1000) await tx.query(`insert into search_results (tenant_id, practice, day, page, word, clicks, views, position) select $1, $2, x.day::date, x.page, x.word, x.clicks, x.views, x.position from jsonb_to_recordset($3::jsonb) as x(day text, page text, word text, clicks integer, views integer, position numeric)
      on conflict (tenant_id, practice, day, page, word) do update set clicks = excluded.clicks, views = excluded.views, position = excluded.position`, [tenantId, practice, JSON.stringify(all.slice(i, i + 1000))]);
  });
  return true;
}
/** Clients whose figures were not read today. After a failure it tries again an hour later. */
export async function dueSearch(now: Date): Promise<{ id: string; tenantId: string }[]> {
  return (await getDb()).system((tx) => tx.query<{ id: string; tenantId: string }>(`select t.id, t.id as "tenantId" from tenants t left join content_settings s on s.tenant_id = t.id where t.status <> 'suspended' and t.custom_domain is not null and t.modules->>'content' = 'true' and t.modules->>'content_search_results' = 'true'
    and (s.search_read_on is null or s.search_read_on < $1::date) and (s.search_tried_at is null or s.search_tried_at < $2::timestamptz - interval '1 hour') order by t.id`, [istDay(now), now.toISOString()]));
}

export async function searchView(who: Principal, id: string): Promise<SearchView> {
  const token = await searchToken(id).then((x) => !!x, () => false);
  return as(who, async (tx) => {
    const t = await open(tx, id);
    if (!contentOn(t, "content_search_results")) throw new HttpError(409, "not_set_up", "This is switched off for this client");
    const practice = !token && isLocal(), [last] = await tx.query<{ day: Date | string | null }>("select max(day) as day from search_results where tenant_id = $1 and practice = $2", [id, practice]), latest = last?.day ? ymd(last.day) : null, from = latest && addDays(latest, 1 - DAYS_SHOWN);
    const [note] = await tx.query<{ error: string | null }>("select nullif(search_error, '') as error from content_settings where tenant_id = $1", [id]);
    const rows = latest ? await tx.query<{ page: string; word: string; clicks: number; views: number; position: number }>("select page, word, sum(clicks)::int as clicks, sum(views)::int as views, (sum(position * views) / greatest(sum(views), 1))::float8 as position from search_results where tenant_id = $1 and practice = $2 and day between $3 and $4 group by page, word order by views desc limit 5000", [id, practice, from, latest]) : [];
    const titles = new Map((await tx.query<{ path: string; title: string }>("select case kind when 'area' then '/areas/' else '/articles/' end || slug as path, title from content_items where tenant_id = $1 and first_live_at is not null and status <> 'cancelled'", [id])).map((p) => [p.path, p.title]));
    const pages = rows.filter((r) => !r.word).map((p) => ({ path: p.page, title: titles.get(p.page) ?? "", views: p.views, clicks: p.clicks, position: Math.round(p.position * 10) / 10, low: seldomOpened(p), words: rows.filter((w) => w.word && w.page === p.page).slice(0, 5).map(({ word, views, clicks }) => ({ word, views, clicks })) }));
    return { latest, from, practice, connected: token, problem: note?.error ?? null, views: pages.reduce((n, p) => n + p.views, 0), clicks: pages.reduce((n, p) => n + p.clicks, 0), pages: pages.slice(0, 100) };
  });
}
/** Runs the reading and keeps the reason when Google refuses, so that the screen can say it. */
export async function readSearch(tenantId: string, now = new Date()): Promise<boolean> {
  const keep = (read: boolean, error = "") => as(bot(tenantId), (tx) => tx.query(`insert into content_settings (tenant_id, search_read_on, search_tried_at, search_error) values ($1, case when $2::boolean then $3::date end, $4, $5)
    on conflict (tenant_id) do update set search_read_on = coalesce(excluded.search_read_on, content_settings.search_read_on), search_tried_at = excluded.search_tried_at, search_error = excluded.search_error`, [tenantId, read, istDay(now), now.toISOString(), error]));
  try { const done = await syncSearch(tenantId, now); await keep(done); return done; } catch (e) { await keep(false, (e as Error).message.slice(0, 200)); throw e; }
}
