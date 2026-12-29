import Link from "next/link";
import { customerText, translate } from "@accelsmb/core";
import { agencyBrand } from "@/server/agency";
import type { Site } from "@/server/site";
export async function SiteFooter({ site: s, base }: { site: Site; base: string }) {
  const agency = await agencyBrand();
  const link = "inline-flex min-h-11 items-center underline-offset-4 hover:underline";
  return (
    <footer className="on-shop px-5 pb-28 pt-8 sm:px-8 md:pb-10"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2">
      <Link href={base || "/"} className={`${link} sign-type text-2xl`}>{s.name}</Link>
      <nav className="flex flex-wrap gap-x-6">{s.profile.socialLinks.map((l) => <a key={l} href={l} className={link}>{new URL(l).hostname.replace(/^www\./, "")}</a>)}<Link href={`${base}/privacy`} className={link}>{customerText(s.locale, "privacy")}</Link><Link href={`${base}/terms`} className={link}>{customerText(s.locale, "terms")}</Link></nav>
      {s.features.includes("products") && s.profile.registrations.length > 0 && <div className="w-full text-sm"><p>{s.profile.legalName || s.name}</p><ul>{s.profile.registrations.map((r) => <li key={r.kind}>{translate(s.locale, `rk_${r.kind}`)}: {r.number}</li>)}</ul>{s.profile.registrations.some((r) => r.kind === "mutual_funds") && <p className="mt-2">{customerText(s.locale, "fundRisk")}</p>}</div>}
      {agency.showCredit && <p className="w-full text-sm">{customerText(s.locale, "siteBy").replace("{n}", agency.name)}</p>}
    </div></footer>
  );
}
