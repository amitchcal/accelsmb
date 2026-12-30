import { profileSchema, type Audit, type AuditFinding, type AuditResult, type Principal } from "@accelsmb/core";
import { parse, type HTMLElement } from "node-html-parser";
import { getDb } from "./db";
import { HttpError, notFound } from "./errors";
import registry from "./finding-ids.json";
import { siteUrl } from "./site-url";

// The checks, weights and scoring rules come from the agency's own seo-geo-aeo project, so both tools speak the same language.
type Verdict = { status: "fail" | "warn" | "pass"; detail?: string; severity?: string; /** share of pages affected; 1 = whole site */ share?: number } | null;
interface Page { url: string; status: number; html: HTMLElement; raw: string; text: string; words: number; ld: Record<string, unknown>[]; ms: number }
export type Fetcher = (url: string) => Promise<Response>;
const visit: Fetcher = (url) => fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { "user-agent": "AccelSMB-SiteAudit" } });
const AI_SEARCH_BOTS = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Claude-User", "Bingbot", "Googlebot"];

async function load(url: string, get: Fetcher): Promise<Page> {
  const start = performance.now(), res = await get(url), raw = await res.text(), html = parse(raw, { blockTextElements: { script: true, style: false } });
  const ld = html.querySelectorAll('script[type="application/ld+json"]').flatMap((s) => { try { const v = JSON.parse(s.rawText) as Record<string, unknown>; return Array.isArray(v["@graph"]) ? (v["@graph"] as Record<string, unknown>[]) : [v]; } catch { return [{ "@type": "INVALID" }]; } });
  const body = parse(raw, { blockTextElements: { script: false, style: false } }).querySelector("body")?.structuredText ?? "";
  return { url, status: res.status, html, raw, text: body, words: body.split(/\s+/).filter(Boolean).length, ld, ms: performance.now() - start };
}

/** Is this robot blocked from the whole site? Reads the group that names it, else the group for everyone. */
export function blocked(robots: string, bot: string): boolean {
  const groups: { agents: string[]; rules: string[] }[] = [];
  let open = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*(user-agent|disallow|allow)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    if (m[1]!.toLowerCase() === "user-agent") { if (!open) groups.push({ agents: [], rules: [] }); groups.at(-1)!.agents.push(m[2]!.trim().toLowerCase()); open = true; }
    else { open = false; if (m[1]!.toLowerCase() === "disallow") groups.at(-1)?.rules.push(m[2]!.trim()); }
  }
  const g = groups.find((x) => x.agents.some((a) => a !== "*" && bot.toLowerCase().includes(a))) ?? groups.find((x) => x.agents.includes("*"));
  return !!g?.rules.includes("/");
}

