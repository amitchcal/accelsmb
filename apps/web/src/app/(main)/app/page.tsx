import Link from "next/link";
import { formatPaise, translate, type Locale, type MessageKey } from "@accelsmb/core";
import { requirePage } from "@/server/page";
import { home } from "@/server/services";
export const metadata = { title: "Home" };
export default async function Home() {
  const who = await requirePage("app");
  const h = await home(who);
  const t = (k: MessageKey) => translate(who.locale as Locale, k);
  return (
    <><h1 className="sr-only">{t("home")}</h1>
      {(h.waiting > 0 || h.tickets > 0) && <ul className="mb-3 grid gap-3">
        {h.waiting > 0 && <li><Link href="/app/inbox" className="panel flex min-h-14 items-center justify-between gap-3 border-gold bg-gold-tint px-5 py-3 font-semibold text-gold-ink">{t("waitingChats")}<span className="text-2xl font-bold tabular-nums">{h.waiting}</span></Link></li>}
        {h.tickets > 0 && <li><Link href="/app/feedback" className="panel flex min-h-14 items-center justify-between gap-3 border-bad bg-bad-tint px-5 py-3 font-semibold text-bad">{t("openTickets")}<span className="text-2xl font-bold tabular-nums">{h.tickets}</span></Link></li>}
      </ul>}
      <div className="panel p-5"><p className="text-muted">{t("leadsToday")}</p><p className="text-6xl font-bold leading-tight tabular-nums text-brand">{h.leadsToday}</p></div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Link href="/app/orders" className="panel p-5 hover:border-brand"><p className="text-muted">{t("openOrders")}</p><p className="text-3xl font-bold tabular-nums">{h.openOrders}</p></Link>
        <Link href="/app/stock" className={`panel p-5 hover:border-brand ${h.outOfStock ? "border-gold bg-gold-tint" : ""}`}><p className={h.outOfStock ? "text-gold-ink" : "text-muted"}>{t("outOfStock")}</p><p className="text-3xl font-bold tabular-nums">{h.outOfStock}<span className="text-lg font-normal"> / {h.itemCount}</span></p></Link>
      </div>
      <section className="panel mt-3 p-5"><h2 className="text-xl font-bold">{t("dailyBrief")}</h2>
        {!h.brief ? <p className="text-muted">{t("briefAt9")}</p> : <>
          <p className="text-muted">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${h.brief.day}T00:00:00Z`))}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">{([["newLeads", h.brief.data.leads], ["chats", h.brief.data.chats], ["calls", h.brief.data.calls], ["missedCalls", h.brief.data.missedCalls], ["orders", h.brief.data.orders], ["sales", formatPaise(h.brief.data.salesPaise)], ["reviews", h.brief.data.reviews]] as const).map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-2"><dt className="text-muted">{t(k)}</dt><dd className="font-bold tabular-nums">{v}</dd></div>)}</dl></>}
      </section></>
  );
}
