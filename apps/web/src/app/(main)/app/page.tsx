import Link from "next/link";
import type { ReactNode } from "react";
import { better, figuresShown, formatPaise, translate, type AppHome, type Figure, type Feature, type Locale, type MessageKey } from "@accelsmb/core";
import { requirePage } from "@/server/page";
import { home, me } from "@/server/services";
export const metadata = { title: "Home" };
type T = (k: MessageKey) => string;
type Mine = Awaited<ReturnType<typeof me>>;

/** One sign-in, two homes: the owner sees the business, the person in the shop sees the work. */
export default async function Home() {
  const who = await requirePage("app"), [h, mine] = await Promise.all([home(who), me(who)]), t: T = (k) => translate(who.locale as Locale, k);
  return h.business ? <OwnerHome h={h} b={h.business} mine={mine} t={t} /> : <StaffHome h={h} mine={mine} t={t} />;
}
const TONE = { bad: "border-bad bg-bad-tint text-bad", wait: "border-gold bg-gold-tint text-gold-ink" } as const;
function Waiting({ items, t }: { t: T; items: { on: boolean | undefined; n: number; href: string; label: MessageKey; tone: keyof typeof TONE; extra?: string }[] }) {
  const due = items.filter((x) => x.on && x.n > 0);
  return !due.length ? <p className="panel p-5 text-muted">{t("nothingWaits")}</p> : (
    <ul className="grid gap-3">{due.map((x) => <li key={x.label}><Link href={x.href} className={`panel flex min-h-14 items-center justify-between gap-3 px-5 py-3 font-semibold ${TONE[x.tone]}`}><span>{t(x.label)}{x.extra && <span className="block font-normal">{x.extra}</span>}</span><span className="text-2xl font-bold tabular-nums">{x.n}</span></Link></li>)}</ul>
  );
}
const Tile = ({ href, label, children }: { href?: string; label: string; children: ReactNode }) => { const body = <><p className="text-muted">{label}</p><p className="text-3xl font-bold tabular-nums">{children}</p></>; return href ? <Link href={href} className="panel p-5 hover:border-brand">{body}</Link> : <div className="panel p-5">{body}</div>; };

