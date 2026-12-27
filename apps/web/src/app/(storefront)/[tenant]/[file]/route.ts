import { findSite, llmsText, sitemap } from "@/server/storefront";
export const dynamic = "force-dynamic"; // one route for all three, because Next.js treats a folder named sitemap.xml specially

const FILES: Record<string, (f: NonNullable<Awaited<ReturnType<typeof findSite>>>) => Promise<[type: string, body: string]>> = {
  "sitemap.xml": async ({ site, url }) => ["application/xml", await sitemap(site, url)],
  "llms.txt": async ({ site, url }) => ["text/plain", await llmsText(site, url)],
  // Used only on a client's own domain.
  "robots.txt": async ({ url }) => ["text/plain", `User-agent: *\nAllow: /\nAllow: /api/v1/media/\nAllow: /api/v1/content-photos/\nDisallow: /api/\n\nSitemap: ${url}/sitemap.xml\n`],
};
export async function GET(_: Request, { params }: { params: Promise<{ tenant: string; file: string }> }) {
  const { file } = await params, make = Object.hasOwn(FILES, file) ? FILES[file] : undefined, found = make && (await findSite(params));
  if (!found) return new Response("Not found", { status: 404 });
  const [type, body] = await make(found);
  return new Response(body, { headers: { "content-type": `${type}; charset=utf-8`, "cache-control": "public, max-age=300" } });
}
