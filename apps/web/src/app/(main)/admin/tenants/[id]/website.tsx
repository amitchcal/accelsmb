"use client";
import { useState } from "react";
import { textOn, when, type Audit, type Brand, type Faq, type MediaItem } from "@accelsmb/core";
import { Field, Note, api, useAction } from "@/components/client";

const readFile = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => no(r.error); r.readAsDataURL(f); });

export function WebsiteForm({ id, brand, media, url, live }: { id: string; brand: Brand; media: MediaItem[]; url: string; live: boolean }) {
  const { busy, note, run } = useAction(), photos = useAction();
  const [color, setColor] = useState(brand.color);
  return (
    <div className="panel grid gap-6 p-5">
      <div><h2 className="text-xl font-bold">Website</h2>{live ? <a href={url} target="_blank" rel="noreferrer" className="break-all font-semibold text-brand underline">{url}</a> : <p className="text-muted">Switch on the Website module in Settings to open it.</p>}</div>
      <form className="grid items-start gap-5 sm:grid-cols-[1fr_auto]" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(() => api.saveBrand(id, { color, tagline: f.get("tagline") })); }}>
        <Field label="Tagline" hint="One short line under the name.">{(p) => <input {...p} name="tagline" maxLength={120} defaultValue={brand.tagline} />}</Field>
        <Field label="Shop colour">{(p) => <span className="flex items-center gap-3"><input id={p.id} type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-11 w-16 cursor-pointer rounded border border-line" /><span className="rounded-lg px-4 py-2 font-bold" style={{ background: color, color: textOn(color) }}>Sample</span></span>}</Field>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2"><button className="btn-main" disabled={busy}>Save look</button><Note note={note} /></div>
      </form>
      <div><h3 className="font-semibold">Photos</h3>
        {media.length > 0 && <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{media.map((m) => (
          <li key={m.id} className="grid content-start gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed when uploaded */}
            <img src={`/api/v1/media/${m.id}`} alt={m.alt} width={m.width} height={m.height} className="aspect-[4/3] w-full rounded-lg object-cover" /><p className="text-sm">{m.kind === "hero" ? "Main photo: " : ""}{m.alt}</p>
            <button type="button" className="btn-quiet" disabled={photos.busy} aria-label={`Remove photo: ${m.alt}`} onClick={() => { if (confirm("Remove this photo from the website?")) void photos.run(() => api.removeMedia(id, m.id), "Removed"); }}>Remove</button></li>))}</ul>}
        <form className="mt-4 grid gap-4 sm:grid-cols-3" onSubmit={async (e) => {
          e.preventDefault(); const form = e.currentTarget, f = new FormData(form);
          if (await photos.run(async () => api.addMedia(id, { kind: f.get("kind"), alt: f.get("alt"), data: await readFile(f.get("file") as File) }), "Photo added")) form.reset();
        }}>
          <Field label="Add a photo" hint="JPG, PNG or WebP under 8 MB.">{(p) => <input {...p} name="file" type="file" accept="image/jpeg,image/png,image/webp" required />}</Field>
          <Field label="What it shows" hint="Read out to blind visitors and search engines.">{(p) => <input {...p} name="alt" required minLength={2} maxLength={160} />}</Field>
          <Field label="Where">{(p) => <select {...p} name="kind"><option value="gallery">Photo strip</option><option value="hero">Main photo at the top</option></select>}</Field>
          <div className="flex flex-wrap items-center gap-4 sm:col-span-3"><button className="btn-main" disabled={photos.busy}>Add photo</button><Note note={photos.note} /></div>
        </form></div>
    </div>
  );
}

