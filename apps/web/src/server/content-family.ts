import { contentAllowed, needsReader, slugText, topicsFrom, type Principal, type Topic, type contentSettingsSchema, type copyContentSchema, type readContentSchema } from "@accelsmb/core";
import type { z } from "zod";
import { as, log, staffId, tenantOf, ymd } from "./common";
import { allowed, changed, freeSlug, known, languagesOf, open, piece, readBy, settingsOf, wordsKey } from "./content";
import { HttpError, forbidden } from "./errors";

// One idea in several places and languages, the check by a reader, and what customers ask about (ORG-12, ORG-14, ORG-16).

/** Starts the same idea for another place or in another language. It is a piece of its own, with its own words and its own approval. */
export const copyContent = (who: Principal, id: string, pieceId: string, v: z.output<typeof copyContentSchema>) => as(who, async (tx) => {
  const t = await open(tx, id), was = await piece(tx, t, pieceId), web = v.channel === "website";
  if (was.status === "cancelled") throw changed();
  if (web !== (was.channel === "website")) throw new HttpError(400, "invalid", "A page cannot become a post, or a post a page. Plan a new one.");
  const kind = web ? was.kind : v.channel === "whatsapp_status" ? "story" : "post";
  allowed(t, v.channel, kind);
  if (!languagesOf(t, await settingsOf(tx, id)).includes(v.locale)) throw new HttpError(400, "invalid", "That language is not chosen for this client");
  if ((await tx.query("select 1 from content_items where tenant_id = $1 and idea_id = $2 and channel = $3 and kind = $4 and locale = $5 and status <> 'cancelled'", [id, was.ideaId, v.channel, kind, v.locale])).length) throw new HttpError(409, "already_there", "This is already planned");
  // Hashtags belong to Instagram. Everything else is a start that a person changes.
  const body = was.channel === "instagram" && v.channel !== "instagram" ? was.body.replace(/(?:\s*#[\p{L}\p{M}\p{N}_]+)+\s*$/u, "") : was.body;
  const slug = web ? await freeSlug(tx, id, kind, `${slugText(was.slug).slice(0, 60)}-${v.locale}`) : "";
  const [c] = await tx.query<{ id: string }>(`insert into content_items (tenant_id, title, kind, channel, day, notes, body, status, created_by, slug, description, author, area, locale, idea_id, photo_id, link_target) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`,
    [id, was.title, kind, v.channel, v.day ?? ymd(was.day), was.notes, body, body ? "draft" : "idea", staffId(who), slug, was.description, was.author, was.area && JSON.stringify(was.area), v.locale, was.ideaId, was.photoId, was.linkTarget]);
  await log(tx, who, id, "content.copied", { contentId: c!.id, from: pieceId });
  return { id: c!.id };
});

/** Somebody who knows the language has read exactly these words. Changing the words ends it. */
export const readContent = (who: Principal, id: string, pieceId: string, v: z.output<typeof readContentSchema>) => as(who, async (tx) => {
  const t = await open(tx, id), c = await piece(tx, t, pieceId);
  if (c.version !== v.version || ["cancelled", "published"].includes(c.status)) throw changed();
  if (!needsReader(c.locale) || !c.body.trim()) throw new HttpError(409, "not_ready", "There is nothing to check here");
  if (readBy(c)) return;
  await tx.query("update content_items set checked = $3 where tenant_id = $1 and id = $2", [id, pieceId, JSON.stringify({ name: v.name, by: who.userId, at: new Date().toISOString(), key: wordsKey(c) })]);
  await log(tx, who, id, "content.language_read", { contentId: pieceId, locale: c.locale, name: v.name });
});

/** Languages, posting by itself, and the reviewer. The reviewer can be named before content is switched on. */
export const saveSettings = (who: Principal, id: string, v: z.output<typeof contentSettingsSchema>) => as(who, async (tx) => {
  if (who.role !== "agency_admin") throw forbidden();
  const t = contentAllowed((await tenantOf(tx, id)).vertical) ? await open(tx, id) : await tenantOf(tx, id);
  if (v.reviewerId && (!v.reviewerTitle || !(await tx.query("select 1 from tenant_users where tenant_id = $1 and id = $2 and is_active and node_id is null", [id, v.reviewerId])).length)) throw new HttpError(400, "invalid", "Choose a person at the business and write their qualification");
  await tx.query("insert into content_settings (tenant_id, locales, auto_post, reviewer_id, reviewer_title) values ($1,$2,$3,$4,$5) on conflict (tenant_id) do update set locales = excluded.locales, auto_post = excluded.auto_post, reviewer_id = excluded.reviewer_id, reviewer_title = excluded.reviewer_title, updated_at = now()", [id, v.locales.filter((l) => l !== t.locale), v.autoPost, v.reviewerId, v.reviewerId ? v.reviewerTitle : ""]);
  await log(tx, who, id, "content.settings", v);
});

/** Subjects from the last 90 days of chats. Only counts and common words leave this function, never a message. */
export const contentTopics = (who: Principal, id: string): Promise<Topic[]> => as(who, async (tx) => {
  const t = await open(tx, id), k = await known(tx, t);
  // The same customer on WhatsApp and on the website is one person.
  const messages = await tx.query<{ person: string; text: string }>(`select coalesce(c.lead_id, c.id)::text as person, m.body as text from messages m join conversations c on c.tenant_id = m.tenant_id and c.id = m.conversation_id
    where m.tenant_id = $1 and m.author = 'customer' and m.body <> '' and m.created_at > now() - interval '90 days' order by m.created_at desc limit 5000`, [id]);
  const names = await tx.query<{ name: string }>("select distinct l.name from leads_crm l join conversations c on c.tenant_id = l.tenant_id and c.lead_id = l.id where l.tenant_id = $1 and l.name <> ''", [id]);
  return topicsFrom(messages, k.facts.items.map((i) => i.name), names.map((n) => n.name));
});
