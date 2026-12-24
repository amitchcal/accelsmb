"use client";
import { Contact, House, MessagesSquare, Package, Settings, ShoppingBag, Star, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
const ICONS = { home: House, orders: ShoppingBag, inbox: MessagesSquare, customers: Contact, stock: Package, feedback: Star, team: Users, settings: Settings };
export interface TabItem { href: string; icon: keyof typeof ICONS; label: string; wide?: boolean }
export function Tabs({ tabs }: { tabs: TabItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:static md:flex-col md:gap-1 md:border-r md:border-t-0 md:p-4">
      <span className="mb-4 hidden px-3 pt-4 text-xl font-bold text-brand md:block">AccelSMB</span>
      {tabs.map(({ href, icon, label, wide }) => {
        const Icon = ICONS[icon], on = path === href || (href !== "/app" && path.startsWith(`${href}/`));
        return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`${wide ? "hidden md:flex" : "flex"} min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[.8rem] md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-base ${on ? "font-bold text-brand md:bg-tint" : "text-muted"}`}><Icon size={22} strokeWidth={on ? 2.5 : 2} aria-hidden />{label}</Link>;
      })}
    </nav>
  );
}
