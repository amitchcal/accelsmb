import { SWITCH_GROUPS, SWITCH_KEYS, chosen, contentAllowed, effective, translate, usualSwitches, type Feature, type FeatureChanges, type Locale, type ModuleFlags, type Principal, type SwitchKey, type SwitchesView, type Vertical } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { as, iso, log, staffId } from "./common";
import { HttpError, notFound } from "./errors";

type Stored = { vertical: Vertical; modules: Partial<ModuleFlags>; changes: FeatureChanges };
/** Reading a client's row: replaces what is stored by what works. The query must select `vertical`, `modules` and `features as changes`. */
export function withSwitches<T extends Stored>(row: T): Omit<T, "changes" | "modules"> & { modules: ModuleFlags; features: Feature[] } {
  const { changes, modules, ...rest } = row;
  return { ...rest, ...effective(row.vertical, modules, changes) } as never;
}

const BOOKABLE: SwitchKey[] = ["bookings", "queue", "tables", "home_visits", "trials"];
/** The one list that says which feature an address belongs to: after /tenants/:tenant/ for staff, after /site/:site/ for customers. Any one of the features is enough. */
const STAFF: Record<string, SwitchKey[]> = {
  leads: ["crm"], "call-requests": ["voice"], feedback: ["reviews"], orders: ["ordering"], riders: ["ordering"], links: ["links"], sources: ["insights", "links"], coupons: ["coupons"], campaigns: ["campaigns"], requests: ["support"], sequences: ["sequences"],
  resources: BOOKABLE, appointments: BOOKABLE, bills: ["bills"], members: ["memberships"], batches: ["batches"], holdings: ["holdings"], applications: ["applications"], registrations: ["products"], files: ["files"], google: ["google"], reports: ["insights"], "outlet-board": ["insights"], "before-after": ["insights"], baseline: ["insights"],
  content: ["content"],
  "staff-day": ["staffday"], clock: ["staffday"], "cash-close": ["staffday"], discovery: ["discovery"], "search-checks": ["discovery"], organisations: ["corporate"], outreach: ["corporate"], "outreach-mailbox": ["corporate"],
};
const LEAD: Record<string, SwitchKey[]> = { rewards: ["club"], redeem: ["club"], checkin: ["memberships"], progress: ["progress", "memberships"], guardian: ["progress"], report: ["reports"], review: ["reviews"] };
/** What a customer has already been given (a bill, a booking, an order, a rating) still opens, so nobody is left without an answer. */
const VISITOR: Record<string, SwitchKey[]> = { club: ["club"], slots: BOOKABLE, book: BOOKABLE, enquiry: ["bills"], files: ["files"], quote: ["ordering"], lead: ["crm"] };
export function switchFor(path: string[]): SwitchKey[] | null {
  const [area, , first, , third] = path;
  if (area === "tenants" && first) return (first === "leads" && third && LEAD[third]) || (first === "feedback" && third === "apologise" ? ["coupons"] : first === "outlets" && third === "batches" ? ["batches"] : STAFF[first] ?? null);
  if (area === "site" && first) return first === "orders" && path.length === 3 ? ["ordering"] : path.length === 3 ? VISITOR[first] ?? null : null;
  return null;
}
export const switchedOff = () => new HttpError(409, "switched_off", "This feature is switched off for this business");
export async function requireSwitch(tenantId: string, any: SwitchKey[]): Promise<void> {
  const { bot } = await import("./usage");
  const on = await as(bot(tenantId), async (tx) => { const [t] = await tx.query<Stored>("select vertical, modules, features as changes from tenants where id = $1", [tenantId]); if (!t) throw notFound(); return withSwitches(t); });
  if (!any.some((k) => on.modules[k as keyof ModuleFlags] === true || on.features.includes(k as Feature))) throw switchedOff();
}

