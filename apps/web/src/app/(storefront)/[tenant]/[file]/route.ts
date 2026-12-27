import { ESTIMATE_FEATURES } from "@accelsmb/core";
import { findSite, llmsText } from "@/server/storefront";
export const dynamic = "force-dynamic"; // one route for all three, because Next.js treats a folder named sitemap.xml specially

const FILES: Record<string, (f: NonNullable<Awaited<ReturnType<typeof findSite>>>) => [type: string, body: string]> = {
  "sitemap.xml": ({ site, url }) => ["application/xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${url}</loc><lastmod>${site.updatedAt}</lastmod></url>${site.modules.ordering ? `<url><loc>${url}/order</loc></url>` : ""}${site.modules.club ? `<url><loc>${url}/club</loc></url>` : ""}${site.modules.bills && ESTIMATE_FEATURES.some((f) => site.features.includes(f)) ? `<url><loc>${url}/estimate</loc></url>` : ""}<url><loc>${url}/privacy</loc></url><url><loc>${url}/terms</loc></url></urlset>\n`],
  "llms.txt": ({ site, url }) => ["text/plain", llmsText(site, url)],
  // Used only on a client's own domain.
  "robots.txt": ({ url }) => ["text/plain", `User-agent: *\nAllow: /\nAllow: /api/v1/media/\nDisallow: /api/\n\nSitemap: ${url}/sitemap.xml\n`],
};
export async function GET(_: Request, { params }: { params: Promise<{ tenant: string; file: string }> }) {
  const { file } = await params, make = Object.hasOwn(FILES, file) ? FILES[file] : undefined, found = make && (await findSite(params));
  if (!found) return new Response("Not found", { status: 404 });
  const [type, body] = make(found);
  return new Response(body, { headers: { "content-type": `${type}; charset=utf-8`, "cache-control": "public, max-age=300" } });
}
