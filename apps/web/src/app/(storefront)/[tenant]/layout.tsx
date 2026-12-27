import type { Viewport } from "next";
import type { CSSProperties, ReactNode } from "react";
import { htmlLang, textOn } from "@accelsmb/core";
import { findSite } from "@/server/storefront";
import { Visit } from "./visit";
import { siteFontClass } from "../../fonts";
import "../../globals.css";

export const dynamic = "force-dynamic"; // prices, stock and "open now" are always current
type Props = { params: Promise<{ tenant: string }> };
export async function generateViewport({ params }: Props): Promise<Viewport> {
  return { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: (await findSite(params))?.site.brand.color ?? "#0a5c50" };
}
export default async function SiteLayout({ children, params }: Props & { children: ReactNode }) {
  const found = await findSite(params), color = found?.site.brand.color ?? "#0a5c50";
  return (
    <html lang={htmlLang(found?.site.locale ?? "en")} className={siteFontClass} style={{ "--shop": color, "--on-shop": textOn(color) } as CSSProperties}>
      <body className="bg-white">{children}{found && <Visit siteId={found.site.id} />}</body>
    </html>
  );
}
