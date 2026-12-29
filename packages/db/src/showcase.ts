import { DAYS, VERTICAL_PRESETS, addDays, addMonths, istDay, type Vertical } from "@accelsmb/core";
import type { Db, Tx } from "./client.ts";

type Item = [name: string, category: string, paise: number, attributes?: { options?: { label: string; pricePaise: number }[]; cycleDays?: number; needsRx?: boolean }];
type Bookable = [name: string, kind: "appointment" | "queue" | "table" | "home_visit" | "trial", minutes: number, seats: number, advancePaise: number];
interface Extra { slug: string; name: string; vertical: Vertical; about: string; tagline: string; color: string; owner: [string, string]; items: Item[]; faqs: [string, string][] }
const unpriced = (category: string, names: string[]) => names.map((n): Item => [n, category, 0]);
/** One made-up client for each kind of shop that the first three do not cover. */
const EXTRA: Extra[] = [
  { slug: "demo-restaurant", name: "Demo Courtyard Kitchen", vertical: "restaurant", about: "A made-up family restaurant for trying the system.", tagline: "Home food at a shared table", color: "#7a3b1d", owner: ["Sample Owner Four", "+916000000041"],
    items: [["Kosha Mangsho", "Mains", 42000], ["Luchi (4 pcs)", "Breads", 8000], ["Mishti Doi", "Desserts", 7000]], faqs: [["Do you cater for parties?", "Yes, from 20 people. Ask for an estimate on our website."]] },
  { slug: "demo-grocer", name: "Demo Para Grocer", vertical: "grocery", about: "A made-up neighbourhood grocer for trying the system.", tagline: "Your list, packed and brought home", color: "#2f6b2f", owner: ["Sample Owner Five", "+916000000051"],
    items: [["Basmati Rice", "Staples", 12000, { options: [{ label: "1 kg", pricePaise: 12000 }, { label: "5 kg", pricePaise: 56000 }], cycleDays: 30 }], ["Mustard Oil 1 L", "Staples", 18000, { cycleDays: 30 }], ["Toor Dal 1 kg", "Staples", 16000], ["Milk 500 ml", "Dairy", 3000]], faqs: [["Can I send a photo of my list?", "Yes, send it on WhatsApp or from our website."]] },
  { slug: "demo-pharmacy", name: "Demo Health Chemist", vertical: "pharmacy", about: "A made-up medicine shop for trying the system.", tagline: "Medicines checked by a pharmacist", color: "#1f5f8b", owner: ["Sample Owner Six", "+916000000061"],
    items: [["Sample BP Tablet (strip)", "Prescription", 9000, { needsRx: true, cycleDays: 30 }], ["Paracetamol (strip)", "Everyday", 3000], ["Digital Thermometer", "Devices", 25000]], faqs: [["Do I need a prescription?", "For some medicines, yes. The website asks for a photo when it is needed."]] },
  { slug: "demo-clinic", name: "Demo Family Clinic", vertical: "clinic", about: "A made-up clinic for trying the system.", tagline: "Know your number before you leave home", color: "#246a73", owner: ["Sample Owner Seven", "+916000000071"],
    items: [["Consultation", "Doctor", 60000], ["Follow-up visit", "Doctor", 30000]], faqs: [["How does the queue work?", "Take a number on our website and watch it from your phone."]] },
  { slug: "demo-gym", name: "Demo Strong Gym", vertical: "gym", about: "A made-up gym for trying the system.", tagline: "Start with one free class", color: "#8a2432", owner: ["Sample Owner Eight", "+916000000081"],
    items: [["Monthly plan", "Plans", 150000], ["Yearly plan", "Plans", 1200000]], faqs: [["Is there a trial?", "Yes, the first class is free. Book it on our website."]] },
  { slug: "demo-coaching", name: "Demo Bright Coaching", vertical: "coaching", about: "A made-up coaching centre for trying the system.", tagline: "Small batches, clear answers", color: "#4a4a8c", owner: ["Sample Owner Nine", "+916000000091"],
    items: [["Class 10 Maths", "Courses", 250000], ["Class 12 Physics", "Courses", 300000]], faqs: [["Can parents see progress?", "Yes. We send results to a parent's WhatsApp if they agree."]] },
  { slug: "demo-lab", name: "Demo Care Lab", vertical: "lab", about: "A made-up test laboratory for trying the system.", tagline: "Samples collected at home", color: "#5b3a7a", owner: ["Sample Owner Ten", "+916000000101"],
    items: [["Complete Blood Count", "Blood tests", 35000], ["Lipid Profile", "Blood tests", 60000], ["Blood Sugar Fasting", "Blood tests", 12000]], faqs: [["Do you collect at home?", "Yes. Book a home visit on our website."]] },
  { slug: "demo-finance", name: "Demo Money Desk", vertical: "financial", about: "A made-up office for trying the system. It helps families with mutual funds, deposits, insurance and loans.", tagline: "Investments, insurance and loans at one desk", color: "#1d4f5c", owner: ["Sample Owner Eleven", "+916000000111"],
    items: [...unpriced("Investments", ["Mutual funds", "Fixed deposits", "Bonds", "National Pension System", "Demat account"]), ...unpriced("Insurance", ["Term life insurance", "Health insurance", "Motor insurance", "Home insurance", "Travel insurance"]), ...unpriced("Loans", ["Home loan", "Loan against property", "Business loan", "Car loan", "Personal loan"])],
    faqs: [["Which documents do I need for a home loan?", "Usually identity and address proof, income papers, bank statements and the property papers. We make the list for your case."], ["Do you visit at home?", "Yes. Book a home visit on our website."]] },
];
const BOOK: Record<string, Bookable[]> = {
  "demo-salon": [["Chair with Riya", "appointment", 45, 1, 0], ["Bridal trial", "appointment", 90, 1, 50000], ["Home visit", "home_visit", 60, 1, 20000]],
  "demo-biryani": [["Table for four", "table", 90, 4, 0]], "demo-restaurant": [["Window table", "table", 90, 2, 0], ["Family table", "table", 90, 6, 0]],
  "demo-clinic": [["Dr Sample Sen", "queue", 10, 1, 0], ["Physiotherapy", "appointment", 30, 1, 0]], "demo-gym": [["Trial class", "trial", 60, 1, 0]],
  "demo-finance": [["Meeting at the office", "appointment", 45, 1, 0], ["Home visit", "home_visit", 60, 1, 0]],
  "demo-coaching": [["Demo class", "trial", 60, 1, 0]], "demo-lab": [["Home sample collection", "home_visit", 30, 1, 0]],
};
const GROWTH: Record<string, object> = {
  "demo-biryani": { pointsPer100: 5, minRedeem: 50, referralPoints: 100, welcomePercent: 10, winback: true, winbackPercent: 15, apologyPaise: 10000, cateringPerPlatePaise: 35000, autoPost: true },
  "demo-salon": { pointsPer100: 2, minRedeem: 50, referralPoints: 50, welcomePercent: 10, apologyPaise: 20000 }, "demo-sweets": { welcomePercent: 5, apologyPaise: 5000 }, "demo-restaurant": { cateringPerPlatePaise: 45000 },
};
/** Made-up customers. Ones marked true agreed to WhatsApp messages. */
const PEOPLE: [string, string, boolean][] = [["Sample Asha", "+917000000001", true], ["Sample Bimal", "+917000000002", true], ["Sample Chitra", "+917000000003", false]];

