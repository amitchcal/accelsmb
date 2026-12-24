"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { customerText, dayText, timeText, type BookingView, type CustomerKey, type Locale } from "@accelsmb/core";
import { SiteHeader, api, why } from "../../kit";
export function Booking({ siteId, name, base, locale, token, initial }: { siteId: string; name: string; base: string; locale: Locale; token: string; initial: BookingView }) {
  const t = (k: CustomerKey) => customerText(locale, k), [b, setB] = useState(initial), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<CustomerKey | null>(null);
  const over = b.status === "done" || b.status === "cancelled" || b.status === "no_show", waiting = b.status === "booked" || b.status === "arrived";
  useEffect(() => { if (over) return; const timer = setInterval(() => { if (!document.hidden) void api.booking(siteId, token).then(setB).catch(() => {}); }, 10_000); return () => clearInterval(timer); }, [over, siteId, token]);
  return (
    <><SiteHeader name={name} base={base} /><main className="mx-auto grid min-h-[60dvh] max-w-3xl content-start gap-7 px-5 py-8 text-lg sm:px-8">
      <div role="status"><h1 className="sign-type text-4xl sm:text-5xl">{t(`bk_${b.status}`)}</h1></div>
      {b.queueNumber !== null && !over && <div><p>{t("yourNumber")}</p><p className="sign-type text-8xl tabular-nums">{b.queueNumber}</p>{waiting && <p>{b.serving !== null && <span className="block">{t("nowServing")}: <strong className="tabular-nums">{b.serving}</strong></span>}{b.ahead !== null && <span className="block">{t("aheadOfYou")}: <strong className="tabular-nums">{b.ahead}</strong></span>}</p>}</div>}
      <div className="text-2xl"><p className="font-bold">{b.what}</p>{b.withWhom !== b.what && <p>{b.withWhom}</p>}<p>{dayText(b.day, locale)}{b.startsAt && <>, <strong className="tabular-nums">{timeText(b.startsAt, locale)}</strong></>}</p>{b.kind === "table" && <p>{t("howMany")} {b.party}</p>}</div>
      {b.bill && <Link href={`${base}/bill/${b.bill}`} className="shop-btn on-shop justify-self-start">{t("payNow")}</Link>}
      <address className="not-italic"><strong className="block">{b.outlet}</strong>{b.address}{b.mapsUrl && <a href={b.mapsUrl} className="flex min-h-11 items-center font-semibold underline underline-offset-4">{t("directions")}</a>}</address>
      <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p>
      {b.canCancel && (sure ? <div className="flex flex-wrap items-center gap-3"><p className="font-semibold">{t("cancelBookingSure")}</p><button type="button" disabled={busy} className="btn bg-bad text-white" onClick={async () => { setBusy(true); setError(null); try { setB(await api.cancelBooking(siteId, token)); setSure(false); } catch (e) { setError(why(e)); } finally { setBusy(false); } }}>{t("cancelBooking")}</button><button type="button" className="btn border-2 border-ink" onClick={() => setSure(false)}>{t("keepBooking")}</button></div> : <button type="button" className="btn justify-self-start text-bad underline underline-offset-4" onClick={() => setSure(true)}>{t("cancelBooking")}</button>)}
      {over && <Link href={`${base}/book`} className="shop-btn justify-self-start border-2 border-ink">{t("book")}</Link>}
    </main></>
  );
}
