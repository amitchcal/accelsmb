import Link from "next/link";
import { getStore } from "@/lib/db/store";

export const dynamic = "force-dynamic";

export default function AdminTenantsPage() {
  const store = getStore();
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Link href="/admin/dashboard" className="text-xs font-medium text-brand-600 hover:underline">
        ← Command Center
      </Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Tenants & Feature Flags</h1>
      <p className="text-sm text-slate-600">
        Config-driven multi-tenant registry (ADM-01, ADM-02, DFY-02). Add new tenants via <code>POST /api/tenants</code>.
      </p>

      <div className="mt-6 space-y-4">
        {store.tenants.map((t) => (
          <div key={t.id} className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{t.name}</h2>
                <p className="text-xs text-slate-500 font-mono">
                  id={t.id} • slug={t.slug} • vertical={t.vertical} • domain={t.customDomain ?? "none"}
                </p>
              </div>
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
                ₹{t.monthlyRetainerInr.toLocaleString("en-IN")}/mo
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              {Object.entries(t.featureFlags)
                .filter(([, v]) => typeof v === "boolean")
                .map(([k, v]) => (
                  <span
                    key={k}
                    className={`rounded-full px-2.5 py-1 font-medium ${
                      v ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {k}: {String(v)}
                  </span>
                ))}
            </div>

            <div className="mt-4 text-xs text-slate-600">
              Delegated Manager Flags:{" "}
              <code>{JSON.stringify(t.featureFlags.delegated_permissions)}</code>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
