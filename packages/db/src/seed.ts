import { DAYS, VERTICAL_PRESETS, type Vertical } from "@accelsmb/core";
import type { Db } from "./client.ts";

/** Made-up sample clients for local use. +91 60000 000xx is used throughout; no real person or business. */
const SAMPLE: { slug: string; name: string; vertical: Vertical; about: string; color: string; tagline: string; faqs: [string, string][]; status: string; whatsapp: string; budget: number; spent: number; leads: number; owner: [string, string]; manager?: [string, string]; branch?: { name: string; address: string; lat: number; lng: number; staff: [string, string]; rider: [string, string] }; items: [string, string, number][] }[] = [
  { slug: "demo-biryani", name: "Demo Biryani House", vertical: "food_chain", about: "A made-up biryani kitchen for trying the system. Our biryani is slow-cooked in sealed pots, in small batches through the day, and served with raita and salad.", color: "#8c2f1b", tagline: "Slow-cooked biryani, all day",
    faqs: [["Do you deliver?", "Yes, within 5 km of the outlet. Delivery takes about 45 minutes."], ["Is the meat halal?", "Yes, all our meat is halal."], ["Can I order for a party?", "Yes. For more than 20 people, please tell us one day before."]], status: "active", whatsapp: "connected", budget: 500000, spent: 210000, leads: 6, owner: ["Sample Owner One", "+916000000011"], manager: ["Sample Manager One", "+916000000012"],
    branch: { name: "Salt Lake outlet", address: "2 Sample Avenue, Salt Lake, Kolkata", lat: 22.5867, lng: 88.4171, staff: ["Sample Branch Manager", "+916000000013"], rider: ["Sample Rider", "+916000000014"] },
    items: [["Chicken Biryani", "Biryani", 28000], ["Mutton Biryani", "Biryani", 38000], ["Veg Biryani", "Biryani", 22000], ["Chicken Chaap", "Sides", 18000], ["Paneer Tikka", "Kebabs", 24000], ["Firni", "Desserts", 9000]] },
  { slug: "demo-salon", name: "Demo Glow Salon", vertical: "salon", about: "A made-up salon for trying the system. Hair, skin and bridal work by appointment, with walk-ins welcome when a chair is free.", color: "#6b2d5c", tagline: "Hair, skin and bridal care",
    faqs: [["Do I need an appointment?", "Walk-ins are welcome, but an appointment saves waiting."]], status: "trial", whatsapp: "not_connected", budget: 300000, spent: 252000, leads: 2, owner: ["Sample Owner Two", "+916000000021"],
    items: [["Haircut", "Hair", 40000], ["Hair Spa", "Hair", 120000], ["Bridal Consultation", "Bridal", 0]] },
  { slug: "demo-sweets", name: "Demo Mishti Bhandar", vertical: "sweet_shop", about: "A made-up sweet shop for trying the system. Fresh chhana sweets every morning, and gift boxes for every occasion.", color: "#b5651d", tagline: "Fresh mishti every morning",
    faqs: [["Do you make sugar-free sweets?", "Yes, sugar-free sandesh is made on Fridays."]], status: "active", whatsapp: "error", budget: 200000, spent: 214000, leads: 0, owner: ["Sample Owner Three", "+916000000031"],
    items: [["Rosogolla (6 pcs)", "Sweets", 12000], ["Sandesh Box", "Gift boxes", 45000]] },
];

export async function seedSample(db: Db, adminPhone = "+916000000001"): Promise<boolean> {
  return db.system(async (tx) => {
    if ((await tx.query("select 1 from tenants limit 1")).length) return false;
    await tx.query("insert into tenant_users (name, phone, role) values ('Agency Admin', $1, 'agency_admin') on conflict (phone) do nothing", [adminPhone]);
    for (const s of SAMPLE) {
      const [t] = await tx.query<{ id: string }>(
        `insert into tenants (slug, name, vertical, status, modules, profile, whatsapp_status, monthly_budget_paise, retainer_paise, brand) values ($1,$2,$3,$4,$5,$6,$7,$8,1200000,$9) returning id`,
        [s.slug, s.name, s.vertical, s.status, JSON.stringify(VERTICAL_PRESETS[s.vertical].modules), JSON.stringify({ about: s.about, phone: s.owner[1], whatsapp: s.owner[1], address: "1 Sample Street", city: "Kolkata", hours: Object.fromEntries(DAYS.map((d) => [d, d === "mon" && s.vertical === "salon" ? null : { open: "11:00", close: "22:00" }])) }), s.whatsapp, s.budget, JSON.stringify({ color: s.color, tagline: s.tagline })]);
      const id = t!.id;
      const outlet = (code: string, name: string, hq: boolean, address: string, lat: number, lng: number) => tx.query<{ id: string }>(
        "insert into nodes (tenant_id, code, name, is_hq, address, phone, lat, lng, delivery_radius_km, base_delivery_fee_paise, per_km_fee_paise) values ($1,$2,$3,$4,$5,$6,$7,$8,5,2000,500) returning id", [id, code, name, hq, address, s.owner[1], lat, lng]);
      await outlet("MAIN", "Main outlet", true, "1 Sample Street, Kolkata", 22.5535, 88.3525);
      if (s.branch) {
        const [b] = await outlet("BRANCH", s.branch.name, false, s.branch.address, s.branch.lat, s.branch.lng);
        await tx.query("insert into tenant_users (tenant_id, node_id, name, phone, role) values ($1,$2,$3,$4,'operator')", [id, b!.id, ...s.branch.staff]);
        await tx.query("insert into riders (tenant_id, name, phone) values ($1,$2,$3)", [id, ...s.branch.rider]);
      }
      await tx.query("insert into tenant_users (tenant_id, name, phone, role, gets_brief) values ($1,$2,$3,'operator',true)", [id, ...s.owner]);
      if (s.manager) await tx.query("insert into tenant_users (tenant_id, name, phone, role, toggles) values ($1,$2,$3,'delegated_manager','{\"can_edit_catalog\":true}')", [id, ...s.manager]);
      for (const [i, [q, a]] of s.faqs.entries()) await tx.query("insert into faqs (tenant_id, question, answer, position) values ($1,$2,$3,$4)", [id, q, a, i]);
      for (const [name, category, price] of s.items) await tx.query("insert into catalog_items (tenant_id, name, category, price_paise) values ($1,$2,$3,$4)", [id, name, category, price]);
      await tx.query("insert into usage_ledger (tenant_id, metric, quantity, cost_paise, paid_by) values ($1,'sample_usage',1,$2,'client')", [id, s.spent]);
      for (let i = 0; i < s.leads; i++) await tx.query("insert into leads_crm (tenant_id, name, source) values ($1,$2,'sample')", [id, `Sample lead ${i + 1}`]);
      if (s.whatsapp !== "not_connected") await tx.query("insert into processed_webhooks (provider, event_id, tenant_id, ok, error) values ('sample',$1,$2,$3,$4)", [s.slug, id, s.whatsapp === "connected", s.whatsapp === "connected" ? null : "sample failure"]);
    }
    return true;
  });
}