/** Saves only what changes, and writes one line per switch with the person and the time. */
export async function saveSwitches(tx: Tx, who: Principal, id: string, v: { modules?: Partial<ModuleFlags>; features?: FeatureChanges }): Promise<void> {
  const [t] = await tx.query<Stored>("select vertical, modules, features as changes from tenants where id = $1 for update", [id]);
  if (!t) throw notFound();
  const before = chosen(t.vertical, t.modules, t.changes), modules = { ...t.modules, ...v.modules }, usual = usualSwitches(t.vertical);
  const changes = Object.fromEntries(Object.entries({ ...t.changes, ...v.features }).filter(([k, on]) => on !== undefined && on !== usual.has(k as SwitchKey)));
  const after = chosen(t.vertical, modules, changes), changed = SWITCH_KEYS.filter((k) => before.has(k) !== after.has(k));
  if (!(await tx.query("update tenants set modules = $2, features = $3, updated_at = now() where id = $1 returning id", [id, JSON.stringify(modules), JSON.stringify(changes)])).length) throw notFound();
  for (const key of changed) await log(tx, who, id, "switch.changed", { key, on: after.has(key) });
  const turnedOn = changed.filter((k) => after.has(k));
  if (turnedOn.length) await tx.query("update change_requests set status = 'done', answer = case when answer = '' then 'Switched on' else answer end, updated_at = now() where tenant_id = $1 and switch_key = any($2::text[]) and status <> 'done'", [id, turnedOn]);
}
/** Content stays closed to clinics, pharmacies and labs until a lawyer has confirmed the list of claims (ORG-15). */
const closedFor = (v: Vertical): SwitchKey[] => (contentAllowed(v) ? [] : SWITCH_GROUPS.find((g) => g.id === "content")!.keys);
export const switchesView = (who: Principal, id: string): Promise<SwitchesView> => as(who, async (tx) => {
  const [t] = await tx.query<Stored>("select vertical, modules, features as changes from tenants where id = $1", [id]);
  if (!t) throw notFound();
  const set = chosen(t.vertical, t.modules, t.changes), on = effective(t.vertical, t.modules, t.changes), usual = usualSwitches(t.vertical);
  const asked = await tx.query<{ key: SwitchKey }>("select distinct switch_key as key from change_requests where tenant_id = $1 and switch_key is not null and status <> 'done'", [id]);
  // The record itself can be read only by the agency; the database gives an owner no rows here.
  const changes = await tx.query<{ key: SwitchKey; on: boolean; by: string | null; at: Date }>(`select a.detail->>'key' as key, (a.detail->>'on')::boolean as on, u.name as by, a.created_at as at from audit_log a left join tenant_users u on u.id = a.actor_id where a.tenant_id = $1 and a.action = 'switch.changed' order by a.created_at desc, a.id desc limit 20`, [id]);
  return { set: SWITCH_KEYS.filter((k) => set.has(k)), on: SWITCH_KEYS.filter((k) => on.modules[k as keyof ModuleFlags] === true || on.features.includes(k as Feature)), usual: SWITCH_KEYS.filter((k) => usual.has(k)), asked: asked.map((a) => a.key), closed: closedFor(t.vertical), changes: changes.map((c) => ({ ...c, by: c.by ?? "", at: iso(c.at)! })) };
});
/** The owner asks; the agency switches. Asking twice leaves one request. */
export async function askSwitch(who: Principal, id: string, key: SwitchKey): Promise<void> {
  const name = translate("en" as Locale, `sw_${key}`);
  const fresh = await as(who, async (tx) => {
    const [t] = await tx.query<{ vertical: Vertical }>("select vertical from tenants where id = $1", [id]);
    if (!t || closedFor(t.vertical).includes(key)) throw new HttpError(409, "not_set_up", "This is not available for this kind of business yet");
    if ((await tx.query("select 1 from change_requests where tenant_id = $1 and switch_key = $2 and status <> 'done'", [id, key])).length) return null;
    await tx.query("insert into change_requests (tenant_id, body, switch_key, created_by) values ($1,$2,$3,$4)", [id, `Please switch on: ${name}`, key, staffId(who)]);
    return (await tx.query<{ name: string }>("select name from tenants where id = $1", [id]))[0]!.name;
  });
  if (fresh) { const { alertAgency } = await import("./insights"); await alertAgency(`${fresh} asks for: ${name}`, "", `/admin/tenants/${id}#switches`); }
}
