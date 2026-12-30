"use client";
import { LocateFixed, Minus, Plus } from "lucide-react";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, addDays, customerText, formatPaise, istDay, istTime, type CustomerKey, type Fulfilment, type Locale, type Point, type Quote } from "@accelsmb/core";
import { PinMap } from "@/components/map";
import { Choice, Labelled, SiteHeader, api, pictureData } from "../kit";
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

interface Item { key: string; id: string; option?: number; name: string; category: string; description: string; pricePaise: number; inStock: boolean }
type Basket = Record<string, number>;
const ERRORS: Record<string, CustomerKey> = { closed: "p_closed", too_far: "p_too_far", no_outlet: "p_paused", price_changed: "priceChanged", rate_limited: "tooManyOrders", coupon: "codeBad", prescription: "rxNeeded", time: "p_time" };

export function OrderForm({ siteId, name, base, locale, items, outlets, given, channel, phone, preorder }: { preorder: boolean; siteId: string; name: string; base: string; locale: Locale; items: Item[]; outlets: { id: string; name: string; address: string; place: Point | null }[]; given: Basket; channel: "pwa" | "whatsapp" | "voice"; phone: string }) {
  const t = (k: CustomerKey) => customerText(locale, k), router = useRouter(), slot = `basket-${siteId}`;
  const [basket, setBasket] = useState<Basket>(given), [step, setStep] = useState<"menu" | "checkout">(Object.keys(given).length ? "checkout" : "menu");
  const [fulfilment, setFulfilment] = useState<Fulfilment>("delivery"), [place, setPlace] = useState<Point | null>(null), [focus, setFocus] = useState<Point | null>(null), [outletId, setOutletId] = useState<string | null>(outlets.length === 1 ? outlets[0]!.id : null);
  const [quote, setQuote] = useState<{ of: string; q: Quote } | null>(null), [pay, setPay] = useState<"prepaid" | "cod" | null>(null);
  const [error, setError] = useState<CustomerKey | null>(null), [busy, setBusy] = useState(false), [again, setAgain] = useState(0);
  const [typed, setTyped] = useState(""), [coupon, setCoupon] = useState(""), [later, setLater] = useState(false), [when, setWhen] = useState("");
  const key = useRef({ of: "", id: "" }), top = useRef<HTMLHeadingElement>(null);
  const start = outlets.find((o) => o.place)?.place ?? { lat: 22.5726, lng: 88.3639 };

  // The basket survives a closed tab. One sent from WhatsApp or a call replaces it.
  useEffect(() => { if (!Object.keys(given).length) try { const v = JSON.parse(localStorage.getItem(slot) ?? "{}") as Basket; setBasket(Object.fromEntries(Object.entries(v).filter(([id, n]) => items.some((i) => i.key === id && i.inStock) && Number.isInteger(n) && n > 0 && n <= 50))); } catch { /* start empty */ } }, [given, items, slot]);
  const change = (next: Basket) => { setBasket(next); try { localStorage.setItem(slot, JSON.stringify(next)); } catch { /* private browsing */ } };
  const set = (id: string, n: number) => { const next = { ...basket }; if (n <= 0) delete next[id]; else next[id] = Math.min(50, n); change(next); };

  const lines = items.filter((i) => basket[i.key]), rough = lines.reduce((n, i) => n + i.pricePaise * basket[i.key]!, 0);
  const wanted = useMemo(() => ({ items: Object.entries(basket).map(([k, qty]) => { const [id, n] = k.split(":"); return { id: id!, qty, ...(n ? { option: Number(n) } : {}) }; }), fulfilment, place: fulfilment === "delivery" ? place : null, outletId: fulfilment === "pickup" ? outletId : null, coupon, scheduledFor: later && when ? `${when}:00+05:30` : null }), [basket, fulfilment, place, outletId, coupon, later, when]);
  const signature = JSON.stringify(wanted);
  // The server works out the price each time anything changes; the browser never decides it.
  useEffect(() => {
    if (step !== "checkout" || !wanted.items.length) return;
    let live = true;
    const timer = setTimeout(() => void api.quote(siteId, wanted).then((q) => { if (live) setQuote({ of: signature, q }); }).catch(() => { if (live) setError("orderFailed"); }), 300);
    return () => { live = false; clearTimeout(timer); };
  }, [again, signature, siteId, step, wanted]);
  const q = quote?.q ?? null, current = quote?.of === signature, chosen = fulfilment === "delivery" ? !!place : !!outletId;
  const way = q && (pay === "prepaid" ? q.prepaid : pay === "cod" ? q.cod : false) ? pay : q?.prepaid ? "prepaid" : q?.cod ? "cod" : null;
  const go = (to: "menu" | "checkout") => { setStep(to); setError(null); requestAnimationFrame(() => { window.scrollTo(0, 0); top.current?.focus(); }); };
  const locate = useCallback(() => {
    setError(null);
    if (!("geolocation" in navigator)) return setError("noLocation");
    navigator.geolocation.getCurrentPosition((p) => { const at = { lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }; setFocus(at); setPlace(at); }, () => setError("noLocation"), { enableHighAccuracy: true, timeout: 10_000 });
  }, []);

  async function order(f: FormData) {
    if (!q || !current || q.problem || !way) return;
    setBusy(true); setError(null);
    // The same order keeps the same key, so a second tap or a lost reply cannot make a second one. A changed order gets a new key.
    const same = `${signature} ${way}`;
    if (key.current.of !== same) key.current = { of: same, id: newKey() };
    try {
      const slip = f.get("prescription"), prescription = q.needsRx && slip instanceof File && slip.size ? await pictureData(slip) : undefined;
      const made = await api.placeOrder(siteId, { ...wanted, coupon: q.couponOk === false ? "" : coupon, prescription, name: f.get("name"), phone: f.get("phone"), address: f.get("address") ?? "", note: f.get("note"), consent: f.get("consent") === "on", payment: way, channel, key: key.current.id, expectedTotalPaise: q.totalPaise });
      change({}); router.push(`${base}/order/${made.token}${way === "prepaid" ? "?pay=1" : ""}`);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setError(ERRORS[code] ?? "orderFailed"); setBusy(false);
      if (code && code !== "offline") { key.current = { of: "", id: "" }; setAgain((n) => n + 1); }
    }
  }

  const row = "flex items-end gap-2";
  const problem = q && current && chosen && q.problem ? q.problem : null;
  return (
    <>
      <SiteHeader name={name} base={base} />
      <main className="mx-auto min-h-[70dvh] max-w-3xl px-5 pb-32 pt-8 sm:px-8">
        <h1 ref={top} tabIndex={-1} className="sign-type mb-6 text-4xl outline-none sm:text-5xl">{t(step === "menu" ? "orderOnline" : "yourOrder")}</h1>
        {step === "menu" && [...Map.groupBy(items, (i) => i.category)].map(([category, list]) => (
          <section key={category} className="mb-8"><h2 className="mb-1 text-2xl font-bold">{category}</h2>
            <ul className="divide-y divide-line">{list.map((i) => (
              <li key={i.key} className="flex items-center gap-4 py-3"><div className="min-w-0 flex-1"><p className={`text-lg font-semibold ${i.inStock ? "" : "text-muted"}`}>{i.name}</p><p className="tabular-nums">{formatPaise(i.pricePaise)}</p>{i.description && <p className="text-muted">{i.description}</p>}{!i.inStock && <p className="font-semibold text-bad">{t("unavailable")}</p>}</div>
                {i.inStock && (basket[i.key] ? <Count name={i.name} n={basket[i.key]!} set={(n) => set(i.key, n)} t={t} /> : <button type="button" onClick={() => set(i.key, 1)} aria-label={`${t("add")}: ${i.name}`} className="btn min-w-32 border-2 border-ink">{t("add")}</button>)}</li>))}</ul></section>))}
        {step === "checkout" && <form className="grid gap-9" onSubmit={(e) => { e.preventDefault(); void order(new FormData(e.currentTarget)); }}>
          <section><ul className="divide-y divide-line">{lines.map((i) => <li key={i.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-lg"><span className={`min-w-0 flex-1 ${q?.unavailable.includes(i.id) ? "text-muted line-through" : ""}`}>{i.name}</span><Count name={i.name} n={basket[i.key]!} set={(n) => set(i.key, n)} t={t} /><span className="w-20 text-right font-semibold tabular-nums">{formatPaise(i.pricePaise * basket[i.key]!)}</span></li>)}</ul>
            <button type="button" onClick={() => go("menu")} className="mt-1 min-h-11 font-semibold underline underline-offset-4">{t("changeItems")}</button></section>
          {lines.length > 0 && <>
            <fieldset className="grid gap-3"><legend className="sr-only">{t("delivery")}</legend>
              <div className="grid grid-cols-2 gap-3">{(["delivery", "pickup"] as const).map((f) => <Choice key={f} name="fulfilment" on={fulfilment === f} pick={() => setFulfilment(f)}>{t(f)}</Choice>)}</div>
              {fulfilment === "delivery" ? <div className="grid gap-3">
                <p className="text-lg">{t("mapHelp")}</p>
                <PinMap start={start} focus={focus} label={t("mapLabel")} onMove={setPlace} />
                <button type="button" onClick={locate} className="btn justify-self-start border-2 border-ink"><LocateFixed size={20} aria-hidden />{t("useLocation")}</button>
                <Labelled label={t("address")}><textarea name="address" rows={2} required minLength={5} maxLength={400} autoComplete="street-address" className="field" /></Labelled>
              </div> : <div role="radiogroup" aria-label={t("pickupFrom")} className="grid gap-2"><p className="text-lg">{t("pickupFrom")}</p>{outlets.map((o) => <Choice key={o.id} name="outlet" on={outletId === o.id} pick={() => setOutletId(o.id)}><span><span className="block font-semibold">{o.name}</span><span className="font-normal">{o.address}</span></span></Choice>)}</div>}
            </fieldset>
            {preorder && <fieldset className="grid gap-3"><legend className="mb-3 text-2xl font-bold">{t("whenWanted")}</legend><div className="grid gap-3 sm:grid-cols-2"><Choice name="when" on={!later} pick={() => setLater(false)}>{t("asSoon")}</Choice><Choice name="when" on={later} pick={() => { setLater(true); if (!when) setWhen(`${addDays(istDay(), 1)}T12:00`); }}>{t("laterDay")}</Choice></div>
              {later && <Labelled label={t("wantedFor")}><input type="datetime-local" required value={when} min={`${istDay()}T${istTime(new Date())}`} max={`${addDays(istDay(), 30)}T23:59`} onChange={(e) => setWhen(e.target.value)} className="field" /></Labelled>}</fieldset>}
            {q?.needsRx && <div className="grid gap-2"><p>{t("rxHelp")}</p><Labelled label={t("rxNeeded")}><input type="file" name="prescription" accept="image/*" required className="field" /></Labelled></div>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Labelled label={t("yourName")}><input name="name" required minLength={2} maxLength={80} autoComplete="name" className="field" /></Labelled>
              <Labelled label={t("yourPhone")}><input name="phone" type="tel" required autoComplete="tel" className="field" /></Labelled>
              <p className="text-muted sm:col-span-2">{t("orderUpdates")}</p>
              <div className="sm:col-span-2"><Labelled label={t("orderNote")}><input name="note" maxLength={500} className="field" /></Labelled></div>
              <label className="flex min-h-11 items-center gap-3 sm:col-span-2"><input type="checkbox" name="consent" className="size-5 shrink-0 accent-[var(--shop)]" />{t("orderConsent")}</label>
            </div>
            <div className="grid gap-2"><div className="flex items-end gap-3"><div className="min-w-0 flex-1"><Labelled label={t("haveCode")}><input value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setCoupon(typed.trim()); } }} maxLength={16} autoComplete="off" className="field" /></Labelled></div><button type="button" className="btn border-2 border-ink" onClick={() => setCoupon(typed.trim())}>{t("useCode")}</button></div>{current && q?.couponOk === false && <p role="status" className="font-semibold text-bad">{t("codeBad")}</p>}</div>
            {q && <fieldset className="grid gap-3"><legend className="mb-3 text-2xl font-bold">{t("howPay")}</legend>
              {q.prepaid && <Choice name="pay" on={way === "prepaid"} pick={() => setPay("prepaid")}>{t("payOnline")}</Choice>}
              {q.cod && <Choice name="pay" on={way === "cod"} pick={() => setPay("cod")}>{t("payCash")}</Choice>}
              {!q.prepaid && !q.cod && <p>{t("noWayToPay")} {phone && <a href={`tel:${phone}`} className="font-semibold underline">{phone}</a>}</p>}</fieldset>}
            {q && <dl aria-live="polite" className={`grid gap-1 text-lg ${current ? "" : "opacity-50"}`}>
              <div className={row}><dt>{t("subtotal")}</dt><span className="leader" aria-hidden /><dd className="tabular-nums">{formatPaise(q.subtotalPaise)}</dd></div>
              {q.discountPaise > 0 && <div className={row}><dt>{t("discount")}</dt><span className="leader" aria-hidden /><dd className="tabular-nums">−{formatPaise(q.discountPaise)}</dd></div>}
              {q.feePaise > 0 && <div className={row}><dt>{t("deliveryFee")}</dt><span className="leader" aria-hidden /><dd className="tabular-nums">{formatPaise(q.feePaise)}</dd></div>}
              <div className={`${row} text-2xl font-bold`}><dt>{t("total")}</dt><span className="leader" aria-hidden /><dd className="tabular-nums">{formatPaise(q.totalPaise)}</dd></div>
              {!q.problem && !later && <p className="text-muted">{t("aboutMinutes").replace("{n}", String(q.minutes))}</p>}</dl>}
            <div role="alert" className="font-semibold text-bad empty:hidden">
              {error && <p>{t(error)}</p>}
              {problem === "unavailable" && <p>{t("p_unavailable")} {lines.filter((i) => q!.unavailable.includes(i.id)).map((i) => i.name).join(", ")}. <button type="button" className="min-h-11 underline" onClick={() => change(Object.fromEntries(Object.entries(basket).filter(([k]) => !q!.unavailable.includes(k.split(":")[0]!))))}>{t("removeThem")}</button></p>}
              {problem === "minimum" && <p>{t("p_minimum")} {formatPaise(q!.minOrderPaise)}</p>}
              {problem && problem !== "unavailable" && problem !== "minimum" && <p>{t(problem === "no_outlet" ? "p_paused" : `p_${problem}`)}</p>}
            </div>
            {!chosen && <p className="font-semibold">{t("p_no_outlet")}</p>}
            <button disabled={busy || !current || !chosen || !!q?.problem || !way} className="shop-btn on-shop w-full disabled:opacity-50">{t("placeOrder")}{q && current && chosen && !q.problem ? <span className="tabular-nums">{formatPaise(q.totalPaise)}</span> : null}</button>
          </>}
        </form>}
      </main>
      {step === "menu" && lines.length > 0 && <div className="on-shop fixed inset-x-0 bottom-0 z-10 pb-[env(safe-area-inset-bottom)]"><button type="button" onClick={() => go("checkout")} className="mx-auto flex min-h-16 w-full max-w-3xl items-center justify-between gap-4 px-5 text-xl font-semibold sm:px-8"><span className="tabular-nums">{formatPaise(rough)}</span><span>{t("checkout")}</span></button></div>}
    </>
  );
}


function Count({ name, n, set, t }: { name: string; n: number; set: (n: number) => void; t: (k: CustomerKey) => string }) {
  const b = "grid size-11 place-items-center";
  return <div role="group" aria-label={name} className="flex min-w-32 items-center justify-between rounded-lg border-2 border-ink"><button type="button" className={b} aria-label={`${t("less")}: ${name}`} onClick={() => set(n - 1)}><Minus size={18} aria-hidden /></button><span aria-live="polite" className="font-bold tabular-nums">{n}</span><button type="button" className={b} aria-label={`${t("more")}: ${name}`} onClick={() => set(n + 1)}><Plus size={18} aria-hidden /></button></div>;
}
