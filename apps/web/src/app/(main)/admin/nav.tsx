"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const PAGES = [["/admin", "Clients"], ["/admin/requests", "Requests"], ["/admin/content", "Content"], ["/admin/prospects", "Prospects"], ["/admin/economics", "Costs"], ["/admin/agency", "Agency"]] as const;
export function AgencyNav() {
  const at = usePathname();
  return <nav aria-label="Agency" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 pb-2">{PAGES.map(([href, label]) => { const on = href === "/admin" ? at === href || at.startsWith("/admin/tenants") : at === href; return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex min-h-11 shrink-0 items-center rounded-lg px-3 font-semibold ${on ? "bg-white text-brand" : "underline-offset-4 hover:underline"}`}>{label}</Link>; })}</nav>;
}