/** Adds a client of every kind, and something to look at in every tool. Safe to run again: a client that is there already is left alone. */
export const seedShowcase = (db: Db): Promise<number> => db.system(async (tx) => {
  let added = 0;
  for (const s of EXTRA) if (!(await tx.query("select 1 from tenants where slug = $1", [s.slug])).length) { await client(tx, s); added++; }
  for (const [slug, list] of Object.entries(BOOK)) {
    const [n] = await tx.query<{ id: string; tenantId: string }>(`select n.id, n.tenant_id as "tenantId" from nodes n join tenants t on t.id = n.tenant_id where t.slug = $1 and n.is_hq and not exists (select 1 from resources where tenant_id = t.id)`, [slug]);
    if (n) for (const r of list) await tx.query("insert into resources (tenant_id, node_id, name, kind, minutes, seats, advance_paise) values ($1,$2,$3,$4,$5,$6,$7)", [n.tenantId, n.id, ...r]);
  }
  if (added) await tx.query(`update tenants set modules = modules || '{"campaigns":true,"payments":true}' where slug in ('demo-biryani','demo-salon','demo-lab','demo-gym','demo-clinic')`);
  for (const [slug, g] of Object.entries(GROWTH)) await tx.query("update tenants set growth = $2 where slug = $1 and growth = '{}'", [slug, JSON.stringify(g)]);
  for (const t of await tx.query<{ id: string; slug: string }>("select id, slug from tenants where slug like 'demo-%' and not exists (select 1 from source_links where tenant_id = tenants.id) order by slug")) await content(tx, t.id, t.slug);
  for (const t of await tx.query<{ id: string; slug: string; phone: string }>(`select t.id, t.slug, u.phone from tenants t join lateral (select phone from tenant_users where tenant_id = t.id and role = 'owner' order by created_at limit 1) u on true where t.slug like 'demo-%' and not exists (select 1 from baselines where tenant_id = t.id) order by t.slug`)) await reach(tx, t);
  await audited(tx);
  if (added) await planned(tx);
  return added;
});

