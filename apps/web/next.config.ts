import type { NextConfig } from "next";
import { join } from "node:path";

const dev = process.env.NODE_ENV === "development";
/** Map pictures. OpenStreetMap's free server is for light use; a busy site sets its own supplier. */
const tiles = new URL((process.env.NEXT_PUBLIC_MAP_TILES || "https://tile.openstreetmap.org").replace("{s}.", "")).host.replace(/^(?!tile\.openstreetmap)[^.]+\.(?=[^.]+\.[^.]+$)/, "*.");
/** Razorpay's payment window is allowed only on the order and bill pages. */
const csp = (pay: boolean) => [
  "default-src 'self'", `img-src 'self' data: blob: https://${tiles}${pay ? " https://*.razorpay.com" : ""}`, "style-src 'self' 'unsafe-inline'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}${pay ? " https://checkout.razorpay.com" : ""}`,
  `connect-src 'self'${dev ? " ws:" : ""}${pay ? " https://*.razorpay.com" : ""}`, ...(pay ? ["frame-src https://*.razorpay.com"] : []),
  "font-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
].join("; ");

export default {
  poweredByHeader: false,
  agentRules: false,
  transpilePackages: ["@accelsmb/core", "@accelsmb/db"],
  serverExternalPackages: ["@electric-sql/pglite", "@electric-sql/pglite-pgvector", "pg", "web-push", "sharp", "qrcode"],
  turbopack: { root: join(import.meta.dirname, "../..") },
  headers: async () => [
    { source: "/(.*)", headers: [
      { key: "Content-Security-Policy", value: csp(false) },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ] },
    ...["/order/:path*", "/:site/order/:path*", "/bill/:path*", "/:site/bill/:path*"].map((source) => ({ source, headers: [{ key: "Content-Security-Policy", value: csp(true) }] })),
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
  ],
} satisfies NextConfig;
