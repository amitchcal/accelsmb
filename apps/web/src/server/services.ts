import {
  VERTICAL_PRESETS, brandSchema, can, canManageRole, contentAllowed, detailsSchema, profileSchema, quota, TOGGLES,
  type AppHome, type CatalogItem, type Capability, type Me, type Principal, type StaffMember, type TenantDetail, type TenantHealth, type BriefData, type FeatureChanges, type Figures, type ModuleFlags, type ProspectAnswers, type Toggles, type Vertical,
  catalogItemSchema, createStaffSchema, createTenantSchema, updateCatalogItemSchema, updateStaffSchema, updateTenantSchema,
} from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { tenantOf } from "./common";
import { getDb } from "./db";
import { HttpError, forbidden, notFound } from "./errors";
import { saveSwitches, withSwitches } from "./switches";
import { IN_STOCK } from "./usage";

type In<S extends z.ZodType> = z.output<S>;
const CAPS: Capability[] = ["tenants.manage", "health.view", "profile.view", "profile.edit", "catalog.view", "catalog.edit", "stock.toggle", "staff.view", "staff.manage", "inbox.use", "crm.use", "orders.manage", "broadcast.send", "analytics.view", "bookings.manage", "bills.manage", "staffday.use", "support.use", "campaigns.approve", "reports.view", "google.use", "corporate.use", "content.prepare", "holdings.use"];
/** Start of a day or month on the Indian calendar, whatever the server's own time zone. */
const ist = (unit: "day" | "month") => `(date_trunc('${unit}', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')`;
const SUMMARY = `t.id, t.slug, t.name, t.vertical, t.status, t.custom_domain as "customDomain"`;

const as = async <T>(who: Principal, fn: (tx: Tx) => Promise<T>) => (await getDb()).as(who, fn);
const audit = (tx: Tx, who: Principal, tenantId: string | null, action: string, detail: unknown = {}) =>
  tx.query("insert into audit_log (tenant_id, actor_id, action, detail) values ($1,$2,$3,$4)", [tenantId, who.userId, action, JSON.stringify(detail)]);

/** Builds "a = $2, b = $3" from the fields that were sent. Column names come from code, never from the request. */
function setters(columns: Record<string, unknown>, from: number) {
  const used = Object.entries(columns).filter(([, v]) => v !== undefined);
  return { sql: used.map(([c], i) => `${c} = $${i + from}`).join(", "), values: used.map(([, v]) => v) };
}

export async function me(who: Principal): Promise<Me> {
  const row = who.tenantId ? (await as(who, (tx) => tx.query<{ name: string; vertical: Vertical; modules: ModuleFlags; changes: FeatureChanges; outlet: string | null }>("select name, vertical, modules, features as changes, (select name from nodes where id = app_node()) as outlet from tenants where id = $1", [who.tenantId])))[0] : undefined, t = row && withSwitches(row);
  return { userId: who.userId, name: who.name, phone: who.phone, role: who.role, tenantId: who.tenantId, tenantName: t?.name ?? null, modules: t?.modules ?? null, features: t?.features ?? [], locale: who.locale as Me["locale"], capabilities: CAPS.filter((c) => can(who, c)), outletId: who.nodeId, outletName: t?.outlet ?? null };
}

export const setLocale = async (who: Principal, locale: string) => {
  // By own id only; an agency admin has no tenant, so this runs outside the tenant rules.
  await (await getDb()).system((tx) => tx.query("update tenant_users set locale = $2 where id = $1", [who.userId, locale]));
};

