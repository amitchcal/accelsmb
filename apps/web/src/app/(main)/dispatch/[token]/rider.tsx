"use client";
import { Camera, MapPin, Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { errorKey, formatPaise, translate, type MessageKey, type RiderJob } from "@accelsmb/core";
import { api } from "@/components/client";

/** Reduces a phone photo before sending it, so it goes through on a weak signal. */
async function small(file: File): Promise<string> {
  const pic = await createImageBitmap(file), k = Math.min(1, 1280 / Math.max(pic.width, pic.height)), c = document.createElement("canvas");
  c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k); c.getContext("2d")!.drawImage(pic, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.75).split(",")[1]!;
}
export function RiderPage({ token, initial }: { token: string; initial: RiderJob }) {
  const [j, setJ] = useState(initial), [busy, setBusy] = useState(false), [error, setError] = useState<MessageKey | null>(null), [noGps, setNoGps] = useState(false);
  const t = (k: MessageKey) => translate(j.locale, k), started = j.status === "started";
  useEffect(() => {
    if (!started) return;
    if (!("geolocation" in navigator)) { setNoGps(true); return; }
    let last = 0, lock: { release: () => Promise<void> } | null = null, live = true;
    const watch = navigator.geolocation.watchPosition((p) => {
      setNoGps(false);
      if (Date.now() - last < 10_000) return;
      last = Date.now(); void api.riderPlace(token, p.coords.latitude, p.coords.longitude).catch(() => {});
    }, () => setNoGps(true), { enableHighAccuracy: true, maximumAge: 5000 });
    // Keeps the screen on, because phones stop sharing the position once it sleeps.
    const stay = () => { if (!document.hidden) void (navigator as unknown as { wakeLock?: { request: (k: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen").then((l) => { if (live) lock = l; else void l.release(); }).catch(() => {}); };
    stay(); document.addEventListener("visibilitychange", stay);
    return () => { live = false; navigator.geolocation.clearWatch(watch); document.removeEventListener("visibilitychange", stay); void lock?.release().catch(() => {}); };
  }, [started, token]);
  const act = async (work: () => Promise<RiderJob>) => { setBusy(true); setError(null); try { setJ(await work()); } catch (e) { setError(errorKey(e)); } finally { setBusy(false); } };
  const big = "btn min-h-14 w-full text-lg";
  if (j.status === "delivered" || j.status === "cancelled") return <main className="mx-auto grid min-h-dvh max-w-md place-content-center gap-2 p-6 text-center"><h1 className="text-3xl font-bold">{t(j.status === "delivered" ? "riderDone" : "riderOver")}</h1><p className="text-lg">{j.business}, #{j.number}</p></main>;
  return (
    <main className="mx-auto grid max-w-md gap-5 px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header><p className="text-lg font-semibold">{j.business}, {j.outlet.name}</p><h1 className="text-4xl font-bold tabular-nums">#{j.number}</h1></header>
      {j.collectPaise > 0 && <p className="flex items-center justify-between gap-3 rounded-xl bg-gold px-5 py-4 text-xl font-bold"><span>{t("cashDue")}</span><span className="text-3xl tabular-nums">{formatPaise(j.collectPaise)}</span></p>}
      <section className="panel grid gap-3 p-5 text-lg"><h2 className="text-2xl font-bold">{j.name}</h2><p className="whitespace-pre-line">{j.address}</p>{j.note && <p className="rounded-lg bg-gold-tint p-3 font-semibold text-gold-ink">{j.note}</p>}
        <div className="grid grid-cols-2 gap-3">{j.place && <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${j.place.lat},${j.place.lng}`} className="btn-main min-h-14 whitespace-nowrap !px-2"><MapPin size={20} aria-hidden />{t("openMap")}</a>}<a href={`tel:${j.phone}`} className="btn-quiet min-h-14"><Phone size={20} aria-hidden />{t("call")}</a></div></section>
      <ul className="panel grid gap-1 p-5 text-lg">{j.items.map((i) => <li key={i.name}><strong className="tabular-nums">{i.qty}</strong> × {i.name}</li>)}</ul>
      <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p>
      {!started ? <><button type="button" disabled={busy} className={`${big} bg-brand text-white`} onClick={() => void act(() => api.riderStart(token))}>{t("riderStart")}</button><p className="text-muted">{t("riderShares")}</p></> : <>
        <p className={noGps ? "font-semibold text-gold-ink" : "text-muted"}>{t(noGps ? "riderNoGps" : "riderShares")}</p>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); const code = String(new FormData(e.currentTarget).get("code")); void act(() => api.riderDeliver({ token, code })); }}>
          <label className="grid gap-2 text-lg font-semibold">{t("riderCode")}<input name="code" inputMode="numeric" autoComplete="off" pattern="\d{4}" maxLength={4} required className="field text-center !text-3xl font-bold tracking-[.4em]" /></label>
          <button disabled={busy} className={`${big} bg-brand text-white`}>{t("riderDeliver")}</button></form>
        <label className={`${big} cursor-pointer border border-line bg-panel focus-within:outline-3 focus-within:outline-gold`}><Camera size={20} aria-hidden />{t("riderPhoto")}<input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void act(async () => api.riderDeliver({ token, photo: await small(f) })); }} /></label></>}
    </main>
  );
}
