import { notFound } from "next/navigation";
import { FIGURES, LOCALES, LOCALE_NAMES, auditPoints, auditScore, formatPaise, isLocale, missedValue, translate, type Locale, type MessageKey } from "@accelsmb/core";
import { PrintButton } from "@/components/print-button";
import { auditReport } from "@/server/prospect-audit";
export const metadata = { title: "Business audit", referrer: "no-referrer", robots: { index: false } };
export const dynamic = "force-dynamic";
/** What the owner of a business that is not yet a client reads: today on one side, where it can go on the other. */
export default async function AuditPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string | string[] }> }) {
  const [{ token }, { lang }] = await Promise.all([params, searchParams]), r = await auditReport(token);
  if (!r) notFound();
  const locale: Locale = isLocale(lang) ? lang : "en", t = (k: MessageKey) => translate(locale, k), a = r.audit.answers, points = auditPoints(a, r.audit.siteScore), score = auditScore(points), lost = missedValue(a);
  const missing = points.filter((p) => p.state === "missing"), good = points.filter((p) => p.state === "good"), unknown = points.filter((p) => p.state === "unknown"), rows = FIGURES.filter((f) => a.figures[f] !== undefined || a.targets[f] !== undefined);
  const show = (f: (typeof FIGURES)[number], v: number | undefined) => (v === undefined ? "–" : f === "salesPaise" ? formatPaise(v) : v.toLocaleString("en-IN"));
  return (
    <main lang={locale === "hinglish" ? "hi-Latn" : locale} className="mx-auto grid max-w-3xl gap-6 px-5 py-8">
      <div className="no-print flex flex-wrap items-center justify-between gap-3"><nav aria-label="Language" className="flex flex-wrap gap-2">{LOCALES.map((l) => <a key={l} href={`?lang=${l}`} aria-current={l === locale ? "true" : undefined} className={l === locale ? "btn-main" : "btn-quiet"}>{LOCALE_NAMES[l]}</a>)}</nav><PrintButton label={t("printPage")} /></div>
      <header><p className="font-semibold text-muted">{r.agency.name}</p><h1 className="text-3xl font-bold">{t("auditTitle")}</h1><p className="mt-1 text-xl">{t("auditFor")}: <strong>{[r.name, r.city].filter(Boolean).join(", ")}</strong></p></header>
      {score !== null && <section className="panel p-5"><p className="flex flex-wrap items-baseline gap-x-3"><strong className="text-6xl tabular-nums text-brand">{score}%</strong><span className="text-lg">{t("auditScoreIs")}</span></p><p className="mt-1 text-muted">{good.length} / {good.length + missing.length}</p>{a.googleRating !== null && <p className="mt-2">Google: <strong>{a.googleRating}</strong> / 5{a.googleReviews !== null && ` (${a.googleReviews.toLocaleString("en-IN")})`}</p>}</section>}
      {rows.length > 0 && <section className="panel p-5"><h2 className="text-xl font-bold">{t("auditFigures")}</h2><table className="mt-2 w-full"><thead><tr className="text-left text-muted"><th className="py-1 font-normal"><span className="sr-only">{t("reports")}</span></th><th className="py-1 text-right font-normal">{t("auditNow")}</th><th className="py-1 text-right font-normal">{t("target")}</th></tr></thead><tbody>{rows.map((f) => <tr key={f} className="border-t border-line"><td className="py-2 pr-2">{t(`fig_${f}`)}</td><td className="py-2 text-right tabular-nums">{show(f, a.figures[f])}</td><td className="py-2 text-right font-bold tabular-nums">{show(f, a.targets[f])}</td></tr>)}</tbody></table>
        {lost !== null && <p className="mt-3">{t("auditMissed")} <strong>{formatPaise(lost)}</strong> {t("auditMissedHow")}</p>}</section>}
      {missing.length > 0 && <section><h2 className="text-2xl font-bold">{t("auditGo")}</h2><ul className="mt-3 grid gap-3">{missing.map((p) => <li key={p.id} className="panel grid gap-2 p-4 sm:grid-cols-2 sm:gap-6"><div><p className="text-sm text-muted">{t("auditNow")}</p><p className="font-semibold"><span aria-hidden className="mr-2 text-bad">✗</span><span className="sr-only">{t("notFoundThere")}: </span>{t(`au_${p.id}`)}{p.value !== null && ` (${p.value}${p.id === "siteScore" ? " / 100" : ""})`}</p></div><div><p className="text-sm text-muted">{t(`sw_${p.fix}`)}</p><p>{t(`swh_${p.fix}`)}</p></div></li>)}</ul></section>}
      {(r.audit.siteProblem || r.audit.siteFaults.length > 0) && <section className="panel p-5"><h2 className="text-xl font-bold">{t("siteFaults")}</h2>{r.audit.siteProblem ? <p>{t("siteClosed")}</p> : <ul className="mt-2 list-disc pl-5" lang="en">{r.audit.siteFaults.map((f) => <li key={f}>{f}</li>)}</ul>}</section>}
      {good.length > 0 && <section><h2 className="text-xl font-bold">{t("auditGood")}</h2><ul className="mt-2 grid gap-1">{good.map((p) => <li key={p.id}><span aria-hidden className="mr-2 font-bold text-brand">✓</span>{t(`au_${p.id}`)}</li>)}</ul></section>}
      {unknown.length > 0 && <section><h2 className="font-bold text-muted">{t("auditUnknown")}</h2><p className="text-muted">{unknown.map((p) => t(`au_${p.id}`)).join(". ")}.</p></section>}
      <section className="panel border-brand p-5"><h2 className="text-xl font-bold">{t("nextStep")}</h2><p className="mt-1 whitespace-pre-line">{a.note || t("talkToUs")}</p>{r.agency.supportPhone && <p className="mt-2 font-bold"><a href={`tel:${r.agency.supportPhone}`}>{r.agency.supportPhone}</a></p>}</section>
      <footer className="text-sm text-muted"><p>{t("auditTargets")}</p><p>{t(r.audit.siteScore === null ? "auditTold" : "auditBasis")} {new Date(r.audit.createdAt).toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" })}</p></footer>
    </main>
  );
}
