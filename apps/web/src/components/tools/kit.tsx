"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ApiError, errorKey, translate, type Capability, type Feature, type Lead, type Locale, type MessageKey } from "@accelsmb/core";
import { Field, api } from "@/components/client";

/** What every tool is given, on the owner's side and on the agency's. */
export interface Ctx { tenantId: string; locale: Locale; caps: Capability[]; features: Feature[]; outlets: { id: string; name: string }[]; outletId: string | null; agency: boolean; supportPhone?: string }
type Told = { ok: boolean; text: string } | null;

/** Loads a tool's own data, runs its changes, and loads again after each one. */
export function useTool<T>({ locale }: Ctx, load: () => Promise<T>, deps: unknown[]) {
  const t = useCallback((k: MessageKey) => translate(locale, k), [locale]);
  const [data, setData] = useState<T | null>(null), [note, setNote] = useState<Told>(null), [busy, setBusy] = useState(false);
  const why = useCallback((e: unknown) => (e instanceof ApiError && locale === "en" && !["error", "offline"].includes(e.code) ? e.message : t(errorKey(e))), [locale, t]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller names what the loading depends on
  const get = useCallback(load, deps);
  const reload = useCallback(async () => { try { setData(await get()); } catch (e) { setNote({ ok: false, text: why(e) }); } }, [get, why]);
  useEffect(() => { let live = true; get().then((v) => { if (live) setData(v); }).catch((e) => { if (live) setNote({ ok: false, text: why(e) }); }); return () => { live = false; }; }, [get, why]);
  const run = async (work: () => Promise<unknown>, done: MessageKey = "saved") => {
    setBusy(true); setNote(null);
    try { await work(); setNote({ ok: true, text: t(done) }); await reload(); return true; } catch (e) { setNote({ ok: false, text: why(e) }); await reload(); return false; } finally { setBusy(false); }
  };
  return { t, data, note, busy, run, reload };
}
export function Page({ title, note, action, loading, children, t }: { title: string; note: Told; action?: ReactNode; loading: boolean; children: ReactNode; t: (k: MessageKey) => string }) {
  return (
    <div className="grid gap-5"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{title}</h1>{action}</div>
      <p role="status" className={`font-semibold empty:hidden ${note?.ok ? "text-brand" : "text-bad"}`}>{note?.text}</p>
      {loading ? !note && <p className="text-muted">{t("loading")}</p> : children}</div>
  );
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="panel p-5 text-muted">{children}</p>;
export const Tag = ({ tone = "plain", children }: { tone?: "good" | "wait" | "bad" | "plain"; children: ReactNode }) => (
  <span className={`inline-block rounded-md px-2 py-0.5 text-sm font-semibold ${{ good: "bg-tint text-brand", wait: "bg-gold-tint text-gold-ink", bad: "bg-bad-tint text-bad", plain: "border border-line text-muted" }[tone]}`}>{children}</span>
);
export function Choice<K extends string>({ label, name, options, value, onChange }: { label: string; name?: string; options: [K, string][]; value?: K; onChange?: (v: K) => void }) {
  return <Field label={label}>{(p) => <select {...p} name={name} {...(onChange ? { value, onChange: (e) => onChange(e.target.value as K) } : { defaultValue: value })}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>;
}
/** `min`, `max` and `step` are for numbers only. */
export function Text({ label, hint, name, type = "text", value, required = true, ...rest }: { label: string; hint?: string; name: string; type?: string; value?: string | number; required?: boolean; min?: number | string; max?: number | string; step?: string; maxLength?: number; minLength?: number; autoFocus?: boolean; placeholder?: string }) {
  return <Field label={label} hint={hint}>{(p) => <input {...p} name={name} type={type} defaultValue={value} required={required} {...rest} />}</Field>;
}
export const Area = ({ label, hint, name, value, required = true, rows = 3, maxLength = 1000 }: { label: string; hint?: string; name: string; value?: string; required?: boolean; rows?: number; maxLength?: number }) => (
  <Field label={label} hint={hint}>{(p) => <textarea {...p} name={name} rows={rows} maxLength={maxLength} defaultValue={value} required={required} />}</Field>
);
export const FormBox = ({ onSubmit, children, submit, busy, close, t }: { onSubmit: (f: FormData) => unknown; children: ReactNode; submit: string; busy: boolean; close?: () => void; t: (k: MessageKey) => string }) => (
  <form className="panel grid gap-4 border-brand p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void onSubmit(new FormData(e.currentTarget)); }}>{children}
    <div className="flex flex-wrap gap-3 sm:col-span-2"><button className="btn-main" disabled={busy}>{submit}</button>{close && <button type="button" className="btn-quiet" onClick={close}>{t("cancel")}</button>}</div></form>
);
/** Finds a customer by name or number. The chosen one goes into the form as `leadId`. */
export function Person({ ctx, name = "leadId" }: { ctx: Ctx; name?: string }) {
  const [all, setAll] = useState<Lead[]>([]), [q, setQ] = useState(""), t = (k: MessageKey) => translate(ctx.locale, k);
  useEffect(() => { let live = true; api.leads(ctx.tenantId).then((l) => { if (live) setAll(l.filter((x) => x.phone)); }).catch(() => {}); return () => { live = false; }; }, [ctx.tenantId]);
  const digits = q.replace(/\D/g, ""), shown = all.filter((l) => !q.trim() || l.name.toLowerCase().includes(q.trim().toLowerCase()) || (digits.length > 2 && l.phone!.includes(digits))).slice(0, 50);
  return (
    <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2 sm:gap-4"><Field label={t("searchCustomers")}>{(p) => <input {...p} type="search" value={q} onChange={(e) => setQ(e.target.value)} />}</Field>
      <Field label={t("customer")}>{(p) => <select {...p} name={name} required defaultValue=""><option value="" disabled>{t("chooseCustomer")}</option>{shown.map((l) => <option key={l.id} value={l.id}>{l.name ? `${l.name}, ${l.phone}` : l.phone}</option>)}</select>}</Field></div>
  );
}
export const Who = ({ ctx, leadId, children }: { ctx: Ctx; leadId: string | null; children: ReactNode }) => (leadId && !ctx.agency ? <Link href={`/app/customers/${leadId}`} className="font-bold underline underline-offset-4">{children}</Link> : <strong>{children}</strong>);
export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const num = (f: FormData, k: string) => Number(f.get(k) || 0);
export const orNull = (f: FormData, k: string) => str(f, k) || null;
/** Reads a chosen file as the plain base64 the server takes. */
export const fileData = (file: File) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(",")[1] ?? ""); r.onerror = () => fail(r.error); r.readAsDataURL(file); });
