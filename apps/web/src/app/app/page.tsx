import Link from "next/link";
import { translate, type Locale, type MessageKey } from "@accelsmb/core";
import { requirePage } from "@/server/page";
import { home } from "@/server/services";
export const metadata = { title: "Home" };
export default async function Home() {
  const who = await requirePage("app");
  const h = await home(who);
  const t = (k: MessageKey) => translate(who.locale as Locale, k);
  return (
    <><h1 className="sr-only">{t("home")}</h1>
      <div className="panel p-5"><p className="text-muted">{t("leadsToday")}</p><p className="text-6xl font-bold leading-tight tabular-nums text-brand">{h.leadsToday}</p></div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="panel p-5"><p className="text-muted">{t("openOrders")}</p><p className="text-3xl font-bold tabular-nums">{h.openOrders}</p></div>
        <Link href="/app/stock" className={`panel p-5 hover:border-brand ${h.outOfStock ? "border-gold bg-gold-tint" : ""}`}><p className={h.outOfStock ? "text-gold-ink" : "text-muted"}>{t("outOfStock")}</p><p className="text-3xl font-bold tabular-nums">{h.outOfStock}<span className="text-lg font-normal"> / {h.itemCount}</span></p></Link>
      </div></>
  );
}
