// Plays the part of WhatsApp, the phone line, a lead website, a till and the clock, for a site started with "npm run practice".
import { createHmac, randomUUID } from "node:crypto";
const SITE = "http://localhost:3000/api/v1", KEY = "practice-only";
const SHOPS = ["biryani", "clinic", "coaching", "finance", "grocer", "gym", "lab", "pharmacy", "restaurant", "salon", "sweets"];
const help = `
  npm run event -- say biryani 9830000001 "What is the price of Chicken Biryani?"     a WhatsApp message from a customer
  npm run event -- missed biryani 9830000002                                         a call nobody answered
  npm run event -- call salon 9830000003 "Wants a haircut on Sunday"                 a call the AI answered, with its summary
  npm run event -- time "2026-12-28 12:00"                                           do the timed work as if it were this time in India
  Shops: ${SHOPS.join(", ")}
`;
const [what, ...rest] = process.argv.slice(2);
const send = async (path, body, headers = { "x-accelsmb-secret": KEY }) => {
  const res = await fetch(SITE + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }).catch(() => null);
  if (!res) { console.error('The practice site is not running. In another PowerShell window run: npm run practice'); process.exit(1); }
  const text = await res.text();
  if (!res.ok) { console.error(`Refused (${res.status}). This only works with a site started by: npm run practice`); process.exit(1); }
  return text;
};
const phone = (p) => { const d = (p ?? "").replace(/\D/g, "").slice(-10); if (!/^[6-9]\d{9}$/.test(d)) { console.error("Give a 10-digit mobile number that starts with 6, 7, 8 or 9."); process.exit(1); } return `91${d}`; };
const shop = (s) => { const i = SHOPS.indexOf(s); if (i < 0) { console.error(`Choose one of: ${SHOPS.join(", ")}`); process.exit(1); } return 10 + i; };

if (what === "say" && rest[2]) {
  const n = shop(rest[0]), from = phone(rest[1]), id = `practice.${randomUUID()}`;
  const body = JSON.stringify({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: `90000000000${n}` }, contacts: [{ wa_id: from, profile: { name: `Practice ${from.slice(-4)}` } }], messages: [{ id, from, type: "text", text: { body: rest.slice(2).join(" ") } }] } }] }] });
  await send("/webhooks/whatsapp", body, { "x-hub-signature-256": `sha256=${createHmac("sha256", KEY).update(body).digest("hex")}` });
  console.log("The message arrived. Open Inbox to see it and the answer.");
} else if (what === "missed" && rest[1]) {
  await send("/webhooks/voice/missed", { callId: `practice-${randomUUID()}`, from: `+${phone(rest[1])}`, to: `+9160000009${shop(rest[0])}` });
  console.log("The missed call was recorded. Open Customers to see it.");
} else if (what === "call" && rest[2]) {
  const n = shop(rest[0]);
  await send("/webhooks/voice/bolna", { id: `practice-${randomUUID()}`, agent_id: `00000000-0000-4000-8000-0000000000${n}`, status: "completed", conversation_duration: 75, transcript: `Customer: ${rest.slice(2).join(" ")}`, summary: rest.slice(2).join(" "), total_cost: 5, telephony_data: { call_type: "inbound", from_number: `+${phone(rest[1])}`, to_number: `+9160000009${n}` } });
  console.log("The answered call was recorded. Open Customers to see it.");
} else if (what === "time" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(rest[0] ?? "")) {
  const out = JSON.parse(await send(`/jobs/run?at=${encodeURIComponent(`${rest[0].replace(" ", "T")}:00+05:30`)}`, {})), done = Object.entries(out.data ?? out).filter(([, n]) => n > 0);
  console.log(done.length ? `Done: ${done.map(([k, n]) => `${k} ${n}`).join(", ")}` : "Nothing was due at that time.");
} else { console.log(help); process.exitCode = 1; }
