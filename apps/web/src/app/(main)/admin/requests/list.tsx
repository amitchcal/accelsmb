"use client";
import Link from "next/link";
import { useState } from "react";
import { when, type AgencyRequest } from "@accelsmb/core";
import { Note, api, useAction } from "@/components/client";
import { usePolled } from "@/app/(main)/app/inbox/list";
/** What clients have asked for, by text or voice (DFY-03). The first answer they see is the one saved here. */
export function Requests({ initial }: { initial: AgencyRequest[] }) {
  const [list, setList] = usePolled(initial, api.allRequests, 20), [done, setDone] = useState(false), shown = list.filter((r) => (r.status === "done") === done);
  return (
    <div className="grid gap-5"><h1 className="text-3xl font-bold">Requests from clients</h1>
      <div className="flex gap-2">{([false, true] as const).map((d) => <button key={String(d)} type="button" aria-pressed={done === d} className={done === d ? "btn-main" : "btn-quiet"} onClick={() => setDone(d)}>{d ? "Finished" : "To do"} ({list.filter((r) => (r.status === "done") === d).length})</button>)}</div>
      {shown.length === 0 && <p className="panel p-6">{done ? "Nothing finished yet." : "Nothing is waiting. New requests appear here by themselves."}</p>}
      <ul className="grid gap-3">{shown.map((r) => <One key={`${r.id}${r.updatedAt}`} r={r} reload={async () => setList(await api.allRequests())} />)}</ul></div>
  );
}
function One({ r, reload }: { r: AgencyRequest; reload: () => unknown }) {
  const { busy, note, run } = useAction(), [answer, setAnswer] = useState(r.answer);
  const save = async (status: AgencyRequest["status"]) => { if (await run(() => api.answerRequest(r.tenantId, r.id, { status, answer }))) void reload(); };
  return (
    <li className="panel grid gap-3 p-4"><p className="flex flex-wrap items-baseline justify-between gap-x-4"><Link href={`/admin/tenants/${r.tenantId}`} className="text-lg font-bold underline underline-offset-4">{r.tenantName}</Link><span className="text-muted">{[r.by, when(r.createdAt, "en")].filter(Boolean).join(", ")}</span></p>
      {r.body && <p className="whitespace-pre-line">{r.body}</p>}{r.hasAudio && <audio controls preload="none" className="w-full" src={`/api/v1/tenants/${r.tenantId}/requests/${r.id}/audio`} />}
      <label className="block"><span className="mb-1 block font-semibold">Your answer</span><textarea className="field" rows={2} maxLength={2000} value={answer} onChange={(e) => setAnswer(e.target.value)} /></label>
      <div className="flex flex-wrap items-center gap-3">{r.status !== "done" && <button type="button" className="btn-main" disabled={busy} onClick={() => void save("done")}>Finish</button>}<button type="button" className="btn-quiet" disabled={busy} onClick={() => void save("working")}>{r.status === "working" ? "Save answer" : r.status === "done" ? "Open again" : "Start work"}</button><Note note={note} /></div></li>
  );
}
