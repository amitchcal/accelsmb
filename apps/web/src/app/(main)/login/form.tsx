"use client";
import { useEffect, useState, type FormEvent } from "react";
import { LOCALES, LOCALE_NAMES, errorKey, isLocale, normalisePhone, translate, type Locale, type MessageKey } from "@accelsmb/core";
import { Field, api } from "@/components/client";

export function LoginForm() {
  const [locale, setLocale] = useState<Locale>("en");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const t = (k: MessageKey) => translate(locale, k);
  useEffect(() => { const l = localStorage.getItem("locale"); if (isLocale(l)) setLocale(l); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!normalisePhone(phone)) return setError("badPhone");
    setBusy(true); setError(null);
    try {
      if (step === "phone") { await api.requestCode(phone); setStep("code"); }
      else { await api.verifyCode(phone, code, "web"); if (localStorage.getItem("locale")) await api.setLocale(locale); location.assign("/"); return; }
    } catch (err) { setError(errorKey(err)); }
    setBusy(false);
  }
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-8 px-5 py-10">
      <div className="flex items-center gap-3"><img src="/icon-192.png" alt="" width={48} height={48} className="rounded-xl" /><span className="text-2xl font-bold">AccelSMB</span></div>
      <form onSubmit={submit} className="panel grid gap-5 p-5 sm:p-7">
        <div><h1 className="text-2xl font-bold">{t("signIn")}</h1><p className="mt-1 text-muted">{t("signInBoth")}</p></div>
        {step === "phone"
          ? <Field label={t("phone")}>{(p) => <input {...p} type="tel" inputMode="tel" autoComplete="tel" autoFocus required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />}</Field>
          : <><p className="text-muted">{t("codeSent")}</p><Field label={t("code")}>{(p) => <input {...p} inputMode="numeric" autoComplete="one-time-code" autoFocus required pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />}</Field></>}
        <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p>
        <button className="btn-main" disabled={busy}>{busy ? `${t("loading")}…` : t(step === "phone" ? "sendCode" : "verify")}</button>
        {step === "code" && <button type="button" className="btn text-brand" onClick={() => { setStep("phone"); setCode(""); setError(null); }}>{t("changeNumber")}</button>}
      </form>
      <Field label={t("language")}>{(p) => <select {...p} value={locale} onChange={(e) => { const l = e.target.value as Locale; setLocale(l); localStorage.setItem("locale", l); }}>{LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}</select>}</Field>
    </main>
  );
}
