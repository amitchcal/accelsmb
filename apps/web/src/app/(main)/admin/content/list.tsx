"use client";
import Link from "next/link";
import { useState } from "react";
import { dayText, translate, type ContentRow } from "@accelsmb/core";
import { STATUS_TONE } from "@/components/tools/content";
import { Tag } from "@/components/tools/kit";
const VIEWS = { all: ["Everything open", () => true], late: ["Late", (r) => r.late], waiting: ["Waiting for the client", (r) => r.status === "waiting"], todo: ["For us to finish", (r) => ["idea", "draft", "declined"].includes(r.status)], ready: ["Ready to post", (r) => r.status === "approved"] } as const satisfies Record<string, [string, (r: ContentRow) => boolean]>;
type View = keyof typeof VIEWS;
/** What is late, waiting or ready across every client (ORG-03). */
export function AllContent({ rows }: { rows: ContentRow[] }) {
  const [view, setView] = useState<View>("all"), shown = rows.filter(VIEWS[view][1]), t = (k: Parameters<typeof translate>[1]) => translate("en", k);
  return (
    <div className="grid gap-5"><h1 className="text-3xl font-bold">Content for every client</h1>
      <div className="flex flex-wrap gap-2">{(Object.keys(VIEWS) as View[]).map((v) => <button key={v} type="button" aria-pressed={v === view} className={v === view ? "btn-main" : "btn-quiet"} onClick={() => setView(v)}>{VIEWS[v][0]} ({rows.filter(VIEWS[v][1]).length})</button>)}</div>
      {shown.length === 0 && <p className="panel p-6">{rows.length ? "Nothing here." : "Nothing is planned. Turn on the content calendar in a client's settings, then plan posts from that client's Content page."}</p>}
      {shown.length > 0 && <ul className="panel divide-y divide-line">{shown.map((r) => (
        <li key={r.id} className="grid gap-1 p-4 sm:grid-cols-[9rem_1fr_auto] sm:items-center sm:gap-4"><span className={r.late ? "font-semibold text-bad" : "font-semibold"}>{dayText(r.day, "en")}</span>
          <div><Link href={`/admin/tenants/${r.tenantId}/content`} className="text-lg font-bold underline underline-offset-4">{r.title}</Link><p className="text-muted">{r.tenantName}, {t(`ch_${r.channel}`)}, {t(`co_${r.kind}`)}</p></div>
          <span className="flex flex-wrap gap-2">{r.late && <Tag tone="bad">{t("co_late")}</Tag>}<Tag tone={STATUS_TONE[r.status]}>{t(`co_${r.status}`)}</Tag></span></li>))}</ul>}</div>
  );
}