async function client(tx: Tx, s: Extra) {
  const hours = Object.fromEntries(DAYS.map((d) => [d, { open: "09:00", close: "21:00" }]));
  const [t] = await tx.query<{ id: string }>("insert into tenants (slug, name, vertical, status, modules, profile, whatsapp_status, monthly_budget_paise, retainer_paise, brand) values ($1,$2,$3,'active',$4,$5,'not_connected',300000,1000000,$6) returning id",
    [s.slug, s.name, s.vertical, JSON.stringify(VERTICAL_PRESETS[s.vertical].modules), JSON.stringify({ about: s.about, phone: s.owner[1], whatsapp: s.owner[1], address: "3 Sample Road", city: "Kolkata", hours }), JSON.stringify({ color: s.color, tagline: s.tagline })]);
  const id = t!.id;
  await tx.query("insert into nodes (tenant_id, code, name, is_hq, address, phone, lat, lng, delivery_radius_km, base_delivery_fee_paise, per_km_fee_paise) values ($1,'MAIN','Main outlet',true,'3 Sample Road, Kolkata',$2,22.5535,88.3525,5,2000,500)", [id, s.owner[1]]);
  await tx.query("insert into tenant_users (tenant_id, name, phone, role, gets_brief) values ($1,$2,$3,'owner',true)", [id, ...s.owner]);
  for (const [i, [q, a]] of s.faqs.entries()) await tx.query("insert into faqs (tenant_id, question, answer, position) values ($1,$2,$3,$4)", [id, q, a, i]);
  for (const [name, category, price, attributes] of s.items) await tx.query("insert into catalog_items (tenant_id, name, category, price_paise, attributes) values ($1,$2,$3,$4,$5)", [id, name, category, price, JSON.stringify(attributes ?? {})]);
}

