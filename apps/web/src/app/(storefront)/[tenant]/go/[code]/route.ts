import { findSite } from "@/server/storefront";
import { firstOf, follow } from "@/server/sources";
export const dynamic = "force-dynamic";
/** A printed code or a shared link. An old or switched-off one still opens the website. */
export async function GET(req: Request, { params }: { params: Promise<{ tenant: string; code: string }> }) {
  const found = await findSite(params);
  if (!found) return new Response("Not found", { status: 404 });
  const { code } = await params, go = await follow(found.site.id, found.base, code, firstOf(req, found.site.id));
  const headers = new Headers({ location: go?.to ?? (found.base || "/"), "cache-control": "no-store", "x-robots-tag": "noindex" });
  // The last cookie lives one minute and stops this visit from being counted twice.
  if (go) for (const c of [...go.cookies, "accelsmb_in=1; Path=/; HttpOnly; SameSite=Lax; Max-Age=60"]) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
}
