import { customerText, detectLocale, hasFeature, istTime, type FileKind, type Vertical } from "@accelsmb/core";
import { basketUrl, matchItems, readList } from "./basket";
import { chatBooking } from "./bookings";
import { replyNow, type Incoming } from "./chat";
import { as, tenantOf } from "./common";
import { readFile, storeFile, tidyPicture } from "./files";
import { orderNews } from "./orders";
import { asksForPoints, pointsReply } from "./rewards";
import { bot } from "./usage";
import { fetchMedia } from "./whatsapp";

const WHERE = /\b(where('?s| is)? my (order|food|delivery|parcel)|order (status|kahan|kaha|kidhar)|track (my )?order|(mera|mere) order|status of my order)\b|ऑर्डर कहाँ|ऑर्डर कहां|অর্ডার কোথায়/iu;
export const asksWhereOrder = (text: string) => WHERE.test(text);

/** Answers that come straight from the records. WhatsApp proves whose number it is; elsewhere nothing personal is said. */
export async function quickReply(tenantId: string, m: Incoming, _leadId: string | null): Promise<string | null> {
  const phone = m.channel === "whatsapp" ? m.externalId : null;
  if (phone && asksForPoints(m.text)) { const r = await pointsReply(tenantId, phone); if (r) return r; }
  if (phone && asksWhereOrder(m.text)) {
    const o = await orderNews(tenantId, phone);
    if (o) { const l = detectLocale(m.text, o.locale); return `#${o.number}: ${customerText(l, `cs_${o.status}`)}.${o.etaAt ? ` ${customerText(l, "expectedAt")} ${istTime(new Date(o.etaAt))}.` : ""}\n${o.url}`; }
  }
  return m.channel === "instagram" ? null : chatBooking(tenantId, m.channel, m.externalId, m.text, phone ? { phone, name: m.name ?? "" } : null);
}

const expects = (v: Vertical): Exclude<FileKind, "report"> => (hasFeature(v, "lists") ? "list" : hasFeature(v, "tests") ? "lab_slip" : hasFeature(v, "prescriptions") ? "prescription" : hasFeature(v, "doubts") ? "doubt" : "photo");
/** Keeps a picture sent on WhatsApp, reads it, and turns a shopping list into a basket. A person checks everything else (BOT-05). */
export async function takePicture(tenantId: string, p: { conversationId: string; leadId: string | null; mediaId: string; providerId: string }): Promise<void> {
  const media = await fetchMedia(p.mediaId), bytes = await tidyPicture(media.bytes);
  const { t, fileId } = await as(bot(tenantId), async (tx) => {
    const t = await tenantOf(tx, tenantId);
    return { t, fileId: await storeFile(tx, tenantId, { leadId: p.leadId, conversationId: p.conversationId, kind: expects(t.vertical), mime: "image/webp", bytes, providerId: p.providerId }) };
  });
  if (!fileId) return;
  const reading = await readFile(tenantId, fileId);
  if (reading) await as(bot(tenantId), (tx) => tx.query("update conversations set summary = left($3, 400) where tenant_id = $1 and id = $2", [tenantId, p.conversationId, `Picture: ${reading}`]));
  const list = reading && t.modules.ordering && expects(t.vertical) === "list" ? await as(bot(tenantId), (tx) => matchItems(tx, tenantId, readList(reading))) : null;
  await replyNow(tenantId, p.conversationId, list?.items.length
    ? `${customerText(t.locale, "finishOrder")} ${basketUrl(t, list.items, "whatsapp")}${list.unknown.length ? `\n${customerText(t.locale, "notFoundItems")} ${list.unknown.join(", ")}` : ""}`
    : customerText(t.locale, "gotPicture"));
}
