import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AccelSMB — Multi-Tenant AI Growth & Q-Commerce OS",
  description:
    "Done-For-You multi-tenant SaaS platform combining SEO/GEO/AEO storefronts, WhatsApp + Bolna AI voice agents, CRM, and Swiggy-style direct ordering.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#4e5b92",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased min-h-screen bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
