import Link from "next/link";
import type { ReactNode } from "react";
import type { Site } from "@/server/site";
import { SiteFooter } from "./footer";
/** Frame for the short text pages. */
export function PlainPage({ site, base, title, children, lang }: { site: Site; base: string; title: string; children: ReactNode; lang?: string }) {
  return (
    <><header className="on-shop px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8"><div className="mx-auto max-w-3xl"><Link href={base || "/"} className="sign-type inline-flex min-h-11 items-center text-3xl">{site.name}</Link></div></header>
      <main lang={lang} className="mx-auto grid min-h-[60dvh] max-w-3xl content-start gap-4 px-5 py-10 text-lg sm:px-8"><h1 className="sign-type mb-2 text-4xl sm:text-5xl">{title}</h1>{children}</main>
      <SiteFooter site={site} base={base} /></>
  );
}
