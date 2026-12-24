import Link from "next/link";
import { formatPaise } from "@accelsmb/core";
import { economics } from "@/server/insights";
import { requirePage } from "@/server/page";
export const metadata = { title: "Costs" };
export default async function EconomicsPage() {
  const rows = await economics(await requirePage("admin", "tenants.manage")), sum = (k: "retainerPaise" | "costPaise" | "marginPaise") => rows.reduce((n, r) => n + r[k], 0), n = "p-3 text-right tabular-nums";
  return (
    <div className="grid gap-5"><div><h1 className="text-3xl font-bold">Costs this month</h1><p className="max-w-prose text-muted">What each client pays you, against what its AI, WhatsApp messages and calls have cost so far. These are estimates from our own counters. The bills from Google, Meta and Bolna are the final word.</p></div>
      <div className="panel overflow-x-auto"><table className="w-full min-w-[48rem]"><thead><tr className="border-b border-line">{["Client", "Monthly fee", "AI", "WhatsApp", "Calls", "Total cost", "Left for you"].map((h, i) => <th key={h} scope="col" className={`p-3 ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id} className="border-b border-line"><th scope="row" className="p-3 text-left"><Link href={`/admin/tenants/${r.id}`} className="underline underline-offset-4">{r.name}</Link></th><td className={n}>{r.retainerPaise ? formatPaise(r.retainerPaise) : "Not set"}</td><td className={n}>{formatPaise(r.aiPaise)}<span className="block text-sm text-muted">{r.tokens.toLocaleString("en-IN")} tokens</span></td><td className={n}>{formatPaise(r.whatsappPaise)}<span className="block text-sm text-muted">{r.messages} messages</span></td><td className={n}>{formatPaise(r.voicePaise)}<span className="block text-sm text-muted">{Math.round(r.voiceMinutes)} minutes</span></td><td className={n}>{formatPaise(r.costPaise)}</td><td className={`${n} font-bold ${r.marginPaise < 0 ? "text-bad" : ""}`}>{formatPaise(r.marginPaise)}</td></tr>)}</tbody>
        <tfoot><tr className="font-bold"><th scope="row" className="p-3 text-left">All clients</th><td className={n}>{formatPaise(sum("retainerPaise"))}</td><td colSpan={3} /><td className={n}>{formatPaise(sum("costPaise"))}</td><td className={n}>{formatPaise(sum("marginPaise"))}</td></tr></tfoot></table></div></div>
  );
}
