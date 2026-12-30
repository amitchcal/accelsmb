import type { CustomerFile, FileKind, Principal, reviewFileSchema, uploadSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { alertBusiness } from "./alerts";
import { addTemplate, deliver, inBackground, saveLead } from "./chat";
import { as, iso, log, newToken, openTenant, staffId, tenantOf } from "./common";
import { HttpError, notFound } from "./errors";
import { getLlm } from "./llm";
import { COST, bot, recordUsage } from "./usage";

/** Makes any phone photo smaller and drops hidden details such as where it was taken. */
export async function tidyPicture(bytes: Uint8Array): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  return sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer().catch(() => { throw new HttpError(400, "invalid", "That file is not a picture we can read. Use JPG, PNG or WebP."); });
}
interface NewFile { leadId: string | null; conversationId?: string; orderId?: string; kind: FileKind; mime: string; bytes: Buffer; providerId?: string }
export const storeFile = async (tx: Tx, tenantId: string, f: NewFile): Promise<string | null> => (await tx.query<{ id: string }>("insert into customer_files (tenant_id, lead_id, conversation_id, order_id, kind, mime, bytes, provider_id) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing returning id", [tenantId, f.leadId, f.conversationId ?? null, f.orderId ?? null, f.kind, f.mime, f.bytes, f.providerId ?? null]))[0]?.id ?? null;

const ASK: Record<Exclude<FileKind, "report">, string> = {
  list: "This is a shopping list, perhaps handwritten. Write one line for each item: the quantity, then the name.", prescription: "This is a prescription. Copy each medicine or test on its own line exactly as written, with its strength and dose. Write [unclear] where you cannot read. Do not guess and do not give advice.",
  lab_slip: "This is a lab request slip. Copy each test on its own line exactly as written. Write [unclear] where you cannot read.", doubt: "This is a student's question. Copy the question, then explain the solution in short numbered steps.", photo: "Describe in two short lines what the customer shows and probably wants. If it is a list, prescription or cake design, say so.",
};
/** Has the AI read a picture. What it reads is a draft for a person to check, and is never acted on by itself. */
export async function readFile(tenantId: string, fileId: string): Promise<string> {
  const llm = getLlm(), [f] = await as(bot(tenantId), (tx) => tx.query<{ bytes: Uint8Array; mime: string; kind: keyof typeof ASK }>("select bytes, mime, kind from customer_files where tenant_id = $1 and id = $2 and kind <> 'report'", [tenantId, fileId]));
  if (!f || !llm?.see) return "";
  try {
    const r = await llm.see(new Uint8Array(f.bytes), f.mime, ASK[f.kind]);
    if (r.tokensIn) await recordUsage(tenantId, "llm_tokens", r.tokensIn + r.tokensOut, COST.llm(r.tokensIn, r.tokensOut));
    await as(bot(tenantId), (tx) => tx.query("update customer_files set reading = $3 where tenant_id = $1 and id = $2 and reading = ''", [tenantId, fileId, r.value.slice(0, 4000)]));
    return r.value;
  } catch (e) { console.error("Picture could not be read", (e as Error).message); return ""; }
}
export async function upload(id: string, v: z.output<typeof uploadSchema>, link: string | null): Promise<void> {
  const bytes = await tidyPicture(Buffer.from(v.data, "base64"));
  const fileId = await as(bot(id), async (tx) => {
    await openTenant(tx, id);
    const [n] = await tx.query<{ all: number; one: number }>("select count(*)::int as all, count(*) filter (where l.phone = $2)::int as one from customer_files f left join leads_crm l on l.id = f.lead_id where f.tenant_id = $1 and f.created_at > now() - interval '1 hour'", [id, v.phone]);
    if (n!.one >= 6 || n!.all >= 100) throw new HttpError(429, "rate_limited", "Please try again later");
    const lead = await saveLead(tx, id, { phone: v.phone, name: v.name, source: "website", consent: false, link });
    return storeFile(tx, id, { leadId: lead.id, kind: v.kind, mime: "image/webp", bytes });
  });
  await inBackground(async () => { await readFile(id, fileId!); await alertBusiness(id, "alertFile", v.name, "/app/files"); });
}

