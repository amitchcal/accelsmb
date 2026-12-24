"use client";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { ApiError, createApi, errorKey, translate, type Locale } from "@accelsmb/core";

export const api = createApi({ baseUrl: "", onUnauthorised: () => { if (location.pathname !== "/login") location.assign("/login"); } });

/** Runs a change, shows its result, and refreshes the page's data. */
export function useAction(locale: Locale = "en") {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  async function run(fn: () => Promise<unknown>, success = translate(locale, "saved")): Promise<boolean> {
    setBusy(true); setNote(null);
    try { await fn(); setNote({ ok: true, text: success }); router.refresh(); return true; }
    catch (e) { setNote({ ok: false, text: e instanceof ApiError && locale === "en" ? e.message : translate(locale, errorKey(e)) }); return false; }
    finally { setBusy(false); }
  }
  return { busy, note, run };
}
export const Note = ({ note }: { note: { ok: boolean; text: string } | null }) => (
  <p role="status" className={`min-h-6 font-semibold ${note?.ok ? "text-brand" : "text-bad"}`}>{note?.text}</p>
);
export function Field({ label, hint, children }: { label: string; hint?: string; children: (p: { id: string; className: string }) => ReactNode }) {
  const id = useId();
  return <div><label htmlFor={id} className="mb-1 block font-semibold">{label}</label>{children({ id, className: "field" })}{hint && <p className="mt-1 text-sm text-muted">{hint}</p>}</div>;
}
export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="grid h-11 w-14 shrink-0 place-items-center disabled:opacity-60">
      <span className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${on ? "bg-brand" : "bg-[#8fa19b]"}`}><span className={`size-6 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} /></span>
    </button>
  );
}
export function SignOut({ label, className }: { label: string; className?: string }) {
  return <button type="button" className={className} onClick={async () => { await api.logout().catch(() => {}); location.assign("/login"); }}>{label}</button>;
}
