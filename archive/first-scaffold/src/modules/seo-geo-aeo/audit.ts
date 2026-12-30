import type { CatalogItem, NodeOutlet, Tenant } from "../../lib/types.ts";

/**
 * Built-in SEO / GEO / AEO audit engine & schema/llms.txt generator (WEB-02, WEB-03).
 * Replace/extend with github.com/amitchcal/seo-geo-aeo once cloned locally.
 */
export interface SeoCheckResult {
  id: string;
  category: "SEO" | "GEO" | "AEO";
  title: string;
  passed: boolean;
  priority: "high" | "medium" | "low";
  fixHint: string;
}

export interface SeoAuditReport {
  tenantSlug: string;
  score: number;
  checks: SeoCheckResult[];
  engine: "builtin_fallback" | "seo-geo-aeo";
}

export function runSeoGeoAeoAudit(
  tenant: Tenant,
  nodes: NodeOutlet[],
  catalog: CatalogItem[]
): SeoAuditReport {
  const checks: SeoCheckResult[] = [
    {
      id: "seo-domain",
      category: "SEO",
      title: "Custom domain mapped (Cloudflare for SaaS TLS)",
      passed: Boolean(tenant.customDomain),
      priority: "high",
      fixHint: "Attach a custom domain in Agency Admin -> Tenants.",
    },
    {
      id: "seo-meta-about",
      category: "SEO",
      title: "Meta description & business summary >= 60 chars",
      passed: tenant.profile.about.trim().length >= 60,
      priority: "medium",
      fixHint: "Expand the tenant profile description with city + signature offerings.",
    },
    {
      id: "geo-nap",
      category: "GEO",
      title: "Consistent Name, Address & Phone across outlets",
      passed: nodes.length > 0 && nodes.every((n) => Boolean(n.address && n.phone)),
      priority: "high",
      fixHint: "Complete address and phone fields on every outlet node.",
    },
    {
      id: "geo-gbp",
      category: "GEO",
      title: "Google Business Profile review URL linked",
      passed: Boolean(tenant.profile.gbpReviewUrl),
      priority: "high",
      fixHint: "Add GBP review link so 4-5★ Review Booster routes directly to Google Maps.",
    },
    {
      id: "aeo-catalog",
      category: "AEO",
      title: "Structured catalog with >= 5 priced items for AI answer engines",
      passed: catalog.length >= 5,
      priority: "medium",
      fixHint: "Publish at least 5 items in catalog_items with prices and veg/non-veg metadata.",
    },
    {
      id: "aeo-llms",
      category: "AEO",
      title: "Dynamic /llms.txt & JSON-LD LocalBusiness + FAQPage enabled",
      passed: tenant.featureFlags.seo_module_enabled,
      priority: "high",
      fixHint: "Toggle seo_module_enabled on for this tenant.",
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  return {
    tenantSlug: tenant.slug,
    score,
    checks,
    engine: "builtin_fallback",
  };
}

export function buildLocalBusinessJsonLd(tenant: Tenant, nodes: NodeOutlet[]) {
  const hq = nodes.find((n) => n.isHq) ?? nodes[0];
  return {
    "@context": "https://schema.org",
    "@type": tenant.vertical === "food_chain" || tenant.vertical === "restaurant" ? "Restaurant" : "LocalBusiness",
    name: tenant.name,
    description: tenant.profile.about,
    telephone: tenant.profile.phone,
    email: tenant.profile.email,
    url: tenant.customDomain ? `https://${tenant.customDomain}` : `/${tenant.slug}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: hq?.address ?? tenant.profile.address,
      addressLocality: tenant.profile.city,
      addressRegion: tenant.profile.state,
      addressCountry: "IN",
    },
    openingHours: hq?.hours ?? tenant.profile.hours,
    priceRange: "₹₹",
    ...(hq
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: hq.lat,
            longitude: hq.lng,
          },
        }
      : {}),
  };
}

export function buildFaqJsonLd(tenant: Tenant) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: `How can I order directly from ${tenant.name}?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Order directly on our website or WhatsApp (${tenant.profile.whatsappNumber}) with instant UPI/card checkout and live rider tracking.`,
        },
      },
      {
        "@type": "Question",
        name: `What are ${tenant.name}'s opening hours?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: tenant.profile.hours,
        },
      },
      {
        "@type": "Question",
        name: `Does ${tenant.name} accept bulk or catering enquiries?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Yes! Message us on WhatsApp or call ${tenant.profile.phone} for instant estimates.`,
        },
      },
    ],
  };
}

export function buildLlmsTxt(tenant: Tenant, nodes: NodeOutlet[], catalog: CatalogItem[]): string {
  const outletLines = nodes.map(
    (n) => `- ${n.name} (${n.code}): ${n.address} | Phone: ${n.phone} | Radius: ${n.deliveryRadiusKm} km`
  );
  const itemLines = catalog
    .filter((i) => i.isActive)
    .slice(0, 30)
    .map((i) => `- ${i.name} (${i.category}, ₹${i.priceInr}): ${i.description}`);

  return [
    `# ${tenant.name}`,
    `> ${tenant.brandConfig.tagline}`,
    "",
    `Vertical: ${tenant.vertical}`,
    `City: ${tenant.profile.city}, ${tenant.profile.state}, India`,
    `Hours: ${tenant.profile.hours}`,
    `Phone: ${tenant.profile.phone}`,
    `WhatsApp: ${tenant.profile.whatsappNumber}`,
    "",
    "## About",
    tenant.profile.about,
    "",
    "## Locations / Outlets",
    ...outletLines,
    "",
    "## Catalog / Menu",
    ...itemLines,
    "",
    "## Direct Actions",
    `- Order Online: /${tenant.slug}/order`,
    `- Storefront: /${tenant.slug}`,
  ].join("\n");
}
