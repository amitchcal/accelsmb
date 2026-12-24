import { NextResponse, type NextRequest } from "next/server";
/** A visit to a client's own domain shows that client's website. Off until CUSTOM_DOMAINS=1; the address that reaches us must be the one the visitor typed. */
export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase().replace(/:\d+$/, "");
  if (process.env.CUSTOM_DOMAINS !== "1" || !process.env.APP_URL || host === new URL(process.env.APP_URL).hostname || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = `/d~${host}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}
// Picture files, scripts and the API are the same on every address.
export const config = { matcher: ["/((?!_next/|api/|icon-|offline.html|sw.js|manifest.webmanifest).*)"] };
