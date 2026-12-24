import { VERTICAL_PRESETS, type Vertical } from "@accelsmb/core";
import type { Db } from "./client.ts";

/** Made-up sample clients for local use. +91 60000 000xx is used throughout; no real person or business. */
const SAMPLE: { slug: string; name: string; vertical: Vertical; status: string; whatsapp: string; budget: number; spent: number; leads: number; owner: [string, string]; manager?: [string, string]; items: [string, string, number][] }[] = [
  { slug: "demo-biryani", name: "Demo Biryani House", vertical: "food_chain", status: "active", whatsapp: "connected", budget: 500000, spent: 210000, leads: 6, owner: ["Sample Owner One", "+916000000011"], manager: ["Sample Manager One", "+916000000012"],
    items: [["Chicken Biryani", "Biryani", 28000], ["Mutton Biryani", "Biryani", 38000], ["Veg Biryani", "Biryani", 22000], ["Chicken Chaap", "Sides", 18000], ["Paneer Tikka", "Kebabs", 24000], ["Firni", "Desserts", 9000]] },
  { slug: "demo-salon", name: "Demo Glow Salon", vertical: "salon", status: "trial", whatsapp: "not_connected", budget: 300000, spent: 252000, leads: 2, owner: ["Sample Owner Two", "+916000000021"],
    items: [["Haircut", "Hair", 40000], ["Hair Spa", "Hair", 120000], ["Bridal Consultation", "Bridal", 0]] },
  { slug: "demo-sweets", name: "Demo Mishti Bhandar", vertical: "sweet_shop", status: "active", whatsapp: "error", budget: 200000, spent: 214000, leads: 0, owner: ["Sample Owner Three", "+916000000031"],
    items: [["Rosogolla (6 pcs)", "Sweets", 12000], ["Sandesh Box", "Gift boxes", 45000]] },
];

export async function seedSample(db: Db, adminPhone = "+916000000001"): Promise<boolean> {
  return db.system(async (tx) => {
    if ((await tx.query("select 1 from tenants limit 1")).length) return false;
    await tx.query("insert into tenant_users (name, phone, role) values ('Agency Admin', $1, 'agency_admin') on conflict (phone) do nothing", [adminPhone]);
    for (const s of SAMPLE) {
      const [t] = await tx.query<{ id: string }>(
        `insert into tenants (slug, name, vertical, status, modules, profile, whatsapp_status, monthly_budget_paise, retainer_paise) values ($1,$2,$3,$4,$5,$6,$7,$8,1200000) returning id`,
        [s.slug, s.name, s.vertical, s.status, JSON.stringify(VERTICAL_PRESETS[s.vertical].modules), JSON.stringify({ city: "Kolkata", about: "Sample client for trying the system." }), s.whatsapp, s.budget]);
      const id = t!.id;
      await tx.query("insert into nodes (tenant_id, code, name, is_hq) values ($1,'MAIN','Main outlet',true)", [id]);
      await tx.query("insert into tenant_users (tenant_id, name, phone, role) values ($1,$2,$3,'operator')", [id, ...s.owner]);
      if (s.manager) await tx.query("insert into tenant_users (tenant_id, name, phone, role, toggles) values ($1,$2,$3,'delegated_manager','{\"can_edit_catalog\":true}')", [id, ...s.manager]);
      for (const [name, category, price] of s.items) await tx.query("insert into catalog_items (tenant_id, name, category, price_paise) values ($1,$2,$3,$4)", [id, name, category, price]);
      await tx.query("insert into usage_ledger (tenant_id, metric, quantity, cost_paise, paid_by) values ($1,'sample_usage',1,$2,'client')", [id, s.spent]);
      for (let i = 0; i < s.leads; i++) await tx.query("insert into leads_crm (tenant_id, name, source) values ($1,$2,'sample')", [id, `Sample lead ${i + 1}`]);
      if (s.whatsapp !== "not_connected") await tx.query("insert into processed_webhooks (provider, event_id, tenant_id, ok, error) values ('sample',$1,$2,$3,$4)", [s.slug, id, s.whatsapp === "connected", s.whatsapp === "connected" ? null : "sample failure"]);
    }
    return true;
  });
}
