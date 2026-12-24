import { couponDiscount, formatPaise, pointsFor, type Coupon, type Principal, type RewardSummary, type clubSchema, type couponSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { inBackground, saveLead } from "./chat";
import { as, iso, log, openTenant, tenantOf } from "./common";
import { HttpError, notFound } from "./errors";
import { planNudge, sendNudge } from "./nudges";
import { shortCode } from "./sources";
import { bot } from "./usage";

const CAPITALS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
interface Gift { leadId: string; reason: "welcome" | "referral" | "points" | "apology" | "winback"; kind: "percent" | "flat"; value: number; days: number; label: string; max?: number | null }
/** A code for one person, usable once. */
export async function giveCoupon(tx: Tx, tenantId: string, g: Gift): Promise<{ id: string; code: string }> {
  const code = shortCode(8, CAPITALS);
  const [c] = await tx.query<{ id: string }>("insert into coupons (tenant_id, code, label, kind, value, max_discount_paise, lead_id, reason, expires_at) values ($1,$2,$3,$4,$5,$6,$7,$8, now() + make_interval(days => $9)) returning id", [tenantId, code, g.label, g.kind, g.value, g.max ?? null, g.leadId, g.reason, g.days]);
  return { id: c!.id, code };
}
export const worth = (c: { kind: "percent" | "flat"; value: number }) => (c.kind === "percent" ? `${c.value}%` : formatPaise(c.value));

interface Usable { id: string; kind: "percent" | "flat"; value: number; maxDiscountPaise: number | null; leadPhone: string | null }
/** Looks a code up for a basket. `phone` is known only when the order is placed; a personal code is checked against it then. */
export async function findCoupon(tx: Tx, tenantId: string, code: string, subtotalPaise: number, phone?: string): Promise<{ id: string; discountPaise: number } | null> {
  const [c] = await tx.query<Usable>(
    `select c.id, c.kind, c.value, c.max_discount_paise::float8 as "maxDiscountPaise", l.phone as "leadPhone" from coupons c left join leads_crm l on l.id = c.lead_id
     where c.tenant_id = $1 and c.code = $2 and c.is_active and c.uses < c.max_uses and (c.expires_at is null or c.expires_at > now()) and c.min_order_paise <= $3`, [tenantId, code.trim().toUpperCase(), subtotalPaise]);
  if (!c || (phone !== undefined && c.leadPhone && c.leadPhone !== phone)) return null;
  return { id: c.id, discountPaise: couponDiscount(c, subtotalPaise) };
}
/** Counting the use and checking the limit happen in one step, so a single-use code cannot be spent twice at once. */
export async function spendCoupon(tx: Tx, tenantId: string, couponId: string): Promise<void> {
  if (!(await tx.query("update coupons set uses = uses + 1 where tenant_id = $1 and id = $2 and uses < max_uses and is_active returning id", [tenantId, couponId])).length) throw new HttpError(409, "coupon", "That code cannot be used");
}

export const listCoupons = (who: Principal, id: string): Promise<Coupon[]> => as(who, async (tx) => (await tx.query<Coupon>(
  `select c.id, c.code, c.label, c.kind, c.value, c.min_order_paise::float8 as "minOrderPaise", c.max_discount_paise::float8 as "maxDiscountPaise", c.reason, c.max_uses as "maxUses", c.uses, c.expires_at as "expiresAt", c.is_active as "isActive", l.name as "forName"
   from coupons c left join leads_crm l on l.id = c.lead_id where c.tenant_id = $1 order by (c.lead_id is null) desc, c.created_at desc limit 200`, [id])).map((c) => ({ ...c, expiresAt: iso(c.expiresAt) })));
export const createCoupon = (who: Principal, id: string, v: z.output<typeof couponSchema>) => as(who, async (tx) => {
  if ((await tx.query("select 1 from coupons where tenant_id = $1 and code = $2", [id, v.code])).length) throw new HttpError(409, "taken", "That code exists already");
  const [c] = await tx.query<{ id: string }>("insert into coupons (tenant_id, code, label, kind, value, min_order_paise, max_discount_paise, max_uses, expires_at) values ($1,$2,$3,$4,$5,$6,$7,$8, ($9::date + 1)::timestamp at time zone 'Asia/Kolkata') returning id", [id, v.code, v.label, v.kind, v.value, v.minOrderPaise, v.maxDiscountPaise, v.maxUses, v.expiresOn]);
  await log(tx, who, id, "coupon.created", { code: v.code });
  return { id: c!.id };
});
export const setCoupon = (who: Principal, id: string, couponId: string, on: boolean) => as(who, async (tx) => { if (!(await tx.query("update coupons set is_active = $3 where tenant_id = $1 and id = $2 returning id", [id, couponId, on])).length) throw notFound(); });

const balance = async (tx: Tx, tenantId: string, leadId: string) => Number((await tx.query<{ n: string }>("select coalesce(sum(points), 0) as n from reward_ledger where tenant_id = $1 and lead_id = $2", [tenantId, leadId]))[0]!.n);
const addPoints = async (tx: Tx, tenantId: string, leadId: string, points: number, reason: string, ref: string) => points !== 0 && (await tx.query("insert into reward_ledger (tenant_id, lead_id, points, reason, ref) values ($1,$2,$3,$4,$5) on conflict (tenant_id, ref) do nothing returning id", [tenantId, leadId, points, reason, ref])).length > 0;
/** After a delivered order or a paid invoice: points for the buyer, and a thank-you for whoever sent them, once. */
export async function reward(tx: Tx, tenantId: string, leadId: string, paidPaise: number, ref: string): Promise<void> {
  const { growth: g, name } = await tenantOf(tx, tenantId);
  await addPoints(tx, tenantId, leadId, pointsFor(paidPaise, g.pointsPer100), "Purchase", ref);
  const [l] = await tx.query<{ by: string | null }>("select referred_by as by from leads_crm where tenant_id = $1 and id = $2", [tenantId, leadId]);
  if (l?.by && g.referralPoints && (await addPoints(tx, tenantId, l.by, g.referralPoints, "Referral", `referral:${leadId}`)))
    await planNudge(tx, tenantId, { leadId: l.by, kind: "reward", ref: `reward:referral:${leadId}`, template: "accelsmb_reward", params: [name, String(g.referralPoints), String(await balance(tx, tenantId, l.by))] });
}
export const rewardsOf = (who: Principal, id: string, leadId: string): Promise<RewardSummary> => as(who, async (tx) => {
  const t = await tenantOf(tx, id), code = await referralCode(tx, id, leadId), points = await balance(tx, id, leadId);
  return {
    points, valuePaise: points * t.growth.pointValuePaise, minRedeem: t.growth.minRedeem, referralCode: code, referralUrl: `${t.url}/club?ref=${code}`,
    referred: (await tx.query("select 1 from leads_crm where tenant_id = $1 and referred_by = $2", [id, leadId])).length,
    lines: (await tx.query<{ points: number; reason: string; at: Date }>("select points, reason, created_at as at from reward_ledger where tenant_id = $1 and lead_id = $2 order by created_at desc limit 20", [id, leadId])).map((l) => ({ ...l, at: iso(l.at)! })),
  };
});
async function referralCode(tx: Tx, tenantId: string, leadId: string): Promise<string> {
  const [l] = await tx.query<{ code: string }>("update leads_crm set referral_code = coalesce(referral_code, $3) where tenant_id = $1 and id = $2 returning referral_code as code", [tenantId, leadId, shortCode(7)]);
  if (!l) throw notFound();
  return l.code;
}
/** Turns points into a code. The person's row is locked, so points cannot be spent twice. */
export async function redeem(who: Principal, id: string, leadId: string, points: number): Promise<{ code: string }> {
  const out = await as(who, async (tx) => {
    const t = await tenantOf(tx, id);
    if (!(await tx.query("select 1 from leads_crm where tenant_id = $1 and id = $2 for update", [id, leadId])).length) throw notFound();
    if (points < t.growth.minRedeem || points > (await balance(tx, id, leadId))) throw new HttpError(409, "not_enough_points", `At least ${t.growth.minRedeem} points are needed, and no more than the balance`);
    const c = await giveCoupon(tx, id, { leadId, reason: "points", kind: "flat", value: points * t.growth.pointValuePaise, days: 60, label: `${points} points` });
    await addPoints(tx, id, leadId, -points, "Turned into a code", `redeem:${c.id}`);
    return c;
  });
  return { code: out.code };
}
/** "points" or "code" on WhatsApp comes from the customer's own number, so it may be answered with their own balance. */
export const asksForPoints = (text: string) => /^\s*(my\s+)?(points?|rewards?|पॉइंट|পয়েন্ট)\s*\??\s*$/iu.test(text);
export const pointsReply = (tenantId: string, phone: string) => as(bot(tenantId), async (tx) => {
  const [l] = await tx.query<{ id: string }>("select id from leads_crm where tenant_id = $1 and phone = $2", [tenantId, phone]), t = await tenantOf(tx, tenantId);
  if (!t.growth.pointsPer100 && !t.growth.referralPoints) return null;
  const points = l ? await balance(tx, tenantId, l.id) : 0;
  return `${t.name}: ${points} points (${formatPaise(points * t.growth.pointValuePaise)}).${l ? ` ${t.url}/club?ref=${await referralCode(tx, tenantId, l.id)}` : ""}`;
});

/** Joining the club. The code goes to the WhatsApp number itself, so nobody can collect codes for numbers they do not own. */
export async function joinClub(id: string, v: z.output<typeof clubSchema>, link: string | null): Promise<void> {
  const nudge = await as(bot(id), async (tx) => {
    const t = await openTenant(tx, id);
    if ((await tx.query("select 1 from leads_crm where tenant_id = $1 and club_joined_at > now() - interval '10 minutes'", [id])).length >= 60) throw new HttpError(429, "rate_limited", "Please try again in a few minutes");
    const lead = await saveLead(tx, id, { phone: v.phone, name: v.name, source: v.ref ? "referral" : "website", consent: true, link });
    // Only someone new can be "referred", and never by themselves.
    if (v.ref && lead.isNew) await tx.query("update leads_crm set referred_by = (select id from leads_crm where tenant_id = $1 and referral_code = $3 and id <> $2), medium = 'referral' where tenant_id = $1 and id = $2 and exists (select 1 from leads_crm where tenant_id = $1 and referral_code = $3 and id <> $2)", [id, lead.id, v.ref]);
    const [first] = await tx.query("update leads_crm set club_joined_at = now() where tenant_id = $1 and id = $2 and club_joined_at is null returning id", [id, lead.id]);
    if (!first || !t.growth.welcomePercent) return null;
    const c = await giveCoupon(tx, id, { leadId: lead.id, reason: "welcome", kind: "percent", value: t.growth.welcomePercent, max: t.growth.welcomeMaxPaise, days: 30, label: "Welcome to the club" });
    return planNudge(tx, id, { leadId: lead.id, kind: "welcome", ref: `welcome:${lead.id}`, template: "accelsmb_club_welcome", params: [t.name, c.code, `${t.growth.welcomePercent}%`, t.modules.ordering ? `${t.url}/order` : t.url] });
  });
  if (nudge) await inBackground(() => sendNudge(id, nudge));
}
/** One apology for one complaint, however often the button is pressed. */
export async function apologise(who: Principal, id: string, reviewId: string): Promise<{ code: string }> {
  const out = await as(who, async (tx) => {
    const t = await tenantOf(tx, id), value = t.growth.apologyPaise;
    if (!value) throw new HttpError(409, "not_set_up", "Set the apology amount first");
    const [r] = await tx.query<{ leadId: string | null; couponId: string | null }>(`select lead_id as "leadId", coupon_id as "couponId" from reviews where tenant_id = $1 and id = $2 and ticket is not null for update`, [id, reviewId]);
    if (!r?.leadId) throw notFound();
    if (r.couponId) return { code: (await tx.query<{ code: string }>("select code from coupons where id = $1", [r.couponId]))[0]!.code, nudge: null };
    const c = await giveCoupon(tx, id, { leadId: r.leadId, reason: "apology", kind: "flat", value, days: 60, label: "With our apologies" });
    await tx.query("update reviews set coupon_id = $3 where tenant_id = $1 and id = $2", [id, reviewId, c.id]);
    await log(tx, who, id, "apology.sent", { reviewId });
    return { code: c.code, nudge: await planNudge(tx, id, { leadId: r.leadId, kind: "apology", ref: `apology:${reviewId}`, template: "accelsmb_apology", params: [t.name, c.code, formatPaise(value)] }) };
  });
  if (out.nudge) await sendNudge(id, out.nudge);
  return { code: out.code };
}