/** A content calendar to look at: one piece in each state, for the food chain only. */
async function planned(tx: Tx) {
  const [t] = await tx.query<{ id: string; owner: string }>(`update tenants t set modules = modules || '{"content":true,"content_social":true,"content_google_posts":true,"content_articles":true,"content_areas":true,"content_search_results":true}' where slug = 'demo-biryani' and not exists (select 1 from content_items where tenant_id = t.id) returning id, (select id from tenant_users u where u.tenant_id = t.id and u.role = 'operator' and u.node_id is null order by u.created_at limit 1) as owner`);
  if (!t) return;
  const PIECES: [string, string, string, number, string, string][] = [
    ["Sunday biryani", "post", "facebook", 1, "waiting", "Sunday is for biryani. Our Mutton Biryani is slow-cooked in sealed pots, in small batches through the day. ₹380, served with raita and salad."],
    ["Party orders", "post", "google", 2, "waiting", "Planning a party? For more than 20 people, please tell us one day before and we will have the pots ready."],
    ["Something sweet", "story", "whatsapp_status", 3, "draft", "End with Firni, ₹95."],
    ["Winter evenings", "post", "instagram", 5, "idea", ""],
    ["Veg Biryani day", "post", "facebook", 0, "approved", "Veg Biryani, ₹220. Slow-cooked, with raita and salad on the side."],
  ];
  for (const [title, kind, channel, days, status, body] of PIECES) await tx.query(`insert into content_items (tenant_id, title, kind, channel, day, status, body, approved_at, approved_version, approved_by) values ($1,$2,$3,$4,$5,$6,$7, case when $6 = 'approved' then now() end, case when $6 = 'approved' then 1 end, case when $6 = 'approved' then $8::uuid end)`, [t.id, title, kind, channel, addDays(istDay(), days), status, body, t.owner]);
  await tx.query("insert into content_settings (tenant_id, locales) values ($1, '{bn,hi}') on conflict do nothing", [t.id]);
  // Pages need the client's own domain. Where real domains are in use, a made-up one would break the sample site's address, so it is left out.
  if (process.env.CUSTOM_DOMAINS === "1") return;
  await tx.query("update tenants set custom_domain = 'demo-biryani.example.com' where id = $1 and custom_domain is null", [t.id]);
  const [hq] = await tx.query<{ lat: number; lng: number }>("select lat, lng from nodes where tenant_id = $1 and is_hq", [t.id]);
  const page = { title: "Biryani near the sample lake", description: "Slow-cooked biryani brought to homes near the sample lake.", author: "", photoId: null, area: { name: "Sample Lake", lat: hq!.lat, lng: hq!.lng, facts: ["Cars cannot enter the lake lane, so our rider meets you at the gate.", "On fair days the lane is crowded, so please order a little early.", "The temple steps are an easy place to meet the rider."] },
    body: "Many homes near the lake order for the evening.\n\n## What people here order\n\nChicken Biryani at [price: Chicken Biryani] is a good place to start. For a lighter meal, Veg Biryani is [price: Veg Biryani].\n\n- Served with raita and salad\n- Cooked in small batches through the day" };
  const onSite = (p: typeof page, slug: string, locale: string, idea: string | null) => tx.query<{ idea: string }>(`insert into content_items (tenant_id, title, kind, channel, day, status, body, slug, description, area, live, approved_at, approved_version, approved_by, posted_at, live_at, first_live_at, locale, idea_id) values ($1,$2,'area','website',$3,'published',$4,$9,$5,$6,$7,now(),1,$8,now(),now(),now(),$10,coalesce($11::uuid, gen_random_uuid())) returning idea_id as idea`, [t.id, p.title, istDay(), p.body, p.description, JSON.stringify(p.area), JSON.stringify({ ...p, locale }), t.owner, slug, locale, idea]);
  const [first] = await onSite(page, "sample-lake", "en", null);
  // The same page in Bengali: an address of its own, and each one leads to the other.
  await onSite({ ...page, title: "নমুনা লেকের কাছে বিরিয়ানি", description: "নমুনা লেকের কাছের বাড়িতে ধীরে রান্না করা বিরিয়ানি।", area: { ...page.area, name: "নমুনা লেক", facts: ["লেকের গলিতে গাড়ি ঢোকে না, তাই আমাদের রাইডার গেটে দেখা করেন।", "মেলার দিনে গলিতে ভিড় হয়, তাই একটু আগে অর্ডার দিন।", "মন্দিরের সিঁড়িতে রাইডারের সঙ্গে দেখা করা সহজ।"] },
    body: "লেকের কাছের অনেক বাড়ি থেকে সন্ধ্যার জন্য অর্ডার আসে।\n\n## এখানকার মানুষ কী অর্ডার করেন\n\nশুরু করতে পারেন চিকেন বিরিয়ানি দিয়ে, দাম [price: Chicken Biryani]।\n\n- সঙ্গে রায়তা ও স্যালাড\n- সারা দিন অল্প অল্প করে রান্না হয়" }, "sample-lake-bn", "bn", first!.idea);
  await tx.query("insert into content_items (tenant_id, title, kind, channel, day, status, body, slug, description) values ($1,'How to plan biryani for a party','article','website',$2,'draft',$3,'plan-biryani-for-a-party','What to decide before you order biryani for guests.')", [t.id, addDays(istDay(), 4), "Count the guests first, then choose the biryani.\n\n## How much to order\n\nFor more than 20 people, please tell us one day before.\n\n## What it costs\n\nMutton Biryani is [price: Mutton Biryani]."]);
}

