import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { currentUser } from "@/server/page";
import { ServiceWorker } from "@/components/service-worker";
import { fontClass } from "../fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: { default: "AccelSMB", template: "%s · AccelSMB" },
  description: "Run your business's enquiries, stock and team from one place.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "AccelSMB", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/icon-180.png" },
  robots: { index: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0a5c50" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = (await currentUser())?.locale ?? "en";
  return (
    <html lang={locale === "hinglish" ? "hi-Latn" : locale} className={fontClass}>
      <body>{children}<ServiceWorker /></body>
    </html>
  );
}
