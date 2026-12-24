import type { ReactNode } from "react";
import { can, translate, type Locale } from "@accelsmb/core";
import { requirePage } from "@/server/page";
import { me } from "@/server/services";
import { Tabs, type TabItem } from "./tabs";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const who = await requirePage("app");
  const locale = who.locale as Locale;
  const tabs: TabItem[] = [
    { href: "/app", icon: "home", label: translate(locale, "home") }, { href: "/app/inbox", icon: "inbox", label: translate(locale, "inbox") },
    { href: "/app/customers", icon: "customers", label: translate(locale, "customers") }, { href: "/app/stock", icon: "stock", label: translate(locale, "stock") },
    // A phone has room for five; Settings links to these two there.
    { href: "/app/feedback", icon: "feedback", label: translate(locale, "feedback"), wide: true },
    ...(can(who, "staff.view") ? [{ href: "/app/team", icon: "team" as const, label: translate(locale, "team"), wide: true }] : []),
    { href: "/app/settings", icon: "settings", label: translate(locale, "settings") },
  ];
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[14rem_1fr]">
      <Tabs tabs={tabs} />
      <div className="pb-24 md:pb-8">
        <header className="bg-brand px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] text-white md:bg-transparent md:px-8 md:pb-0 md:pt-8 md:text-ink"><p className="mx-auto max-w-3xl text-lg font-bold">{(await me(who)).tenantName}</p></header>
        <main className="mx-auto max-w-3xl px-4 py-5 md:px-8">{children}</main>
      </div>
    </div>
  );
}