type Shop = Omit<AppHome, "business">;
export const home = (who: Principal): Promise<AppHome> => as(who, async (tx) => {
  if (!who.tenantId) throw forbidden();
  const today = "(now() at time zone 'Asia/Kolkata')::date";
  const [r] = await tx.query<Shop>(
    `select t.name as "tenantName",
      (select count(*)::int from leads_crm where tenant_id = t.id and created_at >= ${ist("day")}) as "leadsToday",
      (select count(*)::int from orders where tenant_id = t.id and status not in ('PLACED','DELIVERED','REJECTED','CANCELLED')) as "openOrders",
      (select count(*)::int from catalog_items where tenant_id = t.id and is_active) as "itemCount",
      (select count(*)::int from catalog_items c where c.tenant_id = t.id and c.is_active and not ${IN_STOCK}) as "outOfStock",
      (select count(*)::int from conversations where tenant_id = t.id and needs_human) as waiting,
      (select count(*)::int from reviews where tenant_id = t.id and ticket = 'open') as tickets,
      (select count(*)::int from appointments where tenant_id = t.id and day = ${today} and status in ('booked','arrived','serving')) as "bookingsToday",
      (select count(*)::int from applications where tenant_id = t.id and stage not in ('completed','declined')) as "openApplications",
      exists (select 1 from shifts where tenant_id = t.id and user_id = $2 and ended_at is null) as "onDuty"
     from tenants t where t.id = $1`, [who.tenantId, who.userId]);
  // Sales and results are read only for people who may see them, so they never reach a shop phone at all.
  if (!can(who, "reports.view")) return { ...r!, business: null };
  const { briefData } = await import("./jobs"), { figuresFor, monthsBack } = await import("./before-after");
  const [m, last] = monthsBack(2), [b] = await tx.query<{ before: Figures | null; started: string; offers: number; due: number; soon: number; bills: number; owed: string; work: number; brief: { day: string; data: BriefData } | null }>(
    `select (select figures from baselines where tenant_id = $1) as before, (select (created_at at time zone 'Asia/Kolkata')::date::text from tenants where id = $1) as started,
      (select count(*)::int from campaigns where tenant_id = $1 and status = 'waiting') as offers,
      (select count(*)::int from organisations where tenant_id = $1 and next_on <= ${today} and not do_not_contact and stage not in ('won','lost')) as due,
      (select count(*)::int from holdings where tenant_id = $1 and status = 'active' and due_on <= ${today} + 7) as soon,
      (select count(*)::int from bills where tenant_id = $1 and kind = 'invoice' and status = 'sent') as bills,
      (select coalesce(sum(total_paise), 0) from bills where tenant_id = $1 and kind = 'invoice' and status = 'sent') as owed,
      (select count(*)::int from shifts where tenant_id = $1 and ended_at is null) as work,
      (select json_build_object('day', day, 'data', data) from daily_briefs where tenant_id = $1 order by day desc limit 1) as brief`, [who.tenantId]);
  // A month that had already begun when the business joined is not a fair comparison, so it is left out.
  return { ...r!, business: { today: await briefData(tx, who.tenantId), month: await figuresFor(tx, who.tenantId, m!.from, m!.to), lastMonth: last!.from >= b!.started ? await figuresFor(tx, who.tenantId, last!.from, last!.to) : {}, before: b!.before ?? {}, offersToApprove: b!.offers, followUpsDue: b!.due, duesSoon: b!.soon, unpaidBills: b!.bills, unpaidPaise: Number(b!.owed), atWork: b!.work, brief: b!.brief } };
});

export const health = (who: Principal): Promise<TenantHealth[]> => as(who, async (tx) => {
  const rows = await tx.query<Omit<TenantHealth, "quotaPercent" | "quotaLevel" | "spentPaise" | "budgetPaise" | "lastWebhookAt"> & { spent: string; budget: string; last: Date | null }>(
    `select ${SUMMARY}, t.whatsapp_status as whatsapp, t.monthly_budget_paise as budget, coalesce(u.spent, 0) as spent, w.last, coalesce(w.failed, 0)::int as "failedWebhooks24h",
       coalesce(l.today, 0)::int as "leadsToday", coalesce(l.week, 0)::int as "leads7d"
     from tenants t
     left join (select tenant_id, sum(cost_paise) as spent from usage_ledger where recorded_at >= ${ist("month")} group by 1) u on u.tenant_id = t.id
     left join (select tenant_id, max(received_at) as last, count(*) filter (where not ok and received_at > now() - interval '24 hours') as failed from processed_webhooks group by 1) w on w.tenant_id = t.id
     left join (select tenant_id, count(*) filter (where created_at >= ${ist("day")}) as today, count(*) as week from leads_crm where created_at > now() - interval '7 days' group by 1) l on l.tenant_id = t.id
     order by t.name`);
  return rows.map(({ spent, budget, last, ...r }) => {
    const spentPaise = Math.round(Number(spent)), budgetPaise = Number(budget), q = quota(spentPaise, budgetPaise);
    return { ...r, spentPaise, budgetPaise, lastWebhookAt: last ? new Date(last).toISOString() : null, quotaPercent: q.percent, quotaLevel: q.level };
  });
});

