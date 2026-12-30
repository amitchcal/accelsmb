// Fills a running copy with one made-up business, through the same server calls the agency's screens use. It does not change the app.
//   node 3-sample-business.mjs <folder> medicine|interior|consulting
// To change the business, edit the lists below. Use made-up people and numbers only.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [folder, kind] = process.argv.slice(2), to = resolve(folder ?? "."), KINDS = ["medicine", "interior", "consulting"];
if (!KINDS.includes(kind) || !existsSync(join(to, "port.txt"))) { console.error(`Give the folder of the copy and one of: ${KINDS.join(", ")}`); process.exit(1); }
const site = `http://localhost:${readFileSync(join(to, "port.txt"), "utf8").trim()}`, ADMIN = "+916000000001";
let token = "";
const call = async (method, path, body) => {
  const res = await fetch(`${site}/api/v1${path}`, { method, headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
};
// A sign-in is kept for the next run, because the app allows only a few codes in 15 minutes.
const saved = join(to, "sample-login.txt");
if (existsSync(saved)) { token = readFileSync(saved, "utf8"); await call("GET", "/me").catch(() => { token = ""; }); }
if (!token) {
  await call("POST", "/auth/code", { phone: ADMIN });
  await new Promise((r) => setTimeout(r, 800));
  const code = [...readFileSync(join(to, "practice.log"), "utf8").matchAll(/code for \+916000000001: (\d{6})/g)].at(-1)?.[1];
  token = (await call("POST", "/auth/verify", { phone: ADMIN, code, client: "mobile" })).token;
  writeFileSync(saved, token);
}
const tenants = await call("GET", "/health/tenants"), find = (slug) => (tenants.tenants ?? tenants).find((t) => t.slug === slug);

const week = (open, close, sunday) => Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, d === "sun" && !sunday ? null : { open, close }]));
const PARTS = { website: true, chatbot: true, voice: true, crm: true, reviews: true, ordering: false, campaigns: true, payments: true, coupons: false, sequences: true, links: true, club: false, google: true, insights: true, bills: true, files: false, staffday: false, support: true, discovery: true, corporate: true, content: true, content_social: true, content_google_posts: true, content_articles: true, content_areas: false, content_search_results: true };

