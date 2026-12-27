"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LOCALES, LOCALE_NAMES, errorKey, translate, type Locale, type MessageKey } from "@accelsmb/core";
import { Field, SignOut, api } from "@/components/client";

export function SettingsPanel({ name, phone, locale, pushKey, team, ordering, reviews, crm, tools }: { tools: { id: string; label: MessageKey }[]; team: boolean; ordering: boolean; reviews: boolean; crm: boolean; name: string; phone: string; locale: Locale; pushKey: string | null }) {
  const router = useRouter();
  const t = (k: MessageKey) => translate(locale, k);
  const [alerts, setAlerts] = useState<"unavailable" | "off" | "on" | "blocked">("unavailable");
  const [error, setError] = useState<MessageKey | null>(null);
  useEffect(() => {
    // iPhones offer alerts only after the site is added to the Home Screen.
    if (!pushKey || !("PushManager" in window) || !("Notification" in window)) return;
    if (Notification.permission === "denied") return setAlerts("blocked");
    void navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => setAlerts(s ? "on" : "off"));
  }, [pushKey]);
  const attempt = async (fn: () => Promise<void>) => { setError(null); try { await fn(); } catch (e) { setError(errorKey(e)); } };
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">{t("settings")}</h1>
      <div className="panel p-5"><p className="font-semibold">{name}</p><p className="text-muted">{phone}</p></div>
      <nav aria-label={t("settings")} className="grid grid-cols-2 gap-2 md:hidden">{tools.map((x) => <Link key={x.id} href={`/app/${x.id}`} className="btn-quiet text-center">{t(x.label)}</Link>)}{ordering && crm && <Link href="/app/customers" className="btn-quiet flex-1">{t("customers")}</Link>}{reviews && <Link href="/app/feedback" className="btn-quiet flex-1">{t("feedback")}</Link>}{team && <Link href="/app/team" className="btn-quiet flex-1">{t("team")}</Link>}</nav>
      <div className="panel p-5"><Field label={t("language")}>{(p) => <select {...p} value={locale} onChange={(e) => void attempt(async () => { await api.setLocale(e.target.value as Locale); localStorage.setItem("locale", e.target.value); router.refresh(); })}>{LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}</select>}</Field></div>
      <div className="panel grid gap-3 p-5"><h2 className="font-semibold">{t("alerts")}</h2>
        {alerts === "unavailable" && <p className="text-muted">{t("alertsUnavailable")}</p>}
        {alerts === "blocked" && <p className="text-muted">{t("alertsBlocked")}</p>}
        {alerts === "off" && <button type="button" className="btn-main justify-self-start" onClick={() => void attempt(async () => {
          if ((await Notification.requestPermission()) !== "granted") return setAlerts(Notification.permission === "denied" ? "blocked" : "off");
          const r = await navigator.serviceWorker.ready;
          await api.subscribePush((await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKey! })).toJSON());
          setAlerts("on");
        })}>{t("enableAlerts")}</button>}
        {alerts === "on" && <><p>{t("alertsOn")}</p><button type="button" className="btn-quiet justify-self-start" onClick={() => void attempt(async () => { if (!(await api.testPush()).sent) setError("failed"); })}>{t("testAlert")}</button></>}
      </div>
      <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p>
      <SignOut label={t("signOut")} className="btn-quiet justify-self-start" />
    </div>
  );
}
