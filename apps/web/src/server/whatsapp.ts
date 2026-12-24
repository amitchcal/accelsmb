import { createHmac, timingSafeEqual } from "node:crypto";
import { isLocal } from "./llm";

const graph = () => (process.env.META_GRAPH_VERSION && process.env.META_WA_ACCESS_TOKEN ? { base: `https://graph.facebook.com/${process.env.META_GRAPH_VERSION}`, headers: { authorization: `Bearer ${process.env.META_WA_ACCESS_TOKEN}` } } : null);
export interface TemplateRef { name: string; language: string; params: string[] }
export type SendResult = { status: "sent"; providerId: string } | { status: "test" } | { status: "failed"; error: string; account: boolean };

/** Sends one message. Without a connection it is only recorded: as a test on your computer, as a failure on a live server. */
export async function sendWhatsApp(fromId: string | null, to: string, content: { text: string } | { template: TemplateRef }): Promise<SendResult> {
  const g = graph();
  if (!g || !fromId) return isLocal() ? { status: "test" } : { status: "failed", error: "WhatsApp is not connected", account: true };
  const body = "text" in content
    ? { type: "text", text: { body: content.text, preview_url: false } }
    : { type: "template", template: { name: content.template.name, language: { code: content.template.language }, components: [{ type: "body", parameters: content.template.params.map((text) => ({ type: "text", text })) }] } };
  try {
    const res = await fetch(`${g.base}/${fromId}/messages`, { method: "POST", headers: { ...g.headers, "content-type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to: to.slice(1), ...body }), signal: AbortSignal.timeout(10_000) });
    const r = (await res.json().catch(() => null)) as { messages?: { id: string }[]; error?: { code?: number; message?: string } } | null;
    if (res.ok && r?.messages?.[0]?.id) return { status: "sent", providerId: r.messages[0].id };
    // 190 and 10 mean the account's own access is broken, not this one message.
    return { status: "failed", error: `WhatsApp refused it (${r?.error?.code ?? res.status})`, account: res.status === 401 || [10, 190].includes(r?.error?.code ?? 0) };
  } catch { return { status: "failed", error: "WhatsApp did not answer", account: false }; }
}

/** Downloads a customer's voice note or picture. The address comes from Meta, and only Meta's own hosts are contacted. */
export async function fetchMedia(mediaId: string): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const g = graph();
  if (!g || !/^\d+$/.test(mediaId)) throw new Error("Media is not available");
  const info = (await (await fetch(`${g.base}/${mediaId}`, { headers: g.headers, signal: AbortSignal.timeout(10_000) })).json()) as { url?: string; mime_type?: string; file_size?: number };
  const url = new URL(info.url ?? "");
  if (url.protocol !== "https:" || !/(^|\.)(fbsbx\.com|facebook\.com|fbcdn\.net|whatsapp\.net)$/.test(url.hostname) || (info.file_size ?? 0) > 16_000_000) throw new Error("Unexpected media address");
  const res = await fetch(url, { headers: g.headers, signal: AbortSignal.timeout(15_000), redirect: "error" });
  if (!res.ok) throw new Error(`Media answered ${res.status}`);
  return { bytes: new Uint8Array(await res.arrayBuffer()), mimeType: (info.mime_type ?? "audio/ogg").split(";")[0]! };
}

export const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
/** Meta signs each event with the app's secret. No secret set means nothing is accepted. */
export function signatureOk(raw: string, header: string | null): boolean {
  const secret = process.env.META_APP_SECRET;
  return !!secret && !!header && same(header, `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`);
}

export interface WaEvent {
  numberId: string;
  messages: { id: string; from: string; name: string; kind: "text" | "audio" | "image" | "document" | "other"; text: string; mediaId: string | null; /** A basket sent from the WhatsApp catalogue; each id is our own item id. */ basket: { id: string; qty: number }[] }[];
  statuses: { id: string; status: "sent" | "delivered" | "read" | "failed"; error: string | null }[];
}
type Raw = { entry?: { changes?: { field?: string; value?: {
  metadata?: { phone_number_id?: string }; contacts?: { wa_id?: string; profile?: { name?: string } }[];
  messages?: { id?: string; from?: string; type?: string; text?: { body?: string }; audio?: { id?: string }; button?: { text?: string }; interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } }; image?: { id?: string; caption?: string }; document?: { id?: string; caption?: string; filename?: string }; order?: { product_items?: { product_retailer_id?: string; quantity?: number }[] } }[];
  statuses?: { id?: string; status?: string; errors?: { code?: number }[] }[];
} }[] }[] };
export function parseEvents(raw: Raw): WaEvent[] {
  return (raw.entry ?? []).flatMap((e) => e.changes ?? []).flatMap(({ field, value: v }) => {
    if (field !== "messages" || !v?.metadata?.phone_number_id) return [];
    return [{
      numberId: v.metadata.phone_number_id,
      messages: (v.messages ?? []).filter((m) => m.id && /^[1-9]\d{7,14}$/.test(m.from ?? "") && m.type !== "reaction" && m.type !== "system").map((m) => ({
        id: m.id!, from: `+${m.from}`, name: (v.contacts?.find((c) => c.wa_id === m.from)?.profile?.name ?? "").slice(0, 80),
        kind: m.type === "audio" || m.type === "image" || m.type === "document" ? m.type as "audio" | "image" | "document" : ["text", "button", "interactive"].includes(m.type ?? "") ? "text" as const : "other" as const,
        text: (m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? m.image?.caption ?? m.document?.caption ?? m.document?.filename ?? "").slice(0, 4000), mediaId: m.audio?.id ?? m.image?.id ?? m.document?.id ?? null,
        basket: (m.order?.product_items ?? []).slice(0, 40).flatMap((p) => (p.product_retailer_id && Number.isInteger(Number(p.quantity)) ? [{ id: p.product_retailer_id, qty: Math.min(50, Math.max(1, Number(p.quantity))) }] : [])),
      })),
      statuses: (v.statuses ?? []).filter((s) => s.id && ["sent", "delivered", "read", "failed"].includes(s.status ?? "")).map((s) => ({ id: s.id!, status: s.status as "sent", error: s.errors?.[0]?.code ? `WhatsApp error ${s.errors[0].code}` : null })),
    }];
  });
}
