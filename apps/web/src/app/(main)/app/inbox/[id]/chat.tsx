"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { errorKey, messageStatusKey, translate, when, type Chat, type Locale, type MessageKey } from "@accelsmb/core";
import { api } from "@/components/client";
import { usePolled } from "../list";

export function ChatView({ tenantId, initial, locale }: { tenantId: string; initial: Chat; locale: Locale }) {
  const t = (k: MessageKey) => translate(locale, k);
  const [load] = useState(() => () => api.chat(tenantId, initial.id));
  const [c, setChat] = usePolled(initial, load, 4);
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState<MessageKey | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [c.messages.length]);
  const act = async (work: () => Promise<Chat>) => { setBusy(true); setError(null); try { setChat(await work()); return true; } catch (e) { setError(errorKey(e)); return false; } finally { setBusy(false); } };
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Link href="/app/inbox" className="btn-quiet">{t("back")}</Link>
        <div className="min-w-0 flex-1"><h1 className="truncate text-2xl font-bold">{c.leadId ? <Link href={`/app/customers/${c.leadId}`} className="underline-offset-4 hover:underline">{c.name || c.phone}</Link> : t("unknownCustomer")}</h1>{c.phone && <a href={`tel:${c.phone}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline">{c.phone}</a>}</div></div>
      <div className={`panel flex flex-wrap items-center justify-between gap-3 p-4 ${c.needsHuman ? "border-gold bg-gold-tint" : ""}`}>
        <div className="min-w-0 flex-1 basis-60"><p className="font-bold">{t(c.needsHuman ? "needsYou" : c.mode === "ai" ? "aiReplying" : "youReplying")}</p>{c.summary && <p className="whitespace-pre-line">{c.summary}</p>}</div>
        <button type="button" disabled={busy} className={c.mode === "ai" ? "btn-main" : "btn-quiet"} onClick={() => void act(() => api.setChatMode(tenantId, c.id, c.mode === "ai" ? "human" : "ai"))}>{t(c.mode === "ai" ? "takeOver" : "giveBack")}</button>
      </div>
      <ul className="grid gap-2" aria-live="polite">{c.messages.map((m) => { const mine = m.author !== "customer", status = messageStatusKey(m.status); return (
        <li key={m.id} className={`max-w-[85%] ${mine ? "justify-self-end" : "justify-self-start"}`}>
          <div className={`whitespace-pre-line break-words rounded-2xl px-3.5 py-2 ${m.author === "customer" ? "rounded-bl-sm border border-line bg-panel" : m.author === "staff" ? "rounded-br-sm bg-brand text-white" : "rounded-br-sm bg-tint"}`}>{m.kind === "audio" && <strong className="block text-sm">{t("voiceNote")}</strong>}{m.fileId && <a href={`/api/v1/tenants/${tenantId}/files/${m.fileId}`} target="_blank" rel="noreferrer" className="block font-semibold underline">{t("openPicture")}</a>}{m.body || (m.kind === "audio" ? "…" : "")}</div>
          <p className={`text-sm ${m.status === "failed" ? "font-semibold text-bad" : "text-muted"} ${mine ? "text-right" : ""}`}>{[mine && (m.author === "staff" ? t("team") : m.author === "ai" ? "AI" : null), when(m.createdAt, locale), status && t(status)].filter(Boolean).join(", ")}</p>
        </li>); })}</ul>
      <div ref={end} className="scroll-mb-40" />
      <div className="sticky bottom-20 -mx-4 border-t border-line bg-bg px-4 py-3 md:bottom-0">
        <p role="alert" className="mb-2 font-semibold text-bad empty:hidden">{error && t(error)}</p>
        {c.canReply ? <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const v = text.trim(); if (v && (await act(() => api.reply(tenantId, c.id, v)))) setText(""); }}>
          <textarea className="field" rows={1} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} aria-label={t("writeReply")} placeholder={t("writeReply")} /><button className="btn-main shrink-0" disabled={busy || !text.trim()}>{t("send")}</button></form>
          : <p className="text-muted">{t("windowClosed")}</p>}
      </div>
    </div>
  );
}
