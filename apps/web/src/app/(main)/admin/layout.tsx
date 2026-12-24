import Link from "next/link";
import type { ReactNode } from "react";
import { SignOut } from "@/components/client";
import { requirePage } from "@/server/page";
import { health } from "@/server/services";
import { agencyBrand } from "@/server/agency";
import { AgencyNav } from "./nav";
import { Switcher } from "./switcher";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const who = await requirePage("admin");
  const brand = await agencyBrand();
  const clients = (await health(who)).map(({ id, name }) => ({ id, name }));
  return (
    <>
      <header className="no-print bg-brand text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <Link href="/admin" className="flex min-h-11 items-center text-xl font-bold">{brand.name}</Link>
          <div className="order-last w-full sm:order-none sm:w-64"><Switcher clients={clients} /></div>
          <SignOut label="Sign out" className="ml-auto min-h-11 px-2 font-semibold underline-offset-4 hover:underline" />
        </div>
        <AgencyNav />
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}