function OwnerHome({ h, b, mine, t }: { h: AppHome; b: NonNullable<AppHome["business"]>; mine: Mine; t: T }) {
  const m = mine.modules, caps = mine.capabilities, books = mine.features.some((f) => ["bookings", "queue", "tables", "home_visits", "trials"].includes(f)), has = (f: Feature) => mine.features.includes(f);
  const show = (f: Figure, v: number | undefined) => (v === undefined ? "–" : f === "salesPaise" ? formatPaise(v) : v.toLocaleString("en-IN"));
  return (
    <div className="grid gap-6"><h1 className="sr-only">{t("home")}</h1>
      <section className="grid gap-3"><h2 className="text-xl font-bold">{t("today")}</h2>
        {(m?.ordering || m?.bills) && <div className="panel p-5"><p className="text-muted">{t("sales")}</p><p className="text-5xl font-bold leading-tight tabular-nums text-brand">{formatPaise(b.today.salesPaise)}</p></div>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {m?.ordering && <Tile href="/app/orders" label={t("openOrders")}>{h.openOrders}</Tile>}{m?.crm && <Tile href="/app/customers" label={t("newLeads")}>{h.leadsToday}</Tile>}{m?.voice && <Tile label={t("missedCalls")}>{b.today.missedCalls}</Tile>}
          {books && <Tile href="/app/bookings" label={t("bookingsToday")}>{h.bookingsToday}</Tile>}{m?.staffday && <Tile href="/app/day" label={t("atWork")}>{b.atWork}</Tile>}{has("applications") && <Tile href="/app/applications" label={t("openApplications")}>{h.openApplications}</Tile>}</div></section>
      <section className="grid gap-3"><h2 className="text-xl font-bold">{t("toDecide")}</h2><Waiting t={t} items={[
        { on: true, n: h.waiting, href: "/app/inbox", label: "waitingChats", tone: "wait" }, { on: m?.reviews, n: h.tickets, href: "/app/feedback", label: "openTickets", tone: "bad" },
        { on: m?.campaigns && caps.includes("campaigns.approve"), n: b.offersToApprove, href: "/app/campaigns", label: "offersWaiting", tone: "wait" }, { on: m?.corporate && caps.includes("corporate.use"), n: b.followUpsDue, href: "/app/corporate", label: "followDue", tone: "wait" },
        { on: m?.bills && caps.includes("bills.manage"), n: b.unpaidBills, href: "/app/bills", label: "unpaidBills", tone: "wait", extra: formatPaise(b.unpaidPaise) }, { on: has("dues"), n: b.duesSoon, href: "/app/dues", label: "duesSoon", tone: "wait" }, { on: !has("products"), n: h.outOfStock, href: "/app/stock", label: "outOfStock", tone: "wait" }]} /></section>
      <section className="panel p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">{t("growthTitle")}</h2>{m?.insights && <Link href="/app/growth" className="btn-quiet">{t("openIt")}<span className="sr-only"> {t("growthTitle")}</span></Link>}</div>
        <ul className="mt-2 divide-y divide-line">{figuresShown(m).map((f) => { const was = b.before[f], is = b.lastMonth[f], up = was === undefined || is === undefined ? 0 : better(f, was, is); return (
          <li key={f} className="py-3"><p className="font-semibold">{t(`fig_${f}`)}</p><dl className="grid grid-cols-3 gap-3"><div><dt className="text-sm text-muted">{t("beforeStart")}</dt><dd className="tabular-nums">{show(f, was)}</dd></div><div><dt className="text-sm text-muted">{t("lastMonth")}</dt><dd className={`font-bold tabular-nums ${up > 0 ? "text-brand" : up < 0 ? "text-bad" : ""}`}>{show(f, is)}</dd></div><div><dt className="text-sm text-muted">{t("thisMonth")}</dt><dd className="font-bold tabular-nums">{show(f, b.month[f])}</dd></div></dl></li>); })}</ul></section>
      <section className="panel p-5"><h2 className="text-xl font-bold">{t("dailyBrief")}</h2>
        {!b.brief ? <p className="text-muted">{t("briefAt9")}</p> : <>
          <p className="text-muted">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${b.brief.day}T00:00:00Z`))}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">{([["newLeads", b.brief.data.leads], ["chats", b.brief.data.chats], ["calls", b.brief.data.calls], ["missedCalls", b.brief.data.missedCalls], ["orders", b.brief.data.orders], ["sales", formatPaise(b.brief.data.salesPaise)], ["reviews", b.brief.data.reviews]] as const).filter(([k]) => (k !== "orders" || m?.ordering) && (k !== "sales" || m?.ordering || m?.bills)).map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-2"><dt className="text-muted">{t(k)}</dt><dd className="font-bold tabular-nums">{v}</dd></div>)}</dl></>}</section>
    </div>
  );
}
function StaffHome({ h, mine, t }: { h: AppHome; mine: Mine; t: T }) {
  const m = mine.modules, books = mine.features.some((f) => ["bookings", "queue", "tables", "home_visits", "trials"].includes(f));
  return (
    <div className="grid gap-5"><h1 className="text-2xl font-bold">{t("myWork")}</h1>
      {m?.staffday && !h.onDuty && <p className="panel flex flex-wrap items-center justify-between gap-3 p-5">{t("notOnDuty")}<Link href="/app/day" className="btn-main">{t("clockIn")}</Link></p>}
      {m?.ordering && <Link href="/app/orders" className="panel p-5 hover:border-brand"><p className="text-muted">{t("openOrders")}</p><p className="text-6xl font-bold leading-tight tabular-nums text-brand">{h.openOrders}</p></Link>}
      <Waiting t={t} items={[{ on: true, n: h.waiting, href: "/app/inbox", label: "waitingChats", tone: "wait" }, { on: m?.reviews, n: h.tickets, href: "/app/feedback", label: "openTickets", tone: "bad" }]} />
      <div className="grid grid-cols-2 gap-3">{books && <Tile href="/app/bookings" label={t("bookingsToday")}>{h.bookingsToday}</Tile>}{mine.features.includes("applications") && <Tile href="/app/applications" label={t("openApplications")}>{h.openApplications}</Tile>}{!mine.features.includes("products") && <Tile href="/app/stock" label={t("outOfStock")}>{h.outOfStock}<span className="text-lg font-normal"> / {h.itemCount}</span></Tile>}</div>
    </div>
  );
}
