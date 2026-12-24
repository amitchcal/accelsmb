"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { ApiError, createApi, type CustomerKey, type PayWith } from "@accelsmb/core";
export const api = createApi({ baseUrl: "" });

export type Paid = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type Razorpay = new (o: object) => { open: () => void };
/** Razorpay's own script, loaded only when somebody pays. Card and UPI details never touch our pages. */
const razorpay = () => new Promise<Razorpay>((done, fail) => {
  const w = window as unknown as { Razorpay?: Razorpay };
  if (w.Razorpay) return done(w.Razorpay);
  const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js";
  s.onload = () => (w.Razorpay ? done(w.Razorpay) : fail(new Error("missing"))); s.onerror = () => { s.remove(); fail(new Error("blocked")); };
  document.head.append(s);
});
export async function openPayment(p: Extract<PayWith, { provider: "razorpay" }>, name: string, color: string, paid: (r: Paid) => void) {
  const Window = await razorpay();
  new Window({ key: p.keyId, order_id: p.orderId, amount: p.amountPaise, currency: "INR", name, theme: { color }, handler: paid }).open();
}
/** The way a refused form is explained to a customer. */
export const why = (e: unknown, more: Record<string, CustomerKey> = {}): CustomerKey => (e instanceof ApiError ? more[e.code] ?? (e.code === "rate_limited" ? "tooMany" : "failed") : "failed");

export const SiteHeader = ({ name, base }: { name: string; base: string }) => <header className="on-shop no-print px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8"><div className="mx-auto max-w-3xl"><Link href={base || "/"} className="sign-type inline-flex min-h-11 items-center text-3xl">{name}</Link></div></header>;
export const Labelled = ({ label, children }: { label: string; children: ReactNode }) => <label className="block"><span className="mb-1 block font-semibold">{label}</span>{children}</label>;
export const Choice = ({ name, on, pick, children }: { name: string; on: boolean; pick: () => void; children: ReactNode }) => (
  <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border-2 px-4 py-2 text-lg font-semibold ${on ? "border-ink" : "border-line"}`}><input type="radio" name={name} checked={on} onChange={pick} className="size-5 shrink-0 accent-[var(--shop)]" />{children}</label>
);
export const Agree = ({ name = "consent", required, children }: { name?: string; required?: boolean; children: ReactNode }) => <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name={name} required={required} className="size-5 shrink-0 accent-[var(--shop)]" /><span>{children}</span></label>;
export const NameAndPhone = ({ t }: { t: (k: CustomerKey) => string }) => <div className="grid gap-4 sm:grid-cols-2"><Labelled label={t("yourName")}><input name="name" required minLength={2} maxLength={80} autoComplete="name" className="field" /></Labelled><Labelled label={t("yourPhone")}><input name="phone" type="tel" required autoComplete="tel" className="field" /></Labelled></div>;

/** A phone's photo is made smaller before it is sent, so it goes through on a slow connection. */
export async function pictureData(file: File): Promise<string> {
  let blob: Blob = file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    blob = (await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85))) ?? file;
  } catch { /* the server reads kinds of picture this browser cannot */ }
  return new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
}