/** What the audit found before the client signed up becomes the "before" of the new client. */
async function fromProspect(tx: Tx, id: string, prospectId: string) {
  if (!(await tx.query("update prospects set stage = 'client', tenant_id = $2 where id = $1 and tenant_id is null returning id", [prospectId, id])).length) throw notFound();
  const [a] = await tx.query<{ answers: ProspectAnswers }>("select answers from prospect_audits where prospect_id = $1 order by created_at desc limit 1", [prospectId]);
  if (a) await tx.query("insert into baselines (tenant_id, figures, targets) values ($1,$2,$3)", [id, JSON.stringify(a.answers.figures), JSON.stringify(a.answers.targets)]);
}
export const createTenant = (who: Principal, v: In<typeof createTenantSchema>) => as(who, async (tx) => {
  const [t] = await tx.query<{ id: string }>(
    "insert into tenants (slug, name, vertical, modules, profile, monthly_budget_paise, retainer_paise) values ($1,$2,$3,$4,$5,$6,$7) returning id",
    [v.slug, v.name, v.vertical, JSON.stringify(VERTICAL_PRESETS[v.vertical].modules), JSON.stringify({ phone: v.ownerPhone, whatsapp: v.ownerPhone }), v.monthlyBudgetPaise, v.retainerPaise]);
  await tx.query("insert into nodes (tenant_id, code, name, is_hq) values ($1,'MAIN','Main outlet',true)", [t!.id]);
  await tx.query("insert into tenant_users (tenant_id, name, phone, role, gets_brief) values ($1,$2,$3,'owner',true)", [t!.id, v.ownerName, v.ownerPhone]);
  if (v.prospectId) await fromProspect(tx, t!.id, v.prospectId);
  await audit(tx, who, t!.id, "tenant.created", { slug: v.slug });
  return { id: t!.id };
});

export const getTenant = (who: Principal, id: string): Promise<TenantDetail> => as(who, async (tx) => {
  const [t] = await tx.query<Omit<TenantDetail, "monthlyBudgetPaise" | "retainerPaise" | "features"> & { b: string; r: string; changes: FeatureChanges }>(
    `select ${SUMMARY}, t.default_locale as "defaultLocale", t.modules, t.features as changes, t.profile, t.brand, t.whatsapp_phone_number_id as "whatsappPhoneNumberId", t.voice_agent_id as "voiceAgentId", t.voice_number as "voiceNumber", t.monthly_budget_paise as b, t.retainer_paise as r from tenants t where t.id = $1`, [id]);
  if (!t) throw notFound();
  const { b, r, ...rest } = withSwitches(t);
  return { ...rest, profile: profileSchema.parse(t.profile), brand: brandSchema.parse(t.brand), monthlyBudgetPaise: Number(b), retainerPaise: Number(r) };
});

export const updateTenant = (who: Principal, id: string, v: In<typeof updateTenantSchema>) => as(who, async (tx) => {
  const s = setters({ name: v.name, vertical: v.vertical, status: v.status, custom_domain: v.customDomain, default_locale: v.defaultLocale, monthly_budget_paise: v.monthlyBudgetPaise, retainer_paise: v.retainerPaise, whatsapp_phone_number_id: v.whatsappPhoneNumberId, voice_agent_id: v.voiceAgentId, voice_number: v.voiceNumber }, 2);
  if (s.sql && !(await tx.query(`update tenants set ${s.sql}, updated_at = now() where id = $1 returning id`, [id, ...s.values])).length) throw notFound();
  if (s.sql) await audit(tx, who, id, "tenant.updated", { ...v, modules: undefined, features: undefined });
  if (v.modules || v.features) await saveSwitches(tx, who, id, v);
  if (v.modules || v.vertical) { const t = await tenantOf(tx, id).catch(() => null); if (t?.modules.content && !contentAllowed(t.vertical)) throw new HttpError(409, "not_set_up", "Content stays off for clinics, pharmacies and labs until health claims can be checked"); }
});

