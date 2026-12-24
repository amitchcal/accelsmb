import { missedCallSchema } from "@accelsmb/core";
import { bolnaEvent, missedCall } from "./calls";
import { receive } from "./chat";
import { getDb } from "./db";
import { HttpError, forbidden } from "./errors";
import { runJobs } from "./jobs";
import { bot } from "./usage";
import { parseEvents, same, signatureOk } from "./whatsapp";

/** Compares a shared secret from a header. An unset secret refuses everybody. */
function requireSecret(req: Request, name: "VOICE_WEBHOOK_SECRET" | "JOBS_SECRET") {
  const want = process.env[name], got = req.headers.get("x-accelsmb-secret");
  if (!want || !got || !same(want, got)) throw forbidden();
}
const json = async (req: Request) => { try { return (await req.json()) as unknown; } catch { throw new HttpError(400, "invalid", "This is not JSON"); } };

/** Meta checks the address once, when it is entered in their settings. */
export function whatsappVerify(req: Request): Response {
  const q = new URL(req.url).searchParams, want = process.env.META_VERIFY_TOKEN;
  if (!want || q.get("hub.mode") !== "subscribe" || !same(q.get("hub.verify_token") ?? "", want)) throw forbidden();
  return new Response(q.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } });
}
export async function whatsappEvents(req: Request): Promise<void> {
  const raw = await req.text();
  if (!signatureOk(raw, req.headers.get("x-hub-signature-256"))) throw forbidden();
  const db = await getDb();
  const log = (id: string, tenantId: string, error: string | null) => db.system((tx) => tx.query("insert into processed_webhooks (provider, event_id, tenant_id, ok, error) values ('whatsapp',$1,$2,$3,$4) on conflict do nothing", [error ? `${id}:error:${Date.now()}` : id, tenantId, !error, error]));
  let failed = false;
  for (const e of parseEvents(JSON.parse(raw) as never)) {
    const [t] = await db.system((tx) => tx.query<{ id: string }>("update tenants set whatsapp_status = 'connected' where whatsapp_phone_number_id = $1 and status <> 'suspended' returning id", [e.numberId]));
    if (!t) continue;
    for (const m of e.messages) try {
      await receive(t.id, { channel: "whatsapp", externalId: m.from, name: m.name, text: m.text, kind: m.kind, mediaId: m.mediaId, providerId: m.id });
      await log(m.id, t.id, null);
    } catch (err) { console.error("WhatsApp message failed", err); failed = true; await log(m.id, t.id, "The message could not be stored"); }
    // States can arrive out of order; a message never goes back from "read" to "delivered".
    for (const s of e.statuses) await db.as(bot(t.id), (tx) => tx.query(
      `update messages set status = $3, error = $4 where tenant_id = $1 and provider_id = $2 and author <> 'customer' and array_position(array['sending','sent','delivered','read','failed'], status) < array_position(array['sending','sent','delivered','read','failed'], $3::text)`, [t.id, s.id, s.status, s.error]));
  }
  if (failed) throw new HttpError(500, "error", "Some messages were not stored"); // Meta then sends the event again; stored ones are skipped
}
export async function voiceEvent(req: Request): Promise<void> { requireSecret(req, "VOICE_WEBHOOK_SECRET"); await bolnaEvent((await json(req)) as never); }
export async function missedCallEvent(req: Request): Promise<void> {
  requireSecret(req, "VOICE_WEBHOOK_SECRET");
  const v = missedCallSchema.safeParse(await json(req));
  if (!v.success) throw new HttpError(400, "invalid", v.error.issues[0]!.message);
  await missedCall(v.data);
}
export const jobsNow = (req: Request) => { requireSecret(req, "JOBS_SECRET"); return runJobs(); };
