import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { Principal } from "@accelsmb/core";
import { getDb } from "./db";
import { HttpError } from "./errors";
import { sendCode } from "./otp-sender";

export const COOKIE = "accelsmb_session";
export const SESSION_DAYS = 30;
const CODE_MINUTES = 5, MAX_ATTEMPTS = 5, PER_PHONE = 5, PER_REQUESTER = 20;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
function secret() {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production" && process.env.ACCELSMB_LOCAL !== "1") throw new Error("AUTH_SECRET (32+ characters) is required in production");
  return "local-development-only";
}
const hashCode = (phone: string, code: string) => createHmac("sha256", secret()).update(`${phone}:${code}`).digest("hex");

/** A person may sign in only while active, and only while their business is not suspended. */
const ACTIVE = "u.is_active and (u.tenant_id is null or t.status <> 'suspended')";

export async function requestCode(phone: string, requester: string): Promise<void> {
  const db = await getDb();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const known = await db.system(async (tx) => {
    const [n] = await tx.query<{ by_phone: number; by_requester: number }>(
      `select count(*) filter (where phone = $1)::int as by_phone, count(*) filter (where $2 <> '' and requester = $2)::int as by_requester
       from otp_challenges where created_at > now() - interval '15 minutes' and (phone = $1 or requester = $2)`, [phone, requester]);
    if (n!.by_phone >= PER_PHONE || n!.by_requester >= PER_REQUESTER) throw new HttpError(429, "rate_limited", "Too many attempts. Wait a few minutes.");
    // Unknown numbers are recorded too, so limits and replies are the same whether or not a number is registered.
    await tx.query(`insert into otp_challenges (phone, code_hash, requester, expires_at) values ($1,$2,$3, now() + make_interval(mins => $4))`, [phone, hashCode(phone, code), requester, CODE_MINUTES]);
    return (await tx.query(`select 1 from tenant_users u left join tenants t on t.id = u.tenant_id where u.phone = $1 and ${ACTIVE}`, [phone])).length > 0;
  });
  if (known) await sendCode(phone, code);
}

export async function verifyCode(phone: string, code: string, client: "web" | "mobile"): Promise<string> {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  // Returns instead of throwing inside the transaction, so a wrong attempt is counted rather than rolled back.
  const ok = await db.system(async (tx) => {
    const [c] = await tx.query<{ id: string; code_hash: string }>(
      `update otp_challenges set attempts = attempts + 1 where id = (select id from otp_challenges where phone = $1 order by created_at desc limit 1)
       and consumed_at is null and expires_at > now() and attempts < $2 returning id, code_hash`, [phone, MAX_ATTEMPTS]);
    if (!c || !timingSafeEqual(Buffer.from(c.code_hash), Buffer.from(hashCode(phone, code)))) return false;
    const [u] = await tx.query<{ id: string }>(`select u.id from tenant_users u left join tenants t on t.id = u.tenant_id where u.phone = $1 and ${ACTIVE}`, [phone]);
    if (!u) return false;
    await tx.query("update otp_challenges set consumed_at = now() where id = $1", [c.id]);
    await tx.query("delete from sessions where expires_at < now()");
    await tx.query("insert into sessions (user_id, token_hash, client, expires_at) values ($1,$2,$3, now() + make_interval(days => $4))", [u.id, sha(token), client, SESSION_DAYS]);
    return true;
  });
  if (!ok) throw new HttpError(401, "invalid_code", "That code is wrong or has expired");
  return token;
}

/** Looked up on every request, so suspending a client or removing a person takes effect at once. */
export async function principalFor(token: string | null | undefined): Promise<Principal | null> {
  if (!token) return null;
  const db = await getDb();
  const [p] = await db.system((tx) => tx.query<Principal>(
    `select u.id as "userId", s.id as "sessionId", u.name, u.phone, u.role, u.tenant_id as "tenantId", u.node_id as "nodeId", u.toggles, u.locale
     from sessions s join tenant_users u on u.id = s.user_id left join tenants t on t.id = u.tenant_id
     where s.token_hash = $1 and s.expires_at > now() and ${ACTIVE}`, [sha(token)]));
  return p ?? null;
}

export const endSession = async (sessionId: string) => { await (await getDb()).system((tx) => tx.query("delete from sessions where id = $1", [sessionId])); };
