import { NextResponse, type NextRequest } from "next/server";

const RESERVED_PREFIXES = ["/admin", "/app", "/api", "/dispatch", "/_next", "/manifest.json", "/sw.js", "/icon.svg", "/favicon.ico"];

const BASE_HOSTS = new Set(["localhost", "127.0.0.1", "accelsmb.app", "www.accelsmb.app"]);

/**
 * Multi-tenant custom hostname router (Cloudflare for SaaS -> X-Forwarded-Host).
 * Rewrites custom client domains like order.spicecraft.in to /[tenant]/...
 * Strips untrusted internal auth headers on inbound requests to prevent spoofing.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requestHeaders = new Headers(request.headers);

  // Security hygiene: never trust client-supplied internal RBAC claims directly.
  if (process.env.ACCELSMB_DEMO_MODE === "false") {
    requestHeaders.delete("x-accelsmb-role");
    requestHeaders.delete("x-accelsmb-uid");
    requestHeaders.delete("x-accelsmb-tenant-id");
    requestHeaders.delete("x-accelsmb-permissions");
  }

  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = (forwardedHost ?? request.headers.get("host") ?? "").split(":")[0].toLowerCase();

  requestHeaders.set("x-tenant-host", host);

  const isReserved = RESERVED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isCustomDomain = host.length > 0 && !BASE_HOSTS.has(host) && !host.endsWith(".run.app");

  if (isCustomDomain && !isReserved) {
    const rewriteUrl = request.nextUrl.clone();
    const tenantKey = encodeURIComponent(host);
    rewriteUrl.pathname = `/${tenantKey}${pathname === "/" ? "" : pathname}`;
    return NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } });
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
