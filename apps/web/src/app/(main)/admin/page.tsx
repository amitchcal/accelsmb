import Link from "next/link";
import { VERTICAL_PRESETS, formatPaise, type TenantHealth } from "@accelsmb/core";
import { requirePage } from "@/server/page";
import { health } from "@/server/services";

export const metadata = { title: "Clients" };
const WA = { connected: "Connected", not_connected: "Not connected", error: "Error" };

/** What the agency should act on, most urgent first. */
function problems(t: TenantHealth): { urgent: boolean; text: string }[] {
  if (t.status === "suspended") return [];
  return [
    t.whatsapp === "error" && { urgent: true, text: "WhatsApp error" },
    t.failedWebhooks24h > 0 && { urgent: true, text: `${t.failedWebhooks24h} failed message ${t.failedWebhooks24h === 1 ? "event" : "events"} in 24 h` },
    t.quotaLevel === "hard" && { urgent: true, text: "Budget used up" },
    t.quotaLevel === "soft" && { urgent: false, text: "Budget above 80%" },
    t.whatsapp === "not_connected" && { urgent: false, text: "WhatsApp not connected" },
  ].filter((x) => x !== false);
}
const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(iso)) : "None yet");

export default async function Dashboard() {
  const rows = (await health(await requirePage("admin"))).map((t) => ({ t, p: problems(t) }));
  const weight = (r: (typeof rows)[number]) => r.p.reduce((n, x) => n + (x.urgent ? 10 : 1), 0);
  rows.sort((a, b) => weight(b) - weight(a));
  const attention = rows.filter((r) => r.p.length).length;
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-bold">Clients</h1><p className="text-muted">{rows.length} in total, {attention} {attention === 1 ? "needs" : "need"} attention, {rows.reduce((n, r) => n + r.t.leadsToday, 0)} new leads today</p></div>
        <Link href="/admin/tenants/new" className="btn-main">Add client</Link>
      </div>
      {rows.length === 0 && <p className="panel p-6">No clients yet. Add your first one to begin.</p>}
      <ul className="grid gap-3">
        {rows.map(({ t, p }) => (
          <li key={t.id} className="panel relative grid grid-cols-2 gap-4 p-4 hover:border-brand md:grid-cols-[1.5fr_1fr_.8fr_1.2fr] md:items-center md:gap-6" data-testid={`client-${t.slug}`}>
            <div className="col-span-2 md:col-span-1">
              <h2 className="text-lg font-bold leading-tight"><Link href={`/admin/tenants/${t.id}`} className="after:absolute after:inset-0 after:rounded-xl">{t.name}</Link></h2>
              <p className="text-sm text-muted">{VERTICAL_PRESETS[t.vertical].label} · {t.status}</p>
              {p.length > 0 && <ul className="mt-2 flex flex-wrap gap-1.5">{p.map((x) => <li key={x.text} className={`rounded-md px-2 py-0.5 text-sm font-semibold ${x.urgent ? "bg-bad-tint text-bad" : "bg-gold-tint text-gold-ink"}`}>{x.text}</li>)}</ul>}
            </div>
            <dl><dt className="text-sm text-muted">WhatsApp</dt><dd className="font-semibold">{WA[t.whatsapp]}</dd><dt className="mt-1 text-sm text-muted">Last event</dt><dd className="text-sm">{when(t.lastWebhookAt)}</dd></dl>
            <dl><dt className="text-sm text-muted">Leads today</dt><dd className="text-2xl font-bold tabular-nums leading-tight">{t.leadsToday}</dd><dd className="text-sm text-muted">{t.leads7d} in 7 days</dd></dl>
            <div className="col-span-2 md:col-span-1">
              <div className="flex justify-between text-sm"><span className="text-muted">Budget this month</span><b className="tabular-nums">{t.quotaPercent}%</b></div>
              <div className="my-1 h-2 overflow-hidden rounded-full bg-tint" aria-hidden><div className={`h-full rounded-full ${t.quotaLevel === "hard" ? "bg-bad" : t.quotaLevel === "soft" ? "bg-gold" : "bg-brand"}`} style={{ width: `${Math.min(100, t.quotaPercent)}%` }} /></div>
              <p className="text-sm tabular-nums">{formatPaise(t.spentPaise)} of {formatPaise(t.budgetPaise)}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