const FILE = `f.id, f.kind, f.mime, f.reading, f.status, f.created_at as "createdAt", f.lead_id as "leadId", coalesce(l.name, '') as name, l.phone, f.order_id as "orderId", o.order_number::float8 as "orderNumber", f.consent_at is not null as opened`;
export const listFiles = (who: Principal, id: string): Promise<CustomerFile[]> => as(who, async (tx) => (await tx.query<CustomerFile>(`select ${FILE} from customer_files f left join leads_crm l on l.id = f.lead_id left join orders o on o.id = f.order_id where f.tenant_id = $1 order by (f.status <> 'new'), f.created_at desc limit 200`, [id])).map((f) => ({ ...f, createdAt: iso(f.createdAt)! })));
export async function showFile(who: Principal, id: string, fileId: string): Promise<Response> {
  const f = await as(who, async (tx) => { const [f] = await tx.query<{ bytes: Uint8Array; mime: string }>("select bytes, mime from customer_files where tenant_id = $1 and id = $2", [id, fileId]); if (f) await log(tx, who, id, "file.opened", { fileId }); return f; });
  if (!f) throw notFound();
  return serve(f.bytes, f.mime);
}
const serve = (bytes: Uint8Array, mime: string) => new Response(new Uint8Array(bytes), { headers: { "content-type": mime, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": "inline", "x-robots-tag": "noindex" } });
/** A person confirms or refuses what was sent. A refused prescription stops its order. */
export async function reviewFile(who: Principal, id: string, fileId: string, v: z.output<typeof reviewFileSchema>) {
  const orderId = await as(who, async (tx) => {
    const [f] = await tx.query<{ orderId: string | null }>(`update customer_files set status = $3, reading = coalesce($4, reading), reviewed_by = $5 where tenant_id = $1 and id = $2 and kind <> 'report' returning order_id as "orderId"`, [id, fileId, v.status, v.reading ?? null, staffId(who)]);
    if (!f) throw notFound();
    await log(tx, who, id, `file.${v.status}`, { fileId });
    if (!f.orderId) return null;
    const [o] = await tx.query<{ status: string; mode: string; confirm: boolean }>("select o.status, o.payment_mode as mode, coalesce((t.ordering->>'codConfirm')::boolean, true) as confirm from orders o join tenants t on t.id = o.tenant_id where o.tenant_id = $1 and o.id = $2 for update of o", [id, f.orderId]);
    if (o?.status !== "RX_VERIFICATION") return null;
    const { moveIn } = await import("./order-moves");
    await moveIn(tx, id, f.orderId, v.status === "refused" ? "REJECTED" : o.mode === "cod" && o.confirm ? "COD_CONFIRM" : "ACKNOWLEDGED", "staff", { by: who.name, ...(v.status === "refused" ? { reason: "The prescription could not be accepted" } : {}) });
    return f.orderId;
  });
  if (orderId) await inBackground(async () => { const { publish } = await import("./order-moves"), { refundDue } = await import("./payments"); await publish(id, orderId); await refundDue(id); });
}

/** A lab's PDF report. The customer opens it from a private link, after agreeing on that page. */
export async function sendReport(who: Principal, id: string, leadId: string, data: string) {
  const bytes = Buffer.from(data, "base64");
  if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-" || bytes.length > 8_000_000) throw new HttpError(400, "invalid", "Choose a PDF under 8 MB");
  const send = await as(who, async (tx) => {
    const t = await tenantOf(tx, id);
    if (!(await tx.query("select 1 from leads_crm where tenant_id = $1 and id = $2 and phone is not null", [id, leadId])).length) throw notFound();
    const token = newToken();
    await tx.query("insert into customer_files (tenant_id, lead_id, kind, mime, bytes, status, reviewed_by, token) values ($1,$2,'report','application/pdf',$3,'approved',$4,$5)", [id, leadId, bytes, staffId(who), token]);
    await log(tx, who, id, "report.sent", { leadId });
    return addTemplate(tx, id, leadId, "accelsmb_report", [t.name, `${t.url}/report/${token}`]);
  });
  await deliver(id, send);
}
/** The link alone is not enough: the last four digits of the customer's number are asked for as well. */
export async function openReport(id: string, token: string, digits: string): Promise<Response> {
  const f = await as(bot(id), async (tx) => {
    await openTenant(tx, id);
    // Locked while it is checked, so that many guesses sent at once are still counted one by one.
    const [f] = await tx.query<{ id: string; bytes: Uint8Array; phone: string; tries: number }>("select f.id, f.bytes, l.phone, case when f.wrong_since > now() - interval '1 hour' then f.wrong_tries else 0 end as tries from customer_files f join leads_crm l on l.id = f.lead_id where f.tenant_id = $1 and f.token = $2 and f.kind = 'report' and f.created_at > now() - interval '90 days' for update of f", [id, token]);
    if (!f) return null;
    if (f.tries >= 5) return "locked" as const;
    if (f.phone.slice(-4) !== digits) { await tx.query("update customer_files set wrong_tries = $2, wrong_since = case when $2 = 1 then now() else wrong_since end where id = $1", [f.id, f.tries + 1]); await tx.query("insert into audit_log (tenant_id, action, detail) values ($1,'report.wrong_digits',$2)", [id, JSON.stringify({ fileId: f.id })]); return "wrong" as const; }
    await tx.query("update customer_files set consent_at = coalesce(consent_at, now()) where id = $1", [f.id]);
    return f;
  });
  if (!f) throw notFound();
  if (f === "locked") throw new HttpError(429, "rate_limited", "Too many wrong tries. Wait an hour.");
  if (f === "wrong") throw new HttpError(409, "wrong_code", "Those are not the last four digits of the number we have");
  return serve(f.bytes, "application/pdf");
}
export const reportExists = (id: string, token: string) => as(bot(id), async (tx) => (await tx.query("select 1 from customer_files where tenant_id = $1 and token = $2 and kind = 'report' and created_at > now() - interval '90 days'", [id, token])).length > 0);
