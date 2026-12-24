import type { Metadata, Viewport } from "next";
import { Hind, Hind_Siliguri } from "next/font/google";
import type { ReactNode } from "react";
import { currentUser } from "@/server/page";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

const hind = Hind({ subsets: ["latin", "devanagari"], weight: ["400", "600", "700"], variable: "--font-hind", display: "swap" });
const hindBn = Hind_Siliguri({ subsets: ["bengali"], weight: ["400", "600", "700"], variable: "--font-hind-bn", display: "swap", preload: false });

export const metadata: Metadata = {
  title: { default: "AccelSMB", template: "%s · AccelSMB" },
  description: "Run your business's enquiries, stock and team from one place.",
  appleWebApp: { capable: true, title: "AccelSMB", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/icon-180.png" },
  robots: { index: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0a5c50" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = (await currentUser())?.locale ?? "en";
  return (
    <html lang={locale === "hinglish" ? "hi-Latn" : locale} className={`${hind.variable} ${hindBn.variable}`}>
      <body>{children}<ServiceWorker /></body>
    </html>
  );
}
