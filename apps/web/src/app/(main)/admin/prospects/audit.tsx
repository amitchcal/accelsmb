"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AUDIT_QUESTIONS, FIGURES, auditPoints, auditScore, rupeesToPaise, translate, type Prospect, type ProspectAudit } from "@accelsmb/core";
import { Field, Note, api, useAction } from "@/components/client";
import { readFigures } from "@/components/tools/growth";

/** The first step with a new business: how it looks today and where it can go (GET-05). */
export function ProspectAuditPanel({ prospect: p }: { prospect: Prospect }) {
  const [list, setList] = useState<ProspectAudit[] | null>(null), { busy, note, run } = useAction(), last = list?.[0]?.answers;
  const load = useCallback(async () => setList(await api.prospectAudits(p.id)), [p.id]);
  useEffect(() => { load().catch(() => setList([])); }, [load]);
  if (!list) return <p className="text-muted">Loading</p>;
  const v = (f: FormData, k: string) => String(f.get(k) ?? "").trim(), number = (f: FormData, k: string) => (v(f, k) === "" ? null : Number(v(f, k)));
  return (
    <div className="grid gap-5 border-t border-line pt-4 md:col-span-3">
      {list.length > 0 && <ul className="grid gap-2">{list.map((a) => { const score = auditScore(auditPoints(a.answers, a.siteScore)); return <li key={a.id} className="flex flex-wrap items-center gap-3"><span>{new Date(a.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}: <strong>{score === null ? "nothing checked" : `${score} of 100`}</strong>{a.siteProblem && ", website did not open"}</span><a href={`/audit/${a.token}`} target="_blank" rel="noreferrer" className="btn-quiet">Open report</a><button type="button" className="btn-quiet" onClick={() => void run(() => navigator.clipboard.writeText(`${location.origin}/audit/${a.token}`), "Link copied. It opens for 60 days.")}>Copy link</button></li>; })}</ul>}
      {!p.tenantId && list.length > 0 && <Link href={`/admin/tenants/new?prospect=${p.id}`} className="btn-main justify-self-start">Make this business a client</Link>}
      <form key={list.length} className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(async () => { await api.auditProspect(p.id, { website: v(f, "website"), answers: Object.fromEntries(AUDIT_QUESTIONS.map((q) => [q, v(f, q) === "" ? null : v(f, q) === "yes"])), googleRating: number(f, "googleRating"), googleReviews: number(f, "googleReviews"), averageOrderPaise: number(f, "average") === null ? null : rupeesToPaise(number(f, "average")!), figures: readFigures(f, "b_"), targets: readFigures(f, "g_"), note: v(f, "note") }); await load(); }, "Audit saved. Open the report to show the owner."); }}>
        <h3 className="text-lg font-bold sm:col-span-2">{list.length ? "Audit again" : "New audit"}</h3><p className="text-muted sm:col-span-2">Fill in what you have seen or what the owner told you. Leave the rest as &quot;Not checked&quot;: it does not count for or against. The website is opened and checked when you save.</p>
        <Field label="Website" hint="Leave empty if there is none.">{(x) => <input {...x} name="website" defaultValue={last?.website ?? p.website ?? ""} placeholder="example.in" autoCapitalize="none" spellCheck={false} />}</Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Google rating">{(x) => <input {...x} name="googleRating" type="number" min={1} max={5} step="0.1" defaultValue={last?.googleRating ?? ""} />}</Field><Field label="Number of ratings">{(x) => <input {...x} name="googleReviews" type="number" min={0} defaultValue={last?.googleReviews ?? ""} />}</Field></div>
        {AUDIT_QUESTIONS.map((q) => <Field key={q} label={translate("en", `au_${q}`)}>{(x) => <select {...x} name={q} defaultValue={last?.answers[q] === true ? "yes" : last?.answers[q] === false ? "no" : ""}><option value="">Not checked</option><option value="yes">Yes</option><option value="no">No</option></select>}</Field>)}
        <h4 className="font-bold sm:col-span-2">The owner&apos;s month today, and the target you agree on</h4><p className="text-muted sm:col-span-2">If the business becomes a client, these become its &quot;before&quot; figures. A target is not a guarantee.</p>
        {FIGURES.map((k) => <fieldset key={k} className="grid grid-cols-2 gap-3 sm:col-span-2"><legend className="mb-1 font-semibold">{translate("en", `fig_${k}`)}{k === "salesPaise" && " (₹)"}</legend>{([["b_", "Today", last?.figures], ["g_", "Target", last?.targets]] as const).map(([pre, l, old]) => <Field key={pre} label={l}>{(x) => <input {...x} name={`${pre}${k}`} type="number" min={0} step={k === "salesPaise" ? "0.01" : "1"} defaultValue={old?.[k] === undefined ? "" : k === "salesPaise" ? old[k]! / 100 : old[k]} />}</Field>)}</fieldset>)}
        <Field label="Average sale (₹)" hint="Used only to show what missed calls may cost, at most.">{(x) => <input {...x} name="average" type="number" min={0} step="0.01" defaultValue={last?.averageOrderPaise ? last.averageOrderPaise / 100 : ""} />}</Field><Field label="Next step, shown on the report">{(x) => <input {...x} name="note" maxLength={1000} defaultValue={last?.note} />}</Field>
        <div className="sm:col-span-2"><button className="btn-main" disabled={busy}>{busy ? "Checking the website" : "Save the audit"}</button><Note note={note} /></div></form>
    </div>
  );
}