if (kind === "medicine") {
  // The sample chemist has one outlet. A chain needs a second one, with its own stock.
  const t = find("demo-pharmacy"), first = (await call("GET", `/tenants/${t.id}/outlets`))[0];
  const second = await call("POST", `/tenants/${t.id}/outlets`, { name: "Salt Lake", address: "Sample Road, Salt Lake, Kolkata", phone: "+916000000069", lat: 22.5867, lng: 88.4171, radiusKm: 5, baseFeePaise: 2000, perKmFeePaise: 500 });
  const items = await call("GET", `/tenants/${t.id}/catalog`);
  for (const i of items.items ?? items) await call("POST", `/tenants/${t.id}/batches`, { outletId: second.id, itemId: i.id, batch: "SAMPLE-2", expiresOn: new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10), quantity: 25 });
  await call("POST", `/tenants/${t.id}/staff`, { name: "Sample Branch Head", phone: "+916000000063", role: "delegated_manager", toggles: {}, outletId: second.id });
  console.log(`Ready: ${site}/demo-pharmacy, outlets ${first?.name} and Salt Lake. Owner 6000000061, Salt Lake branch 6000000063, shop 6000000065.`);
} else {
  const B = kind === "interior" ? {
    name: "Sample Interior Studio", slug: "sample-interior", nearest: "salon", lends: "demo-salon", owner: "+916000000201", color: "#7a4b2a",
    tagline: "Homes and offices planned around the way you live", about: "A made-up interior studio for trying the system. We plan, draw and build kitchens, homes and small offices.", city: "Kolkata", address: "Sample Road, Kolkata",
    features: { home_visits: true, bookings: true, bridal: false, memberships: false, revisit: false, till: false },
    items: [["First site visit", "Start here", "We measure the space and listen to what you need.", 99900], ["Modular kitchen", "Homes", "Layout, drawings, material choices and fitting.", 0], ["Full home interior", "Homes", "From the first plan to handing over the keys.", 0], ["Office interior", "Offices", "Workspaces, meeting rooms and reception.", 0]],
    faqs: [["Do you visit the site first?", "Yes. We measure the space before we give an estimate."], ["Can I see the estimate online?", "Yes. You get a private link and can accept it there."]],
    places: [["Site visit", "home_visit", 60, 0], ["Meeting at the studio", "appointment", 60, 0]],
    person: ["Sample Home Owner", "+916000000202"], bill: ["Kitchen for a two-bedroom flat", [["Design and drawings", 1, 2500000], ["Cabinets and fitting", 1, 18000000]]],
    article: ["How to plan a small kitchen", "Measure the space first.\n\n## What to decide early\n\n- Where the sink goes\n- Where the hob goes\n- How much you need to store"],
  } : {
    name: "Sample Automation Consulting", slug: "sample-consulting", nearest: "coaching", lends: "demo-coaching", owner: "+916000000211", color: "#1f4e79",
    tagline: "Less repeated work for growing businesses", about: "A made-up consulting business for trying the system. We find the work your people repeat every day and make software do it.", city: "", address: "",
    features: { bookings: true, trials: true, memberships: true, progress: false, doubts: false },
    items: [["First conversation", "Start here", "Thirty minutes to understand the problem.", 0], ["Process review", "Consulting", "Two weeks, one report: what to automate first and why.", 0], ["Automation build", "Consulting", "We set it up, test it and train your team.", 0], ["Monthly support", "Support", "Changes and help every month.", 0]],
    faqs: [["Do you work with companies in other cities?", "Yes. All meetings can be online."], ["How do we begin?", "Book a first conversation on this page."]],
    places: [["First conversation", "trial", 30, 0], ["Consultation", "appointment", 60, 0]],
    person: ["Sample Company Head", "+916000000212"], bill: ["Process review", [["Review of three processes", 1, 5000000]]],
    article: ["Which work should a small company automate first", "Start with the work your people repeat every day.\n\n## Three signs\n\n- The same data is typed twice\n- Customers wait for a reply\n- One person knows how it is done"],
  };
  if (find(B.slug)) { console.log(`${B.name} is already there.`); process.exit(0); }
  // The event player speaks to fixed sample numbers, so the new business borrows those of the nearest sample.
  const lender = find(B.lends), old = await call("GET", `/tenants/${lender.id}`), n = B.lends === "demo-salon" ? 18 : 12;
  await call("PATCH", `/tenants/${lender.id}`, { whatsappPhoneNumberId: null, voiceAgentId: null, voiceNumber: null });
  const { id } = await call("POST", "/tenants", { name: B.name, slug: B.slug, vertical: B.nearest, ownerName: "Sample Owner", ownerPhone: B.owner });
  await call("PATCH", `/tenants/${id}`, { modules: PARTS, features: B.features, customDomain: `${B.slug}.example`, whatsappPhoneNumberId: `90000000000${n}`, voiceAgentId: `00000000-0000-4000-8000-0000000000${n}`, voiceNumber: `+9160000009${n}` });
  const now = await call("GET", `/tenants/${id}`);
  await call("PUT", `/tenants/${id}/profile`, { ...now.profile, about: B.about, city: B.city, address: B.address, hours: week("10:00", "19:00", false) });
  await call("PUT", `/tenants/${id}/brand`, { color: B.color, tagline: B.tagline });
  await call("PUT", `/tenants/${id}/faqs`, { faqs: B.faqs.map(([question, answer]) => ({ question, answer })) });
  for (const [name, category, description, pricePaise] of B.items) await call("POST", `/tenants/${id}/catalog`, { name, category, description, pricePaise });
  for (const [name, k, minutes, advancePaise] of B.places) await call("POST", `/tenants/${id}/resources`, { name, kind: k, minutes, advancePaise });
  const lead = await call("POST", `/tenants/${id}/leads`, { name: B.person[0], phone: B.person[1] });
  await call("POST", `/tenants/${id}/bills`, { kind: "estimate", leadId: lead.id, title: B.bill[0], lines: B.bill[1].map(([name, qty, pricePaise]) => ({ name, qty, pricePaise })) });
  await call("POST", `/tenants/${id}/content`, { title: B.article[0], kind: "article", channel: "website", day: new Date().toISOString().slice(0, 10), body: B.article[1] });
  console.log(`Ready: ${site}/${B.slug}. Owner ${B.owner.slice(3)}. Use "${B.lends.slice(5)}" as the shop name in npm run event (it stood for ${old.name} before).`);
}
