import Link from "next/link";
import { evaluateTenantQuota, UNIT_RATES_INR } from "@/core/metering";
import { getStore } from "@/lib/db/store";

export const dynamic = "force-dynamic";

export default function AdminEconomicsPage() {
  const store = getStore();
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Link href="/admin/dashboard" className="text-xs font-medium text-brand-600 hover:underline">
        ← Command Center
      </Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">
        Unit Economics & Usage Ledger (ANA-03)
      </h1>
      <p className="text-sm text-slate-600">
        Client variable usage vs agency retainer (Dec 24, 2026 India rate card, incl. 18% GST where applicable).
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {store.tenants.map((t) => {
          const entries = store.usageLedger.filter((u) => u.tenantId === t.id);
          const q = evaluateTenantQuota(entries, t.monthlyRetainerInr);
          return (
            <div key={t.id} className="card p-6">
              <h2 className="font-semibold text-slate-900">{t.name}</h2>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-xs text-slate-500">Client Variable Burn</div>
                  <div className="mt-1 text-lg font-bold">₹{q.spendInr.toLocaleString("en-IN")}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-xs text-slate-500">Agency Margin</div>
                  <div className="mt-1 text-lg font-bold text-emerald-700">
                    {q.grossMarginPct}%
                  </div>
                </div>
              </div>
              <div className="mt-3 text-xs text-slate-500">
                Quota Utilization: {q.utilizationPct}% of ₹{q.budgetInr.toLocaleString("en-IN")} ({q.alertLevel})
              </div>
            </div>
          );
        })}
      </div>

      <section className="mt-8 card overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 font-semibold text-slate-900">
          Published India Unit Rate Card (Reference)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3">Metric</th>
                <th className="px-6 py-3">Rate ex-GST (₹)</th>
                <th className="px-6 py-3">Rate incl. GST (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono text-xs">
              {Object.entries(UNIT_RATES_INR).map(([k, v]) => (
                <tr key={k}>
                  <td className="px-6 py-2.5 font-sans font-medium text-slate-900">{k}</td>
                  <td className="px-6 py-2.5">{v.exGst.toFixed(6)}</td>
                  <td className="px-6 py-2.5">{v.inclGst.toFixed(6)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