export function FaqForm({ id, faqs }: { id: string; faqs: Faq[] }) {
  const { busy, note, run } = useAction();
  const [rows, setRows] = useState(() => faqs.map((f, key) => ({ ...f, key })));
  const set = (key: number, v: Partial<Faq>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...v } : r)));
  return (
    <form className="panel grid gap-5 p-5" onSubmit={(e) => { e.preventDefault(); void run(() => api.saveFaqs(id, rows.map(({ question, answer }) => ({ question, answer })))); }}>
      <div><h2 className="text-xl font-bold">Questions customers ask</h2><p className="text-muted">Shown on the website and used by the chatbot. Add at least three, worded the way a customer would ask.</p></div>
      {rows.map((r, i) => (
        <div key={r.key} className="grid gap-3 border-b border-line pb-5">
          <Field label={`Question ${i + 1}`}>{(p) => <input {...p} value={r.question} required minLength={3} maxLength={200} onChange={(e) => set(r.key, { question: e.target.value })} />}</Field>
          <Field label="Answer">{(p) => <textarea {...p} rows={2} value={r.answer} required maxLength={1000} onChange={(e) => set(r.key, { answer: e.target.value })} />}</Field>
          <button type="button" className="btn-quiet justify-self-start" aria-label={`Remove question ${i + 1}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>Remove</button>
        </div>))}
      <div className="flex flex-wrap items-center gap-3"><button className="btn-main" disabled={busy}>Save questions</button><button type="button" className="btn-quiet" disabled={rows.length >= 40} onClick={() => setRows([...rows, { question: "", answer: "", key: Math.max(-1, ...rows.map((r) => r.key)) + 1 }])}>Add a question</button><Note note={note} /></div>
    </form>
  );
}

const SKILLS: Record<string, string> = { "seo-audit": "Search engines (SEO)", "aeo-audit": "Direct answers (AEO)", "geo-audit": "AI assistants (GEO)" };
export function AuditPanel({ id, audits, live }: { id: string; audits: Audit[]; live: boolean }) {
  const { busy, note, run } = useAction();
  const [a, before] = audits, order = ["critical", "high", "medium", "low", "info"];
  const wrong = a?.result.findings.filter((f) => f.status === "fail" || f.status === "warn").sort((x, y) => order.indexOf(x.severity) - order.indexOf(y.severity)) ?? [];
  return (
    <div className="panel grid gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Website audit</h2><p className="text-muted">{a ? `Checked ${when(a.createdAt, "en")}, ${a.result.pages} pages` : "Checks how easily search engines and AI assistants can read this website."}</p></div>
        <button type="button" className="btn-main" disabled={busy || !live} onClick={() => void run(() => api.runAudit(id), "Audit finished")}>{busy ? "Checking…" : a ? "Check again" : "Check now"}</button></div>
      <Note note={note} />
      {a && <>
        <dl className="grid gap-4 sm:grid-cols-3">{a.result.scores.map((s) => { const old = before?.result.scores.find((x) => x.skill === s.skill)?.score; return <div key={s.skill}><dt className="text-muted">{SKILLS[s.skill] ?? s.skill}</dt><dd><span className="text-3xl font-bold tabular-nums">{s.score ?? "–"}</span> / 100{old != null && old !== s.score && <span className="text-muted">, was {old}</span>}</dd></div>; })}</dl>
        <p className="text-muted">{a.result.assessed} of {a.result.total} checks could be done automatically, so these are partial scores. They describe how the page is built. They do not predict a position on Google.</p>
        {wrong.length ? <ul className="divide-y divide-line">{wrong.map((f) => <li key={f.id} className="py-3"><p className="font-semibold">{f.title}</p><p>{f.detail}</p><p className="text-sm text-muted">{f.severity[0]!.toUpperCase() + f.severity.slice(1)}, {f.id}</p></li>)}</ul> : <p className="font-semibold text-brand">Every check that ran has passed.</p>}
        <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold">Checks not done automatically</summary><ul className="list-disc pl-5">{a.result.findings.filter((f) => f.status === "not_assessed").map((f) => <li key={f.id}>{f.title}</li>)}</ul></details></>}
    </div>
  );
}

export function VoiceScript({ script }: { script: string }) {
  const { note, run } = useAction();
  return (
    <div className="panel grid gap-3 p-5"><h2 className="text-xl font-bold">AI voice instructions</h2><p className="text-muted">Paste this into the client&apos;s Bolna agent. Copy it again after changing prices, hours or questions.</p>
      <textarea readOnly rows={8} className="field" aria-label="Instructions for the voice agent" value={script} />
      <div className="flex flex-wrap items-center gap-4"><button type="button" className="btn-quiet" onClick={() => void run(() => navigator.clipboard.writeText(script), "Copied")}>Copy instructions</button><Note note={note} /></div></div>
  );
}
