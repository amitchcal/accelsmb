"use client";
import { MessageCircle, MessagesSquare, Phone, ShoppingBag, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, createApi, customerText, type CustomerKey, type Locale, type VisitorChat } from "@accelsmb/core";
const api = createApi({ baseUrl: "" });

/** This browser's own random key to its chat. Works on plain http too, for trying the site from a phone. */
function visitorKey(siteId: string): string {
  const slot = `chat-${siteId}`;
  let key: string | null = null;
  try { key = localStorage.getItem(slot); } catch { /* private browsing: the chat lasts until the page closes */ }
  if (!key) { key = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join(""); try { localStorage.setItem(slot, key); } catch { /* as above */ } }
  return key;
}

/** On a phone: Call, WhatsApp and Chat always within reach of the thumb. On a computer: the chat button. */
export function Dock({ order, siteId, name, locale, chat, phone, whatsapp, privacy }: { order: string; siteId: string; name: string; locale: Locale; chat: boolean; phone: string; whatsapp: string; privacy: string }) {
  const t = (k: CustomerKey) => customerText(locale, k);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const item = "flex min-h-14 flex-1 items-center justify-center gap-2 font-semibold";
  return (
    <>
      {open && <ChatPanel siteId={siteId} name={name} t={t} privacy={privacy} close={() => { setOpen(false); button.current?.focus(); }} />}
      <div className="on-shop fixed inset-x-0 bottom-0 z-10 flex border-t border-white/30 pb-[env(safe-area-inset-bottom)] md:inset-x-auto md:bottom-6 md:right-6 md:rounded-xl md:border-2 md:border-white md:pb-0">
        {phone && <a href={`tel:${phone}`} className={`${item} md:hidden`}><Phone size={20} aria-hidden />{t("call")}</a>}
        {order && <Link href={order} className={`${item} md:hidden`}><ShoppingBag size={20} aria-hidden />{t("orderOnline")}</Link>}
        {!order && whatsapp && <a href={whatsapp} className={`${item} md:hidden`}><MessageCircle size={20} aria-hidden />{t("whatsapp")}</a>}
        {chat && <button ref={button} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={`${item} md:px-5`}><MessagesSquare size={20} aria-hidden /><span className="truncate">{t("chat")}</span></button>}
      </div>
    </>
  );
}

function ChatPanel({ siteId, name, t, privacy, close }: { siteId: string; name: string; t: (k: CustomerKey) => string; privacy: string; close: () => void }) {
  const [key] = useState(() => visitorKey(siteId));
  const [data, setData] = useState<VisitorChat | null>(null), [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState<CustomerKey | null>(null), [thanked, setThanked] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null), end = useRef<HTMLDivElement>(null), turn = useRef(0);
  const attempt = useCallback(async (work: () => Promise<VisitorChat>) => {
    const mine = ++turn.current; // an older answer must never replace a newer one
    const next = await work();
    if (mine === turn.current) setData(next);
  }, []);
  useEffect(() => { dialog.current?.showModal(); void attempt(() => api.siteChat(siteId, key)).catch(() => {}); }, [attempt, siteId, key]);
  const waiting = data?.waiting ?? false, count = data?.messages.length ?? 0;
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden && !busy) void attempt(() => api.siteChat(siteId, key)).catch(() => {}); }, waiting ? 1500 : 6000);
    return () => clearInterval(timer);
  }, [attempt, busy, key, siteId, waiting]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [count, waiting]);
  const act = async (work: () => Promise<VisitorChat>): Promise<boolean> => {
    setBusy(true); setError(null);
    try { await attempt(work); return true; } catch (e) { setError(e instanceof ApiError && e.code === "rate_limited" ? "tooMany" : "failed"); return false; } finally { setBusy(false); }
  };
  return (
    <dialog ref={dialog} onClose={close} aria-label={t("chat")} className="fixed inset-0 z-30 m-0 h-dvh max-h-none w-full max-w-none bg-white backdrop:bg-ink/40 open:flex open:flex-col md:inset-auto md:bottom-6 md:right-6 md:h-[min(42rem,calc(100dvh-3rem))] md:w-[26rem] md:rounded-2xl">
      <div className="on-shop flex items-center justify-between gap-3 py-2 pl-4 pr-2 pt-[max(.5rem,env(safe-area-inset-top))]"><h2 className="sign-type truncate text-2xl">{name}</h2><button type="button" onClick={() => dialog.current?.close()} aria-label={t("close")} className="grid size-11 shrink-0 place-items-center"><X aria-hidden /></button></div>
      <div className="flex-1 overflow-y-auto overscroll-contain p-4" aria-live="polite">
        <p className="mb-4 text-muted">{t("chatHello")} <a href={privacy} className="underline">{t("privacy")}</a></p>
        <ul className="grid gap-2">{data?.messages.map((m) => <li key={m.id} className={`max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2 ${m.author === "customer" ? "on-shop justify-self-end rounded-br-sm" : "justify-self-start rounded-bl-sm bg-bg"}`}>{m.body}</li>)}</ul>
        {waiting && <p className="mt-2 text-muted">{t("typing")}…</p>}
        {data && count > 0 && !data.hasPhone && !waiting && <form className="mt-5 grid gap-3 border-t border-line pt-4" onSubmit={async (e) => {
          e.preventDefault(); const f = new FormData(e.currentTarget);
          if (await act(() => api.siteContact(siteId, { visitor: key, name: f.get("name"), phone: f.get("phone"), consent: f.get("consent") === "on" }))) setThanked(true);
        }}>
          <p className="font-semibold">{t("leavePhone")}</p>
          <input name="name" className="field" autoComplete="name" maxLength={80} aria-label={t("yourName")} placeholder={t("yourName")} />
          <input name="phone" className="field" type="tel" autoComplete="tel" required aria-label={t("yourPhone")} placeholder={t("yourPhone")} />
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="consent" className="size-5 shrink-0 accent-[var(--shop)]" />{t("consent")}</label>
          <button disabled={busy} className="btn border-2 border-ink">{t("send")}</button></form>}
        {thanked && <p role="status" className="mt-3 font-semibold">{t("thanksPhone")}</p>}
        <div ref={end} />
      </div>
      <p role="alert" className="px-4 font-semibold text-bad empty:hidden">{error && t(error)}</p>
      <form className="flex gap-2 border-t border-line p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]" onSubmit={async (e) => { e.preventDefault(); const v = text.trim(); if (v && (await act(() => api.siteSend(siteId, key, v)))) setText(""); }}>
        <input className="field" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} autoFocus autoComplete="off" enterKeyHint="send" aria-label={t("typeMessage")} placeholder={t("typeMessage")} />
        <button disabled={busy || !text.trim()} className="btn on-shop shrink-0">{t("send")}</button></form>
    </dialog>
  );
}