export async function auditSite(base: string, facts: { name: string; phone: string; social: number }, get: Fetcher = visit, /** Someone else's website: only its home page, and no questions about pages only ours have. */ other = false): Promise<AuditResult> {
  const pages = await Promise.all((other ? [base] : [base, `${base}/privacy`, `${base}/terms`]).map((u) => load(u, get)));
  const home = pages[0]!, origin = new URL(base).origin;
  const text = async (url: string) => { const r = await get(url); return { ok: r.status === 200, body: await r.text() }; };
  const [robots, sitemap, llms] = await Promise.all([text(`${origin}/robots.txt`), text(`${base}/sitemap.xml`), text(`${base}/llms.txt`)]);
  const listed = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
  const share = (bad: Page[]) => bad.length / pages.length;
  const on = (bad: Page[], detail: string): Verdict => (bad.length ? { status: "fail", detail: `${detail}: ${bad.map((p) => new URL(p.url).pathname).join(", ")}`, share: share(bad) } : { status: "pass" });
  const need = (ok: boolean, detail: string): Verdict => (ok ? { status: "pass" } : { status: "fail", detail });
  const attr = (p: Page, sel: string, name: string) => p.html.querySelector(sel)?.getAttribute(name)?.trim() ?? "";
  const title = (p: Page) => p.html.querySelector("title")?.text.trim() ?? "", desc = (p: Page) => attr(p, 'meta[name="description"]', "content");
  const all = home.ld, business = all.find((x) => "telephone" in x || "address" in x), faq = all.find((x) => x["@type"] === "FAQPage") as { mainEntity?: { name?: string }[] } | undefined;
  const headings = home.html.querySelectorAll("summary, h3").map((h) => h.text.trim()), questions = headings.filter((q) => q.endsWith("?"));
  const imgs = pages.flatMap((p) => p.html.querySelectorAll("img"));
  const links = [...new Set(pages.flatMap((p) => p.html.querySelectorAll("a[href]").map((a) => a.getAttribute("href")!).filter((h) => !/^(#|tel:|mailto:)/.test(h)).map((h) => new URL(h, p.url).href.split("#")[0]!).filter((h) => h.startsWith(origin))))].slice(0, 30);
  const linkStatus = await Promise.all(links.map(async (l) => ({ l, s: await get(l).then((r) => r.status, () => 0) })));
  const secure = origin.startsWith("https:"), local = /\/\/(localhost|127\.)/.test(origin);

  const checks: Record<string, () => Verdict> = {
    "SEO-CRAWL-ROBOTS": () => need(robots.ok && !blocked(robots.body, "Googlebot") && !blocked(robots.body, "Bingbot"), "robots.txt is missing or blocks Google or Bing"),
    "SEO-CRAWL-SITEMAP-MISSING": () => need(sitemap.ok, "No sitemap at /sitemap.xml"),
    "SEO-CRAWL-SITEMAP-INVALID": () => (sitemap.ok ? need(listed.length > 0 && listed.every((u) => URL.canParse(u)), "The sitemap lists no usable address") : null),
    "SEO-CRAWL-SITEMAP-COVERAGE": () => (sitemap.ok && !other ? need(listed.some((u) => u.replace(/\/$/, "") === base), "The home page is not in the sitemap") : null),
    "SEO-CRAWL-STATUS": () => on(pages.filter((p) => p.status !== 200), "These pages do not open"),
    "SEO-CRAWL-BROKEN-LINKS": () => { const bad = linkStatus.filter((x) => x.s >= 400); return need(!bad.length, `Broken links: ${bad.map((x) => new URL(x.l).pathname).join(", ")}`); },
    "SEO-CRAWL-LINKS-TO-REDIRECTS": () => { const bad = linkStatus.filter((x) => x.s >= 300 && x.s < 400); return need(!bad.length, `Links that redirect: ${bad.map((x) => new URL(x.l).pathname).join(", ")}`); },
    "SEO-CRAWL-CANONICAL": () => on(pages.filter((p) => !attr(p, 'link[rel="canonical"]', "href")), "No canonical address"),
    "SEO-CRAWL-NOINDEX": () => (/noindex/i.test(attr(home, 'meta[name="robots"]', "content")) ? { status: "fail", severity: "critical", detail: "The home page tells search engines to stay away" } : { status: "pass" }),
    "SEO-CRAWL-ORPHANS": () => { const seen = new Set([...links.map((l) => l.replace(/\/$/, "")), base]), lost = listed.filter((u) => !seen.has(u.replace(/\/$/, ""))); return sitemap.ok && !other ? need(!lost.length, `In the sitemap but not linked: ${lost.join(", ")}`) : null; },
    "SEO-CRAWL-META-REFRESH": () => on(pages.filter((p) => p.html.querySelector('meta[http-equiv="refresh"]')), "Uses meta refresh"),
    "SEO-ONPAGE-TITLE-MISSING": () => on(pages.filter((p) => !title(p)), "No title"),
    "SEO-ONPAGE-TITLE-DUP": () => need(new Set(pages.map(title)).size === pages.length, "Two pages share a title"),
    "SEO-ONPAGE-TITLE-LENGTH": () => (title(home).length >= 30 && title(home).length <= 60 ? { status: "pass" } : { status: "warn", detail: `The home page title has ${title(home).length} characters; 30 to 60 works best. A city or tagline helps.`, share: 1 / pages.length }),
    "SEO-ONPAGE-DESC-MISSING": () => on(pages.filter((p) => !desc(p)), "No description"),
    "SEO-ONPAGE-DESC-DUP": () => need(new Set(pages.map(desc)).size === pages.length, "Two pages share a description"),
    "SEO-ONPAGE-DESC-LENGTH": () => (desc(home).length >= 70 && desc(home).length <= 160 ? { status: "pass" } : { status: "warn", detail: `The home page description has ${desc(home).length} characters; 70 to 160 works best. Write more in "About the business".`, share: 1 / pages.length }),
    "SEO-ONPAGE-HEADINGS": () => on(pages.filter((p) => p.html.querySelectorAll("h1").length !== 1), "Does not have exactly one main heading"),
    "SEO-ONPAGE-ALT": () => (imgs.length ? need(imgs.every((i) => (i.getAttribute("alt") ?? "").trim()), "A picture has no description") : null),
    "SEO-ONPAGE-URLS": () => need(links.every((l) => !/[A-Z_]/.test(new URL(l).pathname) || /\/_next\//.test(l)), "A web address uses capitals or underscores"),
    "SEO-ONPAGE-LANG": () => on(pages.filter((p) => !p.html.querySelector("html")?.getAttribute("lang")), "The page's language is not stated"),
    "SEO-TECH-MOBILE": () => on(pages.filter((p) => !/width=device-width/.test(attr(p, 'meta[name="viewport"]', "content")) || /user-scalable=no|maximum-scale=1(\D|$)/.test(attr(p, 'meta[name="viewport"]', "content"))), "Not set up for phones, or zoom is blocked"),
    "SEO-TECH-HTTPS": () => (local ? null : need(secure, "The site is not on https")),
    "SEO-TECH-MIXED": () => (secure ? need(!pages.some((p) => /(?:src|srcset)="http:\/\//.test(p.raw)), "A secure page loads something over plain http") : null),
    "SEO-TECH-PAGE-WEIGHT": () => on(pages.filter((p) => p.raw.length > 500_000), "Page is over 500 KB before pictures"),
    "SEO-SD-ERRORS": () => need(!pages.some((p) => p.ld.some((x) => x["@type"] === "INVALID")), "Structured data cannot be read"),
    "SEO-SD-NONE": () => need(all.length > 0, "The home page has no structured data"),
    "SEO-SOCIAL-TAGS": () => on(pages.filter((p) => !attr(p, 'meta[property="og:title"]', "content")), "No sharing preview"),
    "SEO-CONTENT-THIN": () => (home.words >= 200 ? { status: "pass" } : { status: "fail", detail: `The home page has ${home.words} words; aim for 200. Add items, questions and more about the business.`, share: 1 / pages.length }),
    "AEO-ANSWER-QHEADINGS": () => need(questions.length >= 3, `The home page answers ${questions.length} ${questions.length === 1 ? "question" : "questions"}; add at least 3 under "Questions customers ask"`),
    "AEO-SCHEMA-FAQ": () => (faq || questions.length ? need((faq?.mainEntity?.length ?? 0) > 0 && faq!.mainEntity!.every((q) => headings.includes(q.name?.trim() ?? "")), "Question markup is missing or does not match what visitors see") : null),
    "AEO-LOCAL-SCHEMA": () => { const missing = ["name", "telephone", "address", "openingHoursSpecification"].filter((k) => !business?.[k]); return need(!missing.length, `Business markup lacks: ${missing.join(", ")}. Fill in the business profile.`); },
    "AEO-LOCAL-NAP": () => (other ? need(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|\b0\d{2,4}[\s-]?\d{6,8}\b/.test(home.text) || home.raw.includes("tel:"), "No phone number on the home page") : facts.phone ? on(pages.filter((p) => !p.raw.includes(facts.phone)), "The phone number is missing or different") : { status: "warn", detail: "No phone number in the business profile" }),
    "AEO-ENTITY-CLARITY": () => need(home.text.includes(facts.name) && home.words > 60 && !!desc(home), "The home page does not say plainly who you are"),
    "GEO-ACCESS-AI-SEARCH-BOTS": () => { const no = AI_SEARCH_BOTS.filter((b) => blocked(robots.body, b)); return need(!no.length, `Blocked: ${no.join(", ")}`); },
    "GEO-ACCESS-LLMSTXT": () => need(llms.ok && /^# \S/.test(llms.body), "No /llms.txt"),
    "GEO-ACCESS-NOJS": () => need(home.words > 40, "The words do not appear until scripts run"),
    "GEO-HTML-SEMANTIC": () => on(pages.filter((p) => !p.html.querySelector("main")), "The main content is not marked"),
    "GEO-CITE-TRUST-PAGES": () => other ? need(home.html.querySelectorAll("a[href]").some((a) => /about|contact/i.test(`${a.getAttribute("href")} ${a.text}`)), "No About or contact page") : need(!!home.html.querySelector("#about") && !!home.html.querySelector("#visit"), "No About or contact section"),
    "GEO-CLAIM-FACTS-PAGE": () => need(llms.ok && llms.body.length > 200, "No single place lists the key facts"),
    "GEO-ENTITY-ORG-SCHEMA": () => { const missing = ["name", "url", "description"].filter((k) => !business?.[k]); return need(!missing.length, `Identity markup lacks: ${missing.join(", ")}`); },
    "GEO-ENTITY-SAMEAS": () => other ? need(home.html.querySelectorAll("a[href]").some((a) => /instagram|facebook|youtube|linkedin/i.test(a.getAttribute("href") ?? "")), "No links to social pages") : need(facts.social > 0, "No Instagram, Facebook or Google profile links in the business profile"),
  };

  const findings: AuditFinding[] = registry.ids.map((r) => {
    const v = checks[r.id]?.() ?? null;
    const base = { id: r.id, skill: r.skill, category: r.category, title: r.title };
    if (!v) return { ...base, status: "not_assessed", severity: "none", detail: "" };
    return { ...base, status: v.status, severity: v.status === "pass" ? "none" : v.severity ?? r.default_severity, detail: v.detail ?? "", ...(v.share === undefined ? {} : { share: v.share }) };
  });
  const POINTS: Record<string, number> = { critical: 60, high: 30, medium: 15, low: 6, info: 0 };
  const scores = Object.entries(registry.categories).map(([skill, weights]) => {
    let sum = 0, weight = 0;
    for (const [category, w] of Object.entries(weights)) {
      const mine = findings.filter((f) => f.skill === skill && f.category === category && f.status !== "not_assessed") as (AuditFinding & { share?: number })[];
      if (!mine.length) continue;
      const lost = mine.filter((f) => f.status !== "pass").reduce((n, f) => { const s = f.share ?? 1; return n + POINTS[f.severity]! * (s >= 0.25 ? 1 : s >= 0.05 ? 0.7 : 0.4) * (f.status === "warn" ? 0.6 : 1); }, 0);
      sum += Math.max(0, 100 - lost) * w; weight += w;
    }
    return { skill, score: weight ? Math.round((sum / weight) * 10) / 10 : null };
  });
  return { url: base, pages: pages.length, scores, findings, total: findings.length, assessed: findings.filter((f) => f.status !== "not_assessed").length };
}

export async function runAudit(who: Principal, id: string, get?: Fetcher): Promise<Audit> {
  const db = await getDb();
  const [t] = await db.as(who, (tx) => tx.query<{ slug: string; name: string; domain: string | null; profile: unknown; live: boolean }>("select slug, name, custom_domain as domain, profile, status <> 'suspended' and modules->>'website' = 'true' as live from tenants where id = $1", [id]));
  if (!t) throw notFound();
  if (!t.live) throw new HttpError(409, "invalid", "Switch the Website module on first");
  const p = profileSchema.parse(t.profile);
  const result = await auditSite(siteUrl(t), { name: t.name, phone: p.phone, social: p.socialLinks.length }, get).catch((e) => { console.error("Audit failed", e); throw new HttpError(502, "error", "The website could not be opened for checking"); });
  const [a] = await db.as(who, (tx) => tx.query<{ id: string; createdAt: Date }>(`insert into site_audits (tenant_id, result) values ($1,$2) returning id, created_at as "createdAt"`, [id, JSON.stringify(result)]));
  return { id: a!.id, createdAt: new Date(a!.createdAt).toISOString(), result };
}
export const listAudits = async (who: Principal, id: string): Promise<Audit[]> =>
  (await (await getDb()).as(who, (tx) => tx.query<Audit>(`select id, result, created_at as "createdAt" from site_audits where tenant_id = $1 order by created_at desc limit 2`, [id]))).map((a) => ({ ...a, createdAt: new Date(a.createdAt).toISOString() }));