async function content(tx: Tx, id: string, slug: string) {
  const today = istDay(), people: string[] = [];
  for (const [i, [name, phone, agreed]] of PEOPLE.entries()) {
    const [l] = await tx.query<{ id: string }>("insert into leads_crm (tenant_id, name, phone, source, medium, stage, whatsapp_consent_at, created_at, last_interaction_at) values ($1,$2,$3,'sample',$4,$5, case when $6::boolean then now() end, now() - make_interval(days => $7), now() - make_interval(days => $7)) on conflict do nothing returning id", [id, name, phone, ["maps", "qr", "walkin"][i], ["won", "contacted", "new"][i], agreed, [45, 12, 2][i]]);
    if (l) people.push(l.id);
  }
  await tx.query("insert into source_links (tenant_id, code, label, medium, target) values ($1,'counterqr','QR on the counter','qr','site'), ($1,'instabio','Instagram profile','social','club')", [id]);
  await tx.query("insert into coupons (tenant_id, code, label, kind, value, min_order_paise, max_discount_paise, max_uses) values ($1,'SAMPLE10','Sample offer','percent',10,20000,10000,100)", [id]);
  for (const [i, [author, rating, comment, days]] of ([["Sample Visitor One", 5, "Lovely service and quick replies.", 3], ["Sample Visitor Two", 2, "I had to wait too long.", 1]] as const).entries()) await tx.query("insert into google_reviews (tenant_id, google_id, author, rating, comment, reviewed_at) values ($1,$2,$3,$4,$5, now() - make_interval(days => $6)) on conflict do nothing", [id, `sample-${i + 1}`, author, rating, comment, days]);
  const [hq] = await tx.query<{ id: string }>("select id from nodes where tenant_id = $1 and is_hq", [id]);
  if (slug === "demo-biryani") for (const [i, [channel, paise]] of ([["swiggy", 64000], ["zomato", 52000], ["dine_in", 88000], ["takeaway", 31000]] as const).entries()) await tx.query("insert into pos_sales (tenant_id, node_id, provider, external_id, channel, total_paise, sold_at) values ($1,$2,'sample',$3,$4,$5, now() - interval '1 day')", [id, hq!.id, `S${i + 1}`, channel, paise]);
  if ((slug === "demo-gym" || slug === "demo-coaching") && people.length > 1) {
    for (const [lead, start, months] of [[people[0]!, addDays(addMonths(today, -1), 3), 1], [people[1]!, today, 12]] as [string, string, number][]) await tx.query("insert into memberships (tenant_id, lead_id, plan, price_paise, months, starts_on, expires_on) values ($1,$2,$3,150000,$4,$5,$6)", [id, lead, months === 1 ? "Monthly plan" : "Yearly plan", months, start, addDays(addMonths(start, months), -1)]);
  }
  if (slug === "demo-finance" && people.length > 2) {
    await tx.query(`update tenants set profile = profile || '{"registrations":[{"kind":"mutual_funds","number":"ARN-000000 (sample)"},{"kind":"insurance","number":"SAMPLE-0001"}]}' where id = $1`, [id]);
    await tx.query("update catalog_items set is_active = false where tenant_id = $1 and name in ('Bonds','Travel insurance','Personal loan')", [id]);
    const [asha, bimal, chitra] = people as [string, string, string], H: [string, string, string, string, string, string, number, string | null, number | null, number][] = [
      [asha, "", "insurance", "Health insurance", "Sample Health Company", "4471", 2450000, "renewal", 7, 12], [asha, "", "investments", "Mutual fund SIP", "Sample Fund House", "", 500000, "sip", 3, 1], [asha, "Rohan (son)", "investments", "Mutual fund SIP", "Sample Fund House", "", 200000, "sip", 12, 1], [asha, "Mother", "investments", "Fixed deposit", "Sample Bank", "9032", 20000000, "maturity", 30, 0],
      [bimal, "", "loans", "Home loan", "Sample Housing Finance", "1180", 3420000, "emi", 5, 1], [bimal, "Wife", "insurance", "Term life insurance", "Sample Life Company", "7725", 1860000, "renewal", -2, 12], [chitra, "", "insurance", "Motor insurance", "Sample General Company", "3306", 940000, "renewal", 1, 12]];
    for (const [lead, member, category, product, provider, ending, paise, kind, left, every] of H) await tx.query("insert into holdings (tenant_id, lead_id, member, category, product, provider, number_ending, amount_paise, due_kind, first_due_on, due_on, every_months) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11)", [id, lead, member, category, product, provider, ending, paise, kind, left === null ? null : addDays(today, left), every]);
    const paper = (names: string[], got: number) => JSON.stringify(names.map((name, i) => ({ name, got: i < got })));
    for (const [lead, member, category, product, provider, stage, papers] of [[bimal, "", "loans", "Business loan", "Sample Bank", "papers", paper(["PAN card", "Address proof", "Bank statement, 12 months", "GST returns"], 2)], [chitra, "", "insurance", "Health insurance", "Sample Health Company", "review", paper(["Proposal form", "Age proof"], 2)], [asha, "Rohan (son)", "investments", "KYC for mutual funds", "", "submitted", paper(["PAN card", "Photo"], 2)], [asha, "", "loans", "Car loan", "Sample Bank", "completed", "[]"]]) await tx.query("insert into applications (tenant_id, lead_id, member, category, product, provider, stage, papers) values ($1,$2,$3,$4,$5,$6,$7,$8)", [id, lead, member, category, product, provider, stage, papers]);
  }
  if (slug === "demo-pharmacy" || slug === "demo-grocer") for (const [i, item] of (await tx.query<{ id: string }>("select id from catalog_items where tenant_id = $1 order by name", [id])).entries()) {
    await tx.query("insert into stock_batches (tenant_id, node_id, item_id, batch, expires_on, quantity) values ($1,$2,$3,$4,$5,$6)", [id, hq!.id, item.id, `B${i + 1}A`, addDays(today, i === 0 ? 20 : 200), i === 0 ? 4 : 40]);
    await tx.query("insert into node_inventory (tenant_id, node_id, item_id, in_stock, quantity) values ($1,$2,$3,true,$4)", [id, hq!.id, item.id, i === 0 ? 4 : 40]);
  }
}

