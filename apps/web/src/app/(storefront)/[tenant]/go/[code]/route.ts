import { findSite } from "@/server/storefront";
import { follow } from "@/server/sources";
export const dynamic = "force-dynamic";
/** A printed code or a shared link. An old or switched-off one still opens the website. */
export async function GET(_: Request, { params }: { params: Promise<{ tenant: string; code: string }> }) {
  const found = await findSite(params);
  if (!found) return new Response("Not found", { status: 404 });
  const { code } = await params, go = await follow(found.site.id, found.base, code);
  return new Response(null, { status: 302, headers: { location: go?.to ?? (found.base || "/"), "cache-control": "no-store", "x-robots-tag": "noindex", ...(go ? { "set-cookie": go.cookie } : {}) } });
}