export const saveProfile = (who: Principal, id: string, v: In<typeof profileSchema>) => as(who, async (tx) => {
  if (!(await tx.query(`update tenants set profile = $2::jsonb || jsonb_build_object('registrations', coalesce(profile->'registrations', '[]')), updated_at = now() where id = $1 returning id`, [id, JSON.stringify(v)])).length) throw notFound();
  await audit(tx, who, id, "tenant.profile_updated");
});

/** The owner corrects the everyday details. The database allows an owner this and nothing else in the row. */
export const saveDetails = (who: Principal, id: string, v: In<typeof detailsSchema>) => as(who, async (tx) => {
  const [t] = await tx.query<{ profile: unknown }>("select profile from tenants where id = $1", [id]);
  if (!t) throw notFound();
  await tx.query("select save_details($1, $2)", [id, JSON.stringify({ ...profileSchema.parse(t.profile), ...v })]);
  await audit(tx, who, id, "tenant.details_updated");
});

export const listCatalog = (who: Principal, id: string): Promise<CatalogItem[]> => as(who, async (tx) =>
  (await tx.query<Omit<CatalogItem, "pricePaise"> & { price: string }>(
    `select c.id, c.name, c.category, c.description, c.attributes, c.price_paise as price, c.is_active as "isActive",
       ${IN_STOCK} as "inStock"
     from catalog_items c where c.tenant_id = $1 order by c.category, c.name, c.id`, [id])).map(({ price, ...c }) => ({ ...c, pricePaise: Number(price) })));

export const createItem = (who: Principal, id: string, v: In<typeof catalogItemSchema>) => as(who, async (tx) => {
  const [c] = await tx.query<{ id: string }>("insert into catalog_items (tenant_id, name, category, description, price_paise, is_active, attributes) values ($1,$2,$3,$4,$5,$6,$7) returning id", [id, v.name, v.category, v.description, v.pricePaise, v.isActive, JSON.stringify(v.attributes)]);
  await audit(tx, who, id, "catalog.created", { itemId: c!.id });
  return { id: c!.id };
});

export const updateItem = (who: Principal, id: string, itemId: string, v: In<typeof updateCatalogItemSchema>) => as(who, async (tx) => {
  const s = setters({ name: v.name, category: v.category, description: v.description, price_paise: v.pricePaise, is_active: v.isActive, attributes: v.attributes && JSON.stringify(v.attributes) }, 3);
  if (!s.sql) return;
  if (!(await tx.query(`update catalog_items set ${s.sql}, updated_at = now() where tenant_id = $1 and id = $2 returning id`, [id, itemId, ...s.values])).length) throw notFound();
  await audit(tx, who, id, "catalog.updated", { itemId, ...v });
});

/** One switch per item: every outlet for head office, their own outlet for outlet staff. */
export const setStock = (who: Principal, id: string, itemId: string, inStock: boolean) => as(who, async (tx) => {
  if (!(await tx.query("select 1 from catalog_items where tenant_id = $1 and id = $2", [id, itemId])).length) throw notFound();
  await tx.query(
    `insert into node_inventory (tenant_id, node_id, item_id, in_stock) select $1, n.id, $2, $3 from nodes n where n.tenant_id = $1 and (app_node() is null or n.id = app_node())
     on conflict (node_id, item_id) do update set in_stock = excluded.in_stock, updated_at = now()`, [id, itemId, inStock]);
  await audit(tx, who, id, "stock.changed", { itemId, inStock });
});

