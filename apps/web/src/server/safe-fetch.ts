import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { isLocal } from "./llm";

const inside = new BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) inside.addSubnet(a, n, "ipv4");
for (const [a, n] of [["::", 128], ["::1", 128], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) inside.addSubnet(a, n, "ipv6");
/** Is this address on the open internet, and not inside our own network? */
export function isPublicAddress(ip: string): boolean {
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1] ?? ip, kind = isIP(v4);
  return kind === 4 ? !inside.check(v4, "ipv4") : kind === 6 ? !/^::ffff:/i.test(v4) && !inside.check(v4, "ipv6") : false;
}
/** The address is checked at the moment of connecting, so a name cannot point somewhere else a second later. */
export const publicLookup: LookupFunction = (host, options, done) => dnsLookup(host, { ...options, all: true }, (e, list) => {
  if (e) return done(e, "", 4);
  if (!list.length || list.some((a) => !isPublicAddress(a.address))) return done(Object.assign(new Error("That address is not on the open internet"), { code: "EPRIVATE" }), "", 4);
  if (options.all) return (done as unknown as (e: null, l: typeof list) => void)(null, list);
  done(null, list[0]!.address, list[0]!.family);
});
export async function publicHost(host: string): Promise<string> { return new Promise((ok, no) => publicLookup(host, {}, (e, a) => (e ? no(e) : ok(String(a))))); }

const MOST = 2_000_000;
/** Opens a page on someone else's website: web addresses only, at most 2 MB, 8 seconds, and never anything inside our own network. Redirects are returned, not followed. */
export function openPage(url: string): Promise<Response> {
  return new Promise((ok, no) => {
    const u = new URL(url), own = isLocal() && /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
    if (!/^https?:$/.test(u.protocol) || u.username || (!own && (isIP(u.hostname.replace(/^\[|\]$/g, "")) || (u.port && !["80", "443"].includes(u.port))))) return no(new Error("Only ordinary web addresses can be opened"));
    const req = (u.protocol === "https:" ? https : http).get(u, { ...(own ? {} : { lookup: publicLookup }), headers: { "user-agent": "AccelSMB-SiteAudit", accept: "text/html,*/*", "accept-encoding": "identity" }, signal: AbortSignal.timeout(8000) }, (res) => {
      const parts: Buffer[] = []; let size = 0;
      res.on("data", (d: Buffer) => { size += d.length; if (size > MOST) { res.destroy(); no(new Error("The page is too large")); } else parts.push(d); });
      res.on("error", no);
      res.on("end", () => { const status = res.statusCode ?? 500, empty = [204, 205, 304].includes(status); ok(new Response(empty ? null : Buffer.concat(parts), { status: status >= 200 && status < 600 ? status : 500, headers: { "content-type": String(res.headers["content-type"] ?? ""), ...(res.headers.location ? { location: res.headers.location } : {}) } })); });
    });
    req.on("error", no);
  });
}
/** Follows up to four redirects, checking each step, and says where it ended. */
export async function openFollowing(url: string, get = openPage): Promise<{ url: string; res: Response }> {
  for (let i = 0; i < 5; i++) {
    const res = await get(url), to = res.headers.get("location");
    if (res.status < 300 || res.status >= 400 || !to) return { url, res };
    url = new URL(to, url).href;
  }
  throw new Error("The address keeps sending visitors elsewhere");
}
