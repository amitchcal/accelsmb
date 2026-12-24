import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Building2,
  Bike,
  ShieldCheck,
  Store,
  AlertTriangle,
} from "lucide-react";
import { isInrMigrationDeadlineApproaching } from "@/adapters/channels/whatsapp";

export default function HomePage() {
  const inrAlert = isInrMigrationDeadlineApproaching();

  const surfaces = [
    {
      href: "/admin/dashboard",
      title: "Agency Command Center",
      role: "Agency Super Admin",
      desc: "Multi-tenant health, 1-click switcher, unit economics, quotas, and food-chain leaderboard across 20+ clients.",
      icon: Building2,
      badge: "RBAC: agency_admin",
    },
    {
      href: "/app",
      title: "Operator & Outlet PWA",
      role: "SMB Owner / Branch Manager",
      desc: "Live order queue state machine, 1-tap stock toggles, AI/Human inbox takeover, CRM pipeline, Review Shield & 9 PM Brief.",
      icon: Bot,
      badge: "Installable PWA",
    },
    {
      href: "/spicecraft",
      title: "Storefront & Direct Ordering",
      role: "End Customer (Food Chain Demo)",
      desc: "SEO/GEO/AEO storefront with JSON-LD, /llms.txt, Swiggy-style ordering, veg filter, geofencing & COD WA guard.",
      icon: Store,
      badge: "food_chain preset",
    },
    {
      href: "/dispatch/rider-demo-token",
      title: "In-House Rider PWA",
      role: "Delivery Rider",
      desc: "Zero-install token link with pickup/delivery status, OTP proof verification, and OSM map link (zero Google Maps load fee).",
      icon: Bike,
      badge: "Zero-install link",
    },
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      {inrAlert.urgent && (
        <div className="mb-8 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="text-sm">
            <span className="font-semibold">
              Meta WhatsApp INR Billing Deadline: {inrAlert.deadline} ({inrAlert.daysLeft} days left).
            </span>{" "}
            Migrate all Indian WABAs before Jan 1, 2027 to avoid message delivery stoppage. Keep utility templates strictly transactional.
          </div>
        </div>
      )}

      <section className="rounded-3xl bg-gradient-to-br from-[#1f2540] via-[#323b63] to-[#4e5b92] p-8 md:p-12 text-white shadow-lg">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur">
          <ShieldCheck className="h-3.5 w-3.5 text-teal-300" />
          Single-Repo Multi-Tenant Monorepo • Demo Mode Active
        </div>
        <h1 className="mt-4 text-3xl md:text-5xl font-bold tracking-tight">
          AccelSMB Operating System
        </h1>
        <p className="mt-4 max-w-2xl text-slate-200 text-base md:text-lg leading-relaxed">
          One codebase powering SEO/GEO/AEO micro-sites, 24/7 multilingual WhatsApp + Bolna AI voice agents, unified CRM, and multi-outlet Q-commerce direct ordering for Indian SMBs.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-600 transition"
          >
            Open Agency Command Center <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/spicecraft/order"
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-3 text-sm font-semibold text-white hover:bg-white/25 transition"
          >
            Try Food Chain Ordering
          </Link>
          <Link
            href="/api/health"
            className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-4 py-3 text-sm font-medium text-white/90 hover:bg-white/10 transition"
          >
            API Health JSON
          </Link>
        </div>
      </section>

      <section className="mt-10 grid gap-6 md:grid-cols-2">
        {surfaces.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.href}
              href={s.href}
              className="card group flex flex-col justify-between p-6 hover:border-brand-500/60 hover:shadow-md transition"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                    {s.badge}
                  </span>
                </div>
                <h2 className="mt-4 text-xl font-semibold text-slate-900 group-hover:text-brand-600 transition">
                  {s.title}
                </h2>
                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-teal-700">
                  {s.role}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{s.desc}</p>
              </div>
              <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600">
                Launch <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </section>

      <section className="mt-10 card p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Built-In Architecture Guardrails
        </h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="font-semibold text-slate-900">LLM Default</div>
            <div className="mt-1 text-slate-600"><code>gemini-3.5-flash-lite</code> (auto-remaps deprecated 2.5 Flash) + Longwave-compatible adapter.</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="font-semibold text-slate-900">India OTP Guard</div>
            <div className="mt-1 text-slate-600">WA Auth (₹0.115+GST) / MiniMoth (₹0.35). Firebase SMS (₹6.51) hard-blocked.</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="font-semibold text-slate-900">Bolna Voice Tier</div>
            <div className="mt-1 text-slate-600">Value tier $0.04/min all-in India (Plivo/Vobiz). 30s pulse billing; no-answer free.</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="font-semibold text-slate-900">Zero-Clone n8n</div>
            <div className="mt-1 text-slate-600">20 data-driven master workflows triggered via outbox events (`order_events`).</div>
          </div>
        </div>
      </section>
    </main>
  );
}
