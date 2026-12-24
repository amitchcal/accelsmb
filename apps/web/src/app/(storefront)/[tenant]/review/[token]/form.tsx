"use client";
import { Star } from "lucide-react";
import { useState } from "react";
import { createApi, customerText, type CustomerKey, type Locale } from "@accelsmb/core";
const api = createApi({ baseUrl: "" });

/** The Google link is shown whatever the rating. Google forbids sending only happy customers there. */
export function RateForm({ siteId, token, locale, google }: { siteId: string; token: string; locale: Locale; google: string }) {
  const t = (k: CustomerKey) => customerText(locale, k);
  const [rating, setRating] = useState(0), [state, setState] = useState<"ask" | "busy" | "rated" | "sent">("ask"), [failed, setFailed] = useState(false);
  const save = async (n: number, comment = "") => {
    setRating(n); setState("busy"); setFailed(false);
    try { await api.rate(siteId, { token, rating: n, comment }); setState(comment ? "sent" : "rated"); } catch { setFailed(true); setState(comment ? "rated" : "ask"); }
  };
  return (
    <div className="grid justify-items-start gap-5">
      <div className="flex">{[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={state === "busy"} aria-pressed={rating === n} aria-label={`${n} ${t("star")}`} onClick={() => void save(n)} className="grid size-14 place-items-center sm:size-16">
          <Star className={`size-11 sm:size-12 ${n <= rating ? "fill-gold text-gold-ink" : "text-muted"}`} strokeWidth={1.5} aria-hidden /></button>))}</div>
      {failed && <p role="alert" className="font-semibold text-bad">{t("failed")}</p>}
      <div role="status">{rating > 0 && !failed && <p className="text-xl">{t(state === "sent" ? "rateSent" : rating <= 3 ? "rateBad" : "rateGood")}</p>}</div>
      {rating > 0 && rating <= 3 && state !== "sent" && <form className="grid w-full gap-3" onSubmit={(e) => { e.preventDefault(); void save(rating, String(new FormData(e.currentTarget).get("comment")).trim()); }}>
        <textarea name="comment" rows={4} maxLength={2000} required aria-label={t("typeMessage")} placeholder={t("typeMessage")} className="field" /><button disabled={state === "busy"} className="shop-btn on-shop justify-self-start disabled:opacity-60">{t("send")}</button></form>}
      {rating > 0 && google && <a href={google} className="shop-btn border-2 border-ink">{t("rateGoogle")}</a>}
    </div>
  );
}