/** The person in the shop, the months before starting, and companies to write to. The addresses end in .example, which no mail can reach. */
const OFFICES: [string, string, number, number, string][] = [["Sample Software Park", "office", 1.2, 240, "new"], ["Example Design Studio", "office", 2.4, 45, "contacted"], ["Practice Public School", "school", 1.8, 90, "new"], ["Demo City Hospital", "hospital", 3.5, 400, "quoted"], ["Sample Housing Society", "housing", 0.9, 300, "new"], ["Example Events Company", "events", 4.1, 20, "new"]];
async function reach(tx: Tx, { id, slug, phone }: { id: string; slug: string; phone: string }) {
  const today = istDay();
  await tx.query("insert into tenant_users (tenant_id, name, phone, role) values ($1,'Sample Shop Staff',$2,'operator') on conflict (phone) do nothing", [id, phone.replace(/1$/, "5")]);
  await tx.query("insert into baselines (tenant_id, figures, targets) values ($1,$2,$3)", [id, JSON.stringify({ enquiries: 20, orders: 60, salesPaise: 1500000, missedCalls: 45, ratings: 2 }), JSON.stringify({ enquiries: 45, orders: 90, salesPaise: 2400000, missedCalls: 10, ratings: 12 })]);
  for (const [medium, before, now] of [["maps", 6, 14], ["search", 4, 11], ["ai", 0, 3], ["qr", 2, 8], ["social", 5, 6]] as const) for (const [ago, n] of [[40, before], [5, now]] as const) if (n) await tx.query("insert into site_visits (tenant_id, day, medium, visits) values ($1,$2,$3,$4) on conflict do nothing", [id, addDays(today, -ago), medium, n]);
  if (slug !== "demo-biryani" && slug !== "demo-sweets") return;
  await tx.query("insert into search_checks (tenant_id, place, question, found, position, checked_on) values ($1,'google','biryani near me',false,null,$2), ($1,'google','biryani near me',true,6,$3)", [id, addDays(today, -45), addDays(today, -3)]);
  for (const [i, [name, kind, km, people, stage]] of OFFICES.entries()) await tx.query("insert into organisations (tenant_id, name, kind, email, area, headcount, distance_km, stage, next_on, source, email_from) values ($1,$2,$3,$4,'Sector V',$5,$6,$7,$8,'manual','Made up for practice')", [id, name, kind, i === 4 ? null : `info@${name.toLowerCase().replace(/[^a-z]+/g, "-")}.example`, people, km, stage, i === 1 ? today : null]);
  // A mailbox that has finished its warm-up, so the letters can be tried. It has no password and connects to nothing.
  if (slug === "demo-biryani") await tx.query("insert into outreach_settings (tenant_id, from_name, from_email, smtp_host, imap_host, username, warm_from, warm_done_at) values ($1,'Demo Biryani House','orders@demo-biryani-parties.example','smtp.demo-biryani-parties.example','imap.demo-biryani-parties.example','orders@demo-biryani-parties.example',$2,now() - interval '1 day')", [id, addDays(today, -20)]);
}
async function audited(tx: Tx) {
  if ((await tx.query("select 1 from prospects where name = 'Sample Corner Bakery'")).length) return;
  const [p] = await tx.query<{ id: string }>("insert into prospects (name, phone, city, category, notes, source) values ('Sample Corner Bakery','+917000000009','Kolkata','Bakery','A made-up business for trying the audit.','manual') returning id");
  const answers = { website: "", answers: { mapsListed: true, hoursRight: false, foundSearch: false, foundAi: false, repliesFast: false, ordersOnline: false, asksRatings: false, customerList: false, comesBack: null, knowsSource: false }, googleRating: 4.1, googleReviews: 23, figures: { enquiries: 40, orders: 110, salesPaise: 6000000, missedCalls: 60, ratings: 2 }, averageOrderPaise: 45000, targets: { enquiries: 70, orders: 150, salesPaise: 8000000, missedCalls: 15, ratings: 15 }, note: "" };
  await tx.query("insert into prospect_audits (prospect_id, token, answers) values ($1, left(replace(gen_random_uuid()::text, '-', ''), 24), $2)", [p!.id, JSON.stringify(answers)]);
}
