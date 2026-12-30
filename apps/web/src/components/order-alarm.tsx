"use client";
import { BellRing } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { translate, type Locale } from "@accelsmb/core";
import { api } from "./client";

/** Tells the bell to look again at once, so it stops the moment an order is accepted. */
export const ordersChanged = () => window.dispatchEvent(new Event("orders-changed"));

/** Rings on every staff page until each new order is accepted, also while the tab is behind others (FC-06). */
export function OrderAlarm({ tenantId, locale }: { tenantId: string; locale: Locale }) {
  const [waiting, setWaiting] = useState(0), [silent, setSilent] = useState(false), audio = useRef<AudioContext | null>(null);
  useEffect(() => {
    let live = true;
    const look = () => void api.orders(tenantId).then((all) => { if (live) setWaiting(all.filter((o) => o.status === "ACKNOWLEDGED").length); }).catch(() => {});
    look();
    const timer = setInterval(look, 5000);
    window.addEventListener("orders-changed", look);
    // Browsers allow sound only after the person has touched the page once.
    const wake = () => { audio.current ??= new AudioContext(); void audio.current.resume().then(() => { if (live) setSilent(false); }); };
    window.addEventListener("pointerdown", wake); window.addEventListener("keydown", wake);
    return () => { live = false; clearInterval(timer); window.removeEventListener("orders-changed", look); window.removeEventListener("pointerdown", wake); window.removeEventListener("keydown", wake); };
  }, [tenantId]);
  useEffect(() => {
    if (!waiting) return;
    const ring = () => {
      const a = (audio.current ??= new AudioContext());
      setSilent(a.state !== "running");
      if (a.state !== "running") return;
      for (const [at, hz] of [[0, 880], [0.22, 1175], [0.44, 880], [0.66, 1175]] as const) {
        const tone = a.createOscillator(), loud = a.createGain(), from = a.currentTime + at;
        tone.type = "square"; tone.frequency.value = hz; loud.gain.setValueAtTime(0.35, from); loud.gain.exponentialRampToValueAtTime(0.001, from + 0.2);
        tone.connect(loud).connect(a.destination); tone.start(from); tone.stop(from + 0.21);
      }
    };
    ring();
    const timer = setInterval(ring, 2000), title = document.title;
    document.title = `(${waiting}) ${translate(locale, "ordersWaiting")}`;
    return () => { clearInterval(timer); document.title = title; };
  }, [waiting, locale]);
  if (!waiting) return null;
  return (
    <div className="mb-4 grid gap-2">
      <Link href="/app/orders" role="alert" className="flex min-h-14 items-center gap-3 rounded-xl bg-gold px-5 py-3 text-lg font-bold text-ink"><BellRing aria-hidden /><span className="flex-1">{translate(locale, "ordersWaiting")}</span><span className="text-2xl tabular-nums">{waiting}</span></Link>
      {silent && <p className="flex flex-wrap items-center gap-3">{translate(locale, "soundOff")} <button type="button" className="btn-main">{translate(locale, "soundOn")}</button></p>}
    </div>
  );
}
