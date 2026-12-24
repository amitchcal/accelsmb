"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { addDays, clock, customerText, formatPaise, istDay, type CustomerKey, type Locale, type ResourceKind } from "@accelsmb/core";
import { Agree, Choice, Labelled, NameAndPhone, SiteHeader, api, why } from "../kit";

interface Thing { id: string; name: string; kind: ResourceKind; advancePaise: number; seats: number; outletName: string }
export function BookForm({ siteId, name, base, locale, choices, services }: { siteId: string; name: string; base: string; locale: Locale; choices: Thing[]; services: { id: string; name: string; pricePaise: number }[] }) {
  const t = (k: CustomerKey) => customerText(locale, k), router = useRouter(), today = istDay();
  const [thing, setThing] = useState<Thing | null>(choices.length === 1 ? choices[0]! : null), [day, setDay] = useState(today), [time, setTime] = useState<string | null>(null), [wait, setWait] = useState(false);
  const [free, setFree] = useState<{ of: string; slots: string[]; waiting: number } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<CustomerKey | null>(null), [again, setAgain] = useState(0);
  const of = `${thing?.id}${day}`, now = free?.of === of ? free : null, queue = thing?.kind === "queue", manyOutlets = new Set(choices.map((c) => c.outletName)).size > 1;
  useEffect(() => {
    if (!thing || !day) return;
    let live = true;
    void api.siteSlots(siteId, thing.id, day).then((r) => { if (live) setFree({ of: `${thing.id}${day}`, ...r }); }).catch((e) => { if (live) setError(why(e)); });
    return () => { live = false; };
  }, [again, day, siteId, thing]);
  const reset = () => { setTime(null); setWait(false); setError(null); };
  async function book(f: FormData) {
    if (!thing) return;
    setBusy(true); setError(null);
    try {
      const made = await api.siteBook(siteId, { resourceId: thing.id, day, time: queue || wait ? null : time, waitlist: wait, itemId: f.get("item") || null, party: Number(f.get("party") || 1), name: f.get("name"), phone: f.get("phone"), address: f.get("address") ?? "", note: f.get("note") ?? "", consent: f.get("consent") === "on" });
      router.push(`${base}/book/${made.token}`);
    } catch (e) { setError(why(e, { slot_taken: "timeTaken" })); setTime(null); setAgain((n) => n + 1); setBusy(false); }
  }
  return (
    <><SiteHeader name={name} base={base} />
      <main className="mx-auto min-h-[70dvh] max-w-3xl px-5 py-8 sm:px-8"><h1 className="sign-type mb-6 text-4xl sm:text-5xl">{t("book")}</h1>
        <form className="grid gap-8" onSubmit={(e) => { e.preventDefault(); void book(new FormData(e.currentTarget)); }}>
          {choices.length > 1 && <fieldset><legend className="mb-3 text-2xl font-bold">{t("bookWith")}</legend><div className="grid gap-2 sm:grid-cols-2">{choices.map((c) => <Choice key={c.id} name="thing" on={thing?.id === c.id} pick={() => { setThing(c); reset(); }}><span>{c.name}{manyOutlets && <span className="block font-normal">{c.outletName}</span>}</span></Choice>)}</div></fieldset>}
          {thing && <><div className="grid gap-4 sm:grid-cols-2"><Labelled label={t("chooseDay")}><input type="date" required value={day} min={today} max={addDays(today, 90)} onChange={(e) => { setDay(e.target.value); reset(); }} className="field" /></Labelled>
            {thing.kind === "table" ? <Labelled label={t("howMany")}><input name="party" type="number" min={1} max={thing.seats} defaultValue={Math.min(2, thing.seats)} required className="field" /></Labelled> : !queue && services.length > 0 && <Labelled label={t("service")}><select name="item" className="field" defaultValue=""><option value="" />{services.map((s) => <option key={s.id} value={s.id}>{s.name}{s.pricePaise ? `, ${formatPaise(s.pricePaise)}` : ""}</option>)}</select></Labelled>}</div>
            {queue ? <div className="text-lg"><p>{t("queueHelp")}</p>{now && <p className="mt-2 font-semibold">{t("queueWaiting")}: <span className="tabular-nums">{now.waiting}</span></p>}</div>
              : <fieldset aria-busy={!now}><legend className="mb-3 text-2xl font-bold">{t("freeTimes")}</legend>{now && now.slots.length > 0 && <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{now.slots.map((s) => <label key={s} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-lg border-2 font-semibold tabular-nums has-focus-visible:outline-3 ${time === s ? "on-shop border-transparent" : "border-line"}`}><input type="radio" name="time" checked={time === s} onChange={() => { setTime(s); setWait(false); }} className="sr-only" />{clock(s)}</label>)}</div>}
                {now && now.slots.length === 0 && <div className="grid gap-3"><p className="text-lg">{t("noTimes")}</p><label className="flex min-h-11 items-center gap-3 text-lg"><input type="checkbox" checked={wait} onChange={(e) => setWait(e.target.checked)} className="size-5 accent-[var(--shop)]" />{t("waitlist")}</label></div>}</fieldset>}
            <NameAndPhone t={t} />
            {thing.kind === "home_visit" && <Labelled label={t("visitAddress")}><textarea name="address" rows={2} required minLength={5} maxLength={400} autoComplete="street-address" className="field" /></Labelled>}
            <Labelled label={t("note")}><input name="note" maxLength={500} className="field" /></Labelled><Agree>{t("orderConsent")}</Agree>
            {thing.advancePaise > 0 && !wait && <p className="text-lg">{t("advanceNote")} <strong className="tabular-nums">{formatPaise(thing.advancePaise)}</strong></p>}
            <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p>
            <button disabled={busy || (!queue && !time && !wait)} className="shop-btn on-shop w-full disabled:opacity-50">{t("confirmBooking")}{time && <span className="tabular-nums">{clock(time)}</span>}</button></>}
        </form></main></>
  );
}
