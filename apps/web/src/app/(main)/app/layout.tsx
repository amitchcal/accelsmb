import type { ReactNode } from "react";
import { can, toolsFor, translate, type Locale } from "@accelsmb/core";
import { requirePage } from "@/server/page";
import { me } from "@/server/services";
import { OrderAlarm } from "@/components/order-alarm";
import { Tabs, type TabItem } from "./tabs";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const who = await requirePage("app");
  const locale = who.locale as Locale, mine = await me(who), m = mine.modules, ordering = !!m?.ordering && can(who, "orders.manage"), talks = !!(m?.chatbot || m?.crm || m?.voice);
  const tabs: TabItem[] = [
    { href: "/app", icon: "home", label: translate(locale, "home") }, ...(ordering ? [{ href: "/app/orders", icon: "orders" as const, label: translate(locale, "orders") }] : []), ...(talks ? [{ href: "/app/inbox", icon: "inbox" as const, label: translate(locale, "inbox") }] : []),
    ...(m?.crm ? [{ href: "/app/customers", icon: "customers" as const, label: translate(locale, "customers"), wide: ordering }] : []), // Without anything on a shelf there is no stock to switch; the products have their own page.
    ...(mine.features.includes("products") ? [] : [{ href: "/app/stock", icon: "stock" as const, label: translate(locale, "stock") }]),
    // A phone has room for five; Settings links to the others there.
    ...(m?.reviews ? [{ href: "/app/feedback", icon: "feedback" as const, label: translate(locale, "feedback"), wide: true }] : []),
    ...(can(who, "staff.view") ? [{ href: "/app/team", icon: "team" as const, label: translate(locale, "team"), wide: true }] : []),
    ...toolsFor(mine).map((x) => ({ href: `/app/${x.id}`, icon: x.id, label: translate(locale, x.label), wide: true })),
    { href: "/app/settings", icon: "settings", label: translate(locale, "settings") },
  ];
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[14rem_1fr]">
      <Tabs tabs={tabs} />
      <div className="pb-24 md:pb-8">
        <header className="bg-brand px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] text-white md:bg-transparent md:px-8 md:pb-0 md:pt-8 md:text-ink"><p className="mx-auto max-w-3xl text-lg font-bold">{mine.tenantName}{mine.outletName && <span className="block text-base font-normal">{mine.outletName}</span>}</p></header>
        <main className="mx-auto max-w-3xl px-4 py-5 md:px-8">{ordering && <OrderAlarm tenantId={who.tenantId!} locale={locale} />}{children}</main>
      </div>
    </div>
  );
}
