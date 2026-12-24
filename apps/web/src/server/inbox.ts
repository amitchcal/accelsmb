import type { CallRecord, Chat, ChatMessage, ChatSummary, Feedback, Lead, LeadDetail, Principal, createLeadSchema, updateLeadSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { addMessage, deliver, saveLead, stopFollowups } from "./chat";
import { getDb } from "./db";
import { HttpError, notFound } from "./errors";
import { planReview } from "./jobs";

const as = async <T>(who: Principal, fn: (tx: Tx) => Promise<T>) => (await getDb()).as(who, fn);
const iso = <T extends object, K extends keyof T>(row: T, ...keys: K[]): T => ({ ...row, ...Object.fromEntries(keys.map((k) => [k, new Date(row[k] as never).toISOString()])) });
const CHAT = `c.id, c.channel, coalesce(l.name, '') as name, l.phone, c.lead_id as "leadId", c.mode, c.needs_human as "needsHuman", c.summary, c.unread, c.last_message_at as "lastMessageAt",
  coalesce((select left(m.body, 120) from messages m where m.tenant_id = c.tenant_id and m.conversation_id = c.id order by m.created_at desc limit 1), '') as preview
  from conversations c left join leads_crm l on l.id = c.lead_id where c.tenant_id = $1`;

/** People waiting for a person come first, then the latest. */
export const listChats = (who: Principal, id: string): Promise<ChatSummary[]> => as(who, async (tx) =>
  (await tx.query<ChatSummary>(`select ${CHAT} order by c.needs_human desc, c.last_message_at desc limit 200`, [id])).map((c) => iso(c, "lastMessageAt")));

async function readChat(tx: Tx, id: string, chatId: string): Promise<Chat> {
  const [c] = await tx.query<ChatSummary>(`select ${CHAT} and c.id = $2`, [id, chatId]);
  if (!c) throw notFound();
  const [w] = await tx.query<{ ok: boolean }>("select channel = 'web' or coalesce(last_customer_at > now() - interval '24 hours', false) as ok from conversations where tenant_id = $1 and id = $2", [id, chatId]);
  const messages = await tx.query<ChatMessage>(`select m.id, m.author, m.kind, m.body, m.status, m.error, m.created_at as "createdAt", (select f.id from customer_files f where f.tenant_id = m.tenant_id and f.provider_id = m.provider_id limit 1) as "fileId" from messages m where m.tenant_id = $1 and m.conversation_id = $2 order by m.created_at desc limit 200`, [id, chatId]);
  return { ...iso(c, "lastMessageAt"), canReply: w!.ok, messages: messages.reverse().map((m) => iso(m, "createdAt")) };
}
export const getChat = (who: Principal, id: string, chatId: string): Promise<Chat> => as(who, async (tx) => {
  await tx.query("update conversations set unread = 0 where tenant_id = $1 and id = $2 and unread > 0", [id, chatId]);
  return readChat(tx, id, chatId);
});

/** Taking over also cancels any reply the AI is still writing. */
const switchMode = (tx: Tx, who: Principal, id: string, chatId: string, mode: "ai" | "human") => tx.query(
  "update conversations set mode = $3, assigned_to = case when $3 = 'human' then $4::uuid end, needs_human = false, reply_due_at = null where tenant_id = $1 and id = $2 returning id", [id, chatId, mode, who.role === "agency_admin" ? null : who.userId]);
export const setMode = (who: Principal, id: string, chatId: string, mode: "ai" | "human"): Promise<Chat> => as(who, async (tx) => {
  if (!(await switchMode(tx, who, id, chatId, mode)).length) throw notFound();
  return readChat(tx, id, chatId);
});
export async function reply(who: Principal, id: string, chatId: string, text: string): Promise<Chat> {
  const messageId = await as(who, async (tx) => {
    if (!(await readChat(tx, id, chatId)).canReply) throw new HttpError(409, "window_closed", "WhatsApp and Instagram allow free replies only within 24 hours of the customer's last message");
    await switchMode(tx, who, id, chatId, "human");
    await tx.query("update leads_crm l set stage = 'contacted' from conversations c where c.tenant_id = $1 and c.id = $2 and l.id = c.lead_id and l.stage = 'new'", [id, chatId]);
    return addMessage(tx, id, chatId, "staff", text);
  });
  await deliver(id, messageId);
  return getChat(who, id, chatId);
}

const LEAD = `l.id, l.name, l.phone, l.source, l.stage, l.opted_out as "optedOut", l.created_at as "createdAt", l.last_interaction_at as "lastInteractionAt"`;
export const listLeads = (who: Principal, id: string): Promise<Lead[]> => as(who, async (tx) =>
  (await tx.query<Lead>(`select ${LEAD} from leads_crm l where l.tenant_id = $1 order by l.last_interaction_at desc, l.id limit 500`, [id])).map((l) => iso(l, "createdAt", "lastInteractionAt")));

export const getLead = (who: Principal, id: string, leadId: string): Promise<LeadDetail> => as(who, async (tx) => {
  const [l] = await tx.query<Lead & { notes: string }>(`select ${LEAD}, l.notes from leads_crm l where l.tenant_id = $1 and l.id = $2`, [id, leadId]);
  if (!l) throw notFound();
  const by = [id, leadId];
  return {
    ...iso(l, "createdAt", "lastInteractionAt"),
    chats: (await tx.query<ChatSummary>(`select ${CHAT} and c.lead_id = $2 order by c.last_message_at desc`, by)).map((c) => iso(c, "lastMessageAt")),
    calls: (await tx.query<CallRecord>(`select id, direction, outcome, summary, transcript, duration_seconds as "durationSeconds", recovered, created_at as "createdAt" from calls where tenant_id = $1 and lead_id = $2 order by created_at desc limit 50`, by)).map((c) => iso(c, "createdAt")),
    // An order belongs to whoever placed it with the same phone number.
    orders: l.phone ? (await tx.query<{ id: string; orderNumber: string; status: string; totalPaise: string; createdAt: string }>(`select id, order_number as "orderNumber", status, total_paise as "totalPaise", created_at as "createdAt" from orders where tenant_id = $1 and customer->>'phone' = $2 order by created_at desc limit 50`, [id, l.phone])).map((o) => ({ ...iso(o, "createdAt"), orderNumber: Number(o.orderNumber), totalPaise: Number(o.totalPaise) })) : [],
    followups: (await tx.query<LeadDetail["followups"][number]>(`select step, due_at as "dueAt", status from followups where tenant_id = $1 and lead_id = $2 order by step`, by)).map((f) => iso(f, "dueAt")),
    reviews: (await tx.query<LeadDetail["reviews"][number]>(`select id, rating, comment, ticket, created_at as "createdAt" from reviews where tenant_id = $1 and lead_id = $2 order by created_at desc`, by)).map((r) => iso(r, "createdAt")),
  };
});

export const createLead = (who: Principal, id: string, v: z.output<typeof createLeadSchema>) => as(who, async (tx) => {
  if ((await tx.query("select 1 from leads_crm where tenant_id = $1 and phone = $2", [id, v.phone])).length) throw new HttpError(409, "taken", "That customer already exists");
  return { id: (await saveLead(tx, id, { ...v, source: "manual" })).id };
});
export const updateLead = (who: Principal, id: string, leadId: string, v: z.output<typeof updateLeadSchema>) => as(who, async (tx) => {
  const [before] = await tx.query<{ stage: string }>("select stage from leads_crm where tenant_id = $1 and id = $2 for update", [id, leadId]);
  if (!before) throw notFound();
  await tx.query("update leads_crm set name = coalesce($3, name), stage = coalesce($4, stage), notes = coalesce($5, notes) where tenant_id = $1 and id = $2", [id, leadId, v.name ?? null, v.stage ?? null, v.notes ?? null]);
  if (v.stage && v.stage !== before.stage) {
    if (["booked", "won", "lost"].includes(v.stage)) await stopFollowups(tx, id, leadId, "The enquiry is settled");
    if (v.stage === "won") await planReview(tx, id, leadId);
  }
});
export const askReview = (who: Principal, id: string, leadId: string) => as(who, async (tx) => {
  if (await planReview(tx, id, leadId)) return;
  if ((await tx.query("select 1 from reviews where tenant_id = $1 and lead_id = $2 and created_at > now() - interval '90 days'", [id, leadId])).length) throw new HttpError(409, "taken", "This customer was asked in the last 90 days");
  throw new HttpError(409, "no_consent", "This customer has not agreed to WhatsApp messages");
});

/** Open complaints first. */
export const listFeedback = (who: Principal, id: string): Promise<Feedback[]> => as(who, async (tx) =>
  (await tx.query<Feedback>(`select r.id, r.rating, r.comment, r.ticket, r.rated_at as "ratedAt", r.lead_id as "leadId", coalesce(l.name, '') as name, l.phone, n.name as "outletName", r.order_id as "orderId", r.escalated_at is not null as escalated, c.code as "apologyCode"
     from reviews r left join leads_crm l on l.id = r.lead_id left join nodes n on n.id = r.node_id left join coupons c on c.id = r.coupon_id
     where r.tenant_id = $1 and r.rated_at is not null order by (r.ticket = 'open') desc nulls last, r.rated_at desc limit 200`, [id])).map((r) => iso(r, "ratedAt")));
export const closeTicket = (who: Principal, id: string, reviewId: string) => as(who, async (tx) => {
  if (!(await tx.query("update reviews set ticket = 'closed' where tenant_id = $1 and id = $2 and ticket = 'open' returning id", [id, reviewId])).length) throw notFound();
});
