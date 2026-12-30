"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { customerText, formatPaise, istDay, type CustomerKey, type Locale } from "@accelsmb/core";
import { Agree, Choice, Labelled, NameAndPhone, api, pictureData, why } from "./kit";

type P = { siteId: string; locale: Locale };
/** One form, one button, and one clear answer in place of the form when it is done. */
function Ask({ locale, send, button, done, children }: { locale: Locale; send: (f: FormData) => Promise<unknown>; button: CustomerKey; done: CustomerKey; children: ReactNode }) {
  const t = (k: CustomerKey) => customerText(locale, k), [state, setState] = useState<"ask" | "busy" | "done">("ask"), [error, setError] = useState<CustomerKey | null>(null);
  if (state === "done") return <p role="status" className="text-2xl font-semibold">{t(done)}</p>;
  return (
    <form className="grid gap-5" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setState("busy"); setError(null); try { await send(f); setState("done"); } catch (x) { setError(why(x)); setState("ask"); } }}>{children}
      <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p><button disabled={state === "busy"} className="shop-btn on-shop justify-self-start disabled:opacity-60">{t(button)}</button></form>
  );
}
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export const ClubForm = ({ siteId, locale, friend }: P & { friend?: string }) => { const t = (k: CustomerKey) => customerText(locale, k); return (
  <Ask locale={locale} button="joinClub" done="clubDone" send={(f) => api.joinClub(siteId, { name: s(f, "name"), phone: s(f, "phone"), consent: f.get("consent") === "on", ref: friend })}><NameAndPhone t={t} /><Agree required>{t("clubAgree")}</Agree></Ask>); };
export const ContactForm = ({ siteId, locale }: P) => { const t = (k: CustomerKey) => customerText(locale, k); return (
  <Ask locale={locale} button="send" done="contactSent" send={(f) => api.siteLead(siteId, { name: s(f, "name"), phone: s(f, "phone"), message: s(f, "message"), consent: f.get("consent") === "on" })}><NameAndPhone t={t} /><Labelled label={t("yourMessage")}><textarea name="message" rows={3} required maxLength={2000} className="field" /></Labelled><Agree>{t("mayMessage")}</Agree></Ask>); };
type Kind = "list" | "prescription" | "lab_slip" | "doubt";
export function PictureForm({ siteId, locale, kinds }: P & { kinds: Kind[] }) {
  const t = (k: CustomerKey) => customerText(locale, k), [kind, setKind] = useState(kinds[0]!);
  return (
    <Ask locale={locale} button="send" done="pictureSent" send={async (f) => api.sendFile(siteId, { kind, name: s(f, "name"), phone: s(f, "phone"), consent: f.get("consent") === "on", data: await pictureData(f.get("picture") as File) })}>
      {kinds.length > 1 && <div className="grid gap-2 sm:grid-cols-2">{kinds.map((k) => <Choice key={k} name="kind" on={kind === k} pick={() => setKind(k)}>{t(`up_${k}`)}</Choice>)}</div>}{kinds.length === 1 && <p className="font-semibold">{t(`up_${kind}`)}</p>}
      <Labelled label={t("choosePicture")}><input type="file" name="picture" accept="image/*" required className="field" /></Labelled><NameAndPhone t={t} /><Agree required>{t("pictureAgree")}</Agree></Ask>
  );
}
type Purpose = "catering" | "gifting" | "bridal" | "tests";
export function EstimateForm({ siteId, locale, base, purposes, items }: P & { base: string; purposes: Purpose[]; items: { id: string; name: string; pricePaise: number }[] }) {
  const t = (k: CustomerKey) => customerText(locale, k), router = useRouter(), [purpose, setPurpose] = useState(purposes[0]!);
  const event = purpose !== "tests";
  return (
    <Ask locale={locale} button="askEstimate" done="askSent" send={async (f) => {
      const people = Number(f.get("people") || 1), items = f.getAll("item").map((id) => ({ id: String(id), qty: purpose === "tests" || purpose === "bridal" ? 1 : people }));
      const { token } = await api.enquire(siteId, { purpose, name: s(f, "name"), phone: s(f, "phone"), day: s(f, "day") || null, people, items, place: s(f, "place"), note: s(f, "note"), organisation: s(f, "organisation"), consent: f.get("consent") === "on" });
      if (token) { router.push(`${base}/bill/${token}`); await new Promise(() => {}); }
    }}>
      {purposes.length > 1 ? <div className="grid gap-2 sm:grid-cols-2">{purposes.map((k) => <Choice key={k} name="purpose" on={purpose === k} pick={() => setPurpose(k)}>{t(`eq_${k}`)}</Choice>)}</div> : <p className="text-xl font-semibold">{t(`eq_${purpose}`)}</p>}
      {event && <div className="grid gap-4 sm:grid-cols-2"><Labelled label={t("eventDay")}><input type="date" name="day" min={istDay()} className="field" /></Labelled>{purpose !== "bridal" && <Labelled label={t("howMany")}><input type="number" name="people" min={1} max={20000} required defaultValue={50} className="field" /></Labelled>}<Labelled label={t("eventPlace")}><input name="place" maxLength={400} className="field" /></Labelled>{(purpose === "catering" || purpose === "gifting") && <Labelled label={t("organisation")}><input name="organisation" maxLength={160} autoComplete="organization" className="field" /></Labelled>}</div>}
      {items.length > 0 && <fieldset><legend className="mb-2 font-semibold">{t("chooseItems")}</legend><div className="max-h-96 divide-y divide-line overflow-y-auto rounded-lg border-2 border-line px-4">{items.map((i) => <label key={i.id} className="flex min-h-12 items-center gap-3"><input type="checkbox" name="item" value={i.id} className="size-5 shrink-0 accent-[var(--shop)]" /><span className="min-w-0 flex-1">{i.name}</span><span className="tabular-nums">{formatPaise(i.pricePaise)}</span></label>)}</div></fieldset>}
      <Labelled label={t("tellMore")}><textarea name="note" rows={3} maxLength={1000} className="field" /></Labelled><NameAndPhone t={t} /><Agree>{t("mayMessage")}</Agree></Ask>
  );
}
export function ReportForm({ siteId, locale, token }: P & { token: string }) {
  const t = (k: CustomerKey) => customerText(locale, k), [busy, setBusy] = useState(false), [error, setError] = useState<CustomerKey | null>(null), [url, setUrl] = useState<string | null>(null);
  if (url) return <a href={url} download="report.pdf" className="shop-btn on-shop justify-self-start">{t("openReport")}</a>;
  return (
    <form className="grid gap-5" onSubmit={async (e) => {
      e.preventDefault(); const digits = s(new FormData(e.currentTarget), "digits"); setBusy(true); setError(null);
      try {
        const r = await fetch(`/api/v1/site/${siteId}/report`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, digits }) });
        if (r.ok) setUrl(URL.createObjectURL(await r.blob())); else setError(r.status === 409 ? "wrongDigits" : r.status === 429 ? "wrongDigits" : r.status === 404 ? "reportGone" : "failed");
      } catch { setError("failed"); } finally { setBusy(false); }
    }}><p>{t("reportHelp")}</p><Labelled label={t("lastDigits")}><input name="digits" inputMode="numeric" pattern="\d{4}" maxLength={4} required autoComplete="off" className="field max-w-40 text-2xl tabular-nums tracking-widest" /></Labelled><p>{t("reportAgree")}</p>
      <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p><button disabled={busy} className="shop-btn on-shop justify-self-start disabled:opacity-60">{t("openReport")}</button></form>
  );
}
