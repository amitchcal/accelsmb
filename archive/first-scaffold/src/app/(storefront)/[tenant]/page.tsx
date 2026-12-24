import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, MessageCircle, Phone, ShoppingBag } from "lucide-react";
import { findTenantByIdOrSlug, getStore } from "@/lib/db/store";
import {
  buildFaqJsonLd,
  buildLocalBusinessJsonLd,
  runSeoGeoAeoAudit,
} from "@/modules/seo-geo-aeo/audit";

export const dynamic = "force-dynamic";

export default async function TenantStorefrontPage({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant: tenantKey } = await params;
  const tenant = findTenantByIdOrSlug(tenantKey);
  if (!tenant) notFound();

  const store = getStore();
  const nodes = store.nodes.filter((n) => n.tenantId === tenant.id);
  const catalog = store.catalog.filter((c) => c.tenantId === tenant.id && c.isActive);
  const localJsonLd = buildLocalBusinessJsonLd(tenant, nodes);
  const faqJsonLd = buildFaqJsonLd(tenant);
  const audit = runSeoGeoAeoAudit(tenant, nodes, catalog);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 pb-28">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <section className="rounded-3xl bg-gradient-to-br from-[#1f2540] to-[#4e5b92] p-8 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
          <span>
            {tenant.profile.city}, {tenant.profile.state} • {tenant.profile.hours}
          </span>
          <span className="rounded-full bg-white/15 px-3 py-1 font-medium">
            SEO/GEO/AEO Score: {audit.score}/100
          </span>
        </div>
        <h1 className="mt-4 text-3xl md:text-5xl font-bold">{tenant.name}</h1>
        <p className="mt-3 max-w-2xl text-slate-200 text-lg">
          {tenant.brandConfig.tagline}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {tenant.featureFlags.ordering_enabled && (
            <Link
              href={`/${tenant.slug}/order`}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-600"
            >
              <ShoppingBag className="h-4 w-4" /> Order Direct
            </Link>
          )}
          <a
            href={`tel:${tenant.profile.phone.replace(/\s+/g, "")}`}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-3 text-sm font-semibold hover:bg-white/25"
          >
            <Phone className="h-4 w-4" /> Call Now
          </a>
          <Link
            href={`/${tenant.slug}/llms.txt`}
            className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-4 py-3 text-xs font-mono hover:bg-white/10"
          >
            /llms.txt
          </Link>
        </div>
      </section>

      <section className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-slate-900">About</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{tenant.profile.about}</p>
          {tenant.profile.fssaiOrRegNo && (
            <p className="mt-3 text-xs text-slate-500">
              FSSAI / Reg: {tenant.profile.fssaiOrRegNo}
            </p>
          )}
        </div>
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-slate-900">Outlets</h2>
          <div className="mt-3 space-y-3">
            {nodes.map((n) => (
              <div key={n.id} className="flex items-start gap-2 text-sm">
                <MapPin className="mt-0.5 h-4 w-4 text-teal-600 shrink-0" />
                <div>
                  <div className="font-medium text-slate-900">{n.name}</div>
                  <div className="text-xs text-slate-500">
                    {n.address} • Delivery radius: {n.deliveryRadiusKm} km
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {catalog.length > 0 && (
        <section className="mt-8 card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Popular Menu</h2>
            <Link
              href={`/${tenant.slug}/order`}
              className="text-sm font-semibold text-brand-600 hover:underline"
            >
              View full menu & order →
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.slice(0, 6).map((item) => (
              <div key={item.id} className="rounded-xl bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 text-sm">{item.name}</span>
                  <span className="font-bold text-slate-900 text-sm">₹{item.priceInr}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{item.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sticky mobile WhatsApp + Call CTAs (WEB-01) */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex gap-2 rounded-2xl bg-slate-900/95 p-2 shadow-xl backdrop-blur">
        <a
          href={`https://wa.me/${tenant.profile.whatsappNumber.replace(/\D/g, "")}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white"
        >
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </a>
        <a
          href={`tel:${tenant.profile.phone.replace(/\s+/g, "")}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white"
        >
          <Phone className="h-4 w-4" /> Call
        </a>
      </div>
    </main>
  );
}
