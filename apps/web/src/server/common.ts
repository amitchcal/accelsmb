import { randomBytes } from "node:crypto";
import { growthSchema, profileSchema, type BusinessProfile, type Feature, type FeatureChanges, type GrowthSettings, type Locale, type ModuleFlags, type Principal, type Vertical } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { getDb } from "./db";
import { notFound } from "./errors";
import { siteUrl } from "./site-url";
import { withSwitches } from "./switches";

type Who = Pick<Principal, "role" | "tenantId">;
export const as = async <T>(who: Who, fn: (tx: Tx) => Promise<T>) => (await getDb()).as(who as Principal, fn);
export const newToken = () => randomBytes(18).toString("base64url");
export const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
/** A calendar date from the database, whichever driver read it. */
export const ymd = (d: Date | string) => (typeof d === "string" ? d.slice(0, 10) : new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
export const log = (tx: Tx, who: Pick<Principal, "userId">, id: string, action: string, detail: unknown) => tx.query("insert into audit_log (tenant_id, actor_id, action, detail) values ($1,$2,$3,$4)", [id, who.userId, action, JSON.stringify(detail)]);
/** Who did something, for columns that point at a client's own staff. */
export const staffId = (who: Principal) => (who.role === "agency_admin" ? null : who.userId);

export interface Tenant { id: string; name: string; slug: string; domain: string | null; vertical: Vertical; locale: Locale; modules: ModuleFlags; features: Feature[]; profile: BusinessProfile; growth: GrowthSettings; url: string }
export async function tenantOf(tx: Tx, id: string): Promise<Tenant> {
  const [t] = await tx.query<Omit<Tenant, "url" | "features"> & { changes: FeatureChanges }>("select id, name, slug, custom_domain as domain, vertical, default_locale as locale, modules, features as changes, profile, growth from tenants where id = $1 and status <> 'suspended'", [id]);
  if (!t) throw notFound();
  const s = withSwitches(t), growth = growthSchema.parse(t.growth);
  // Automatic rewards follow their switches: no points or friends' rewards without the club, no codes without offer codes.
  if (!s.modules.club) Object.assign(growth, { pointsPer100: 0, referralPoints: 0, welcomePercent: 0 });
  if (!s.modules.coupons) Object.assign(growth, { welcomePercent: 0, winbackPercent: 0, apologyPaise: 0 });
  return { ...s, profile: profileSchema.parse(t.profile), growth, url: siteUrl(t) };
}
/** For pages open to visitors: the client's website must be on. */
export async function openTenant(tx: Tx, id: string): Promise<Tenant> { const t = await tenantOf(tx, id); if (!t.modules.website) throw notFound(); return t; }