export const listStaff = (who: Principal, id: string): Promise<StaffMember[]> => as(who, (tx) =>
  tx.query<StaffMember>(`select id, name, phone, role, toggles, is_active as "isActive", gets_brief as "getsBrief", node_id as "outletId" from tenant_users where tenant_id = $1 order by name, id`, [id]));

const cleanToggles = (t: Toggles) => Object.fromEntries(TOGGLES.map((k) => [k, t[k] === true]));

/** Checks that an outlet belongs to this client before anyone is tied to it. */
const outletOf = async (tx: Tx, id: string, outletId: string | null) => {
  if (outletId && !(await tx.query("select 1 from nodes where tenant_id = $1 and id = $2", [id, outletId])).length) throw notFound();
  return outletId;
};
export const createStaff = (who: Principal, id: string, v: In<typeof createStaffSchema>) => as(who, async (tx) => {
  if (!canManageRole(who.role, v.role)) throw forbidden();
  const [u] = await tx.query<{ id: string }>("insert into tenant_users (tenant_id, name, phone, role, toggles, node_id) values ($1,$2,$3,$4,$5,$6) returning id",
    [id, v.name, v.phone, v.role, JSON.stringify(v.role === "delegated_manager" ? cleanToggles(v.toggles) : {}), v.role === "owner" ? null : await outletOf(tx, id, v.outletId)]);
  await audit(tx, who, id, "staff.created", { userId: u!.id, role: v.role });
  return { id: u!.id };
});

export const updateStaff = (who: Principal, id: string, userId: string, v: In<typeof updateStaffSchema>) => as(who, async (tx) => {
  const [u] = await tx.query<{ role: Principal["role"] }>("select role from tenant_users where tenant_id = $1 and id = $2 for update", [id, userId]);
  if (!u) throw notFound();
  if (!canManageRole(who.role, u.role) || (v.role && !canManageRole(who.role, v.role))) throw forbidden();
  // A manager may only stop or allow a person; what the person may do is for the owner.
  if (who.role === "delegated_manager" && (v.role !== undefined || v.toggles !== undefined || v.getsBrief !== undefined || v.outletId !== undefined)) throw forbidden();
  const role = v.role ?? u.role;
  if (u.role === "owner" && (role !== "owner" || v.isActive === false) && !(await tx.query("select 1 from tenant_users where tenant_id = $1 and role = 'owner' and is_active and id <> $2", [id, userId])).length) throw new HttpError(409, "last_owner", "A business needs at least one owner. Make someone else the owner first");
  const toggles = role !== "delegated_manager" ? {} : v.toggles && cleanToggles(v.toggles);
  const s = setters({ role: v.role, toggles: toggles && JSON.stringify(toggles), is_active: v.isActive, gets_brief: v.getsBrief, node_id: role === "owner" ? null : v.outletId === undefined ? undefined : await outletOf(tx, id, v.outletId) }, 3);
  if (s.sql) await tx.query(`update tenant_users set ${s.sql} where tenant_id = $1 and id = $2`, [id, userId, ...s.values]);
  await audit(tx, who, id, "staff.updated", { userId, ...v });
});

/** Turns a database refusal into a message a person can act on. */
export function explainDbError(e: unknown): HttpError | null {
  const { code, constraint } = e as { code?: string; constraint?: string };
  if (code === "23P01" || (code === "23505" && constraint?.includes("appointments"))) return new HttpError(409, "slot_taken", "That time has just been taken");
  if (code !== "23505") return null;
  if (constraint?.includes("slug")) return new HttpError(409, "taken", "That web address is already used by another client");
  if (constraint?.includes("domain")) return new HttpError(409, "taken", "That domain is already used by another client");
  if (constraint?.includes("whatsapp") || constraint?.includes("voice")) return new HttpError(409, "taken", "That WhatsApp or voice number is already used by another client");
  if (constraint?.includes("phone")) return new HttpError(409, "taken", "That phone number already has an account");
  return new HttpError(409, "taken", "That already exists");
}
export type { Vertical };
