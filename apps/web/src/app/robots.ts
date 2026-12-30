import type { MetadataRoute } from "next";
/** Client websites are open to every search engine and AI assistant; the business and agency screens are not listed. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: ["/", "/api/v1/media/"], disallow: ["/admin/", "/app/", "/api/"] } };
}
