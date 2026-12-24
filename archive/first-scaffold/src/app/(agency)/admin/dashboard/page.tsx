import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  ExternalLink,
  Layers,
  Store,
} from "lucide-react";
import { evaluateTenantQuota } from "@/core/metering";
import { getStore } from "@/lib/db/store";
import { runSeoGeoAeoAudit } from "@/modules/seo-geo-aeo/audit";

export const dynamic = "force-dynamic";

export default function AgencyDashboardPage() {
  const store = getStore();

  const totalRetainer = store.tenants.reduce((s, t) => s + t.monthlyRetainerInr, 0);
  const totalOrders = store.orders.length;
  const totalGmv = store.orders.reduce((s, o) => s + o.totalInr, 0);
  const openTickets = store.changeRequests.filter((c) => c.status !== "done").length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <Link href="/" className="text-xs font-medium text-brand-600 hover:underline">
            ← AccelSMB Home
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Agency Command Center
          </h1>
          <p className="text-sm text-slate-600">
            Multi-tenant health, quotas, SEO/GEO/AEO scores & 1-click switcher (DFY-01, ADM-01, ANA-03)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/tenants"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Tenants & Domains
          </Link>
          <Link
            href="/admin/economics"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50"
          >
            Unit Economics
          </Link>
          <Link
            href="/app"
            className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600"
          >
            Switch to Operator PWA
          </Link>
        </div>
      </header>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Active Tenants <Layers className="h-4 w-4 text-brand-500" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{store.tenants.length}</div>
          <div className="mt-1 text-xs text-slate-500">1 monorepo • zero forks</div>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Monthly Retainers <Coins className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            ₹{totalRetainer.toLocaleString("en-IN")}
          </div>
          <div className="mt-1 text-xs text-emerald-700">Pilot cohort MRR</div>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Direct GMV Today <Store className="h-4 w-4 text-brand-500" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            ₹{totalGmv.toLocaleString("en-IN")}
          </div>
          <div className="mt-1 text-xs text-slate-500">{totalOrders} direct orders</div>
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            Change Requests <Activity className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">{openTickets}</div>
          <div className="mt-1 text-xs text-slate-500">Open client tickets</div>
        </div>
      </section>

      <section className="mt-8 card overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Tenant Health Matrix</h2>
          <span className="text-xs text-slate-500">Target scale: 20+ clients on 1 DB cluster</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-3">Tenant / Vertical</th>
                <th className="px-6 py-3">Custom Domain</th>
                <th className="px-6 py-3">WA API</th>
                <th className="px-6 py-3">Quota Burn</th>
                <th className="px-6 py-3">SEO/GEO/AEO</th>
                <th className="px-6 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {store.tenants.map((t) => {
                const entries = store.usageLedger.filter((u) => u.tenantId === t.id);
                const quota = evaluateTenantQuota(entries, t.monthlyRetainerInr);
                const nodes = store.nodes.filter((n) => n.tenantId === t.id);
                const catalog = store.catalog.filter((c) => c.tenantId === t.id);
                const audit = runSeoGeoAeoAudit(t, nodes, catalog);

                return (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{t.name}</div>
                      <div className="text-xs text-slate-500">
                        {t.vertical} • {nodes.length} outlet(s) • {t.status}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-700 font-mono text-xs">
                      {t.customDomain ?? "unmapped"}
                    </td>
                    <td className="px-6 py-4">
                      {t.health.waApi === "ok" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> OK
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                          <AlertCircle className="h-3.5 w-3.5" /> Check INR
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-medium ${
                            quota.alertLevel === "hard_limit_100"
                              ? "text-red-600"
                              : quota.alertLevel === "soft_limit_80"
                              ? "text-amber-600"
                              : "text-slate-700"
                          }`}
                        >
                          ₹{quota.spendInr.toLocaleString("en-IN")} ({quota.utilizationPct}%)
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                        {audit.score}/100
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/${t.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
                        >
                          Site <ExternalLink className="h-3 w-3" />
                        </Link>
                        <Link
                          href="/app"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                        >
                          App <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="card p-6">
          <h3 className="font-semibold text-slate-900">Outlet Leaderboard (FC-11)</h3>
          <div className="mt-4 space-y-3">
            {store.nodes
              .filter((n) => n.tenantId === "tenant-spicecraft")
              .map((n) => {
                const nodeOrders = store.orders.filter((o) => o.nodeId === n.id);
                const rev = nodeOrders.reduce((s, o) => s + o.totalInr, 0);
                return (
                  <div
                    key={n.id}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="font-medium text-slate-900">{n.name}</div>
                      <div className="text-xs text-slate-500">
                        Code: {n.code} • Radius: {n.deliveryRadiusKm} km
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-slate-900">
                        ₹{rev.toLocaleString("en-IN")}
                      </div>
                      <div className="text-xs text-slate-500">{nodeOrders.length} orders</div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>

        <div className="card p-6">
          <h3 className="font-semibold text-slate-900">Pending Change Requests (DFY-04)</h3>
          <div className="mt-4 space-y-3">
            {store.changeRequests.map((c) => (
              <div key={c.id} className="rounded-xl border border-slate-200 p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-900">{c.requestedBy}</span>
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                    {c.status}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">{c.message}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
