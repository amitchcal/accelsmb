import { z } from "zod";
import { ESTIMATE_FEATURES, SWITCH_KEYS, type SwitchKey } from "./switches.ts";
import { domainText, type Feature, type Locale, type ModuleFlags } from "./domain.ts";
import { MEDIUMS, type Medium } from "./growth.ts";
import { phoneSchema, profileSchema, type BusinessProfile } from "./schemas.ts";

const words = (max: number, min = 1) => z.string().trim().min(min).max(max);
const paise = z.number().int().min(0).max(100_000_000_00);
const count = z.number().int().min(0).max(1_000_000);
const web = z.string().trim().max(300).transform((v, ctx) => {
  if (!v) return "";
  const s = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  if (!URL.canParse(s) || !domainText(new URL(s).hostname)) { ctx.addIssue({ code: "custom", message: "Enter a web address such as example.in" }); return z.NEVER; }
  return s;
});

/** A web address as a person would write it, made complete. null when it is not one. */
export const webAddress = (v: string): string | null => { const r = web.safeParse(v); return r.success && r.data ? r.data : null; };

// ---- Switches (OWN-03)
export const askSwitchSchema = z.object({ key: z.enum(SWITCH_KEYS as [SwitchKey, ...SwitchKey[]]) });
export interface SwitchesView { /** What is set. */ set: SwitchKey[]; /** What works, once dependencies are counted. */ on: SwitchKey[]; usual: SwitchKey[]; asked: SwitchKey[]; /** Not offered to this kind of business. */ closed: SwitchKey[]; /** Only the agency sees who changed what. */ changes: { key: SwitchKey; on: boolean; by: string; at: string }[] }

// ---- How a visitor arrived (GET-02)
export const VISIT_MEDIUMS = ["maps", "search", "ai", "ads", "qr", "cold", "referral", "social", "website", "other"] as const satisfies readonly Medium[];
export type VisitMedium = (typeof VISIT_MEDIUMS)[number];
export const visitSchema = z.object({ ref: z.string().max(1000).default(""), source: z.string().max(100).default(""), medium: z.string().max(100).default(""), /** Which page of the website. */ path: z.string().max(300).default(""), /** A further page in the same visit: the source is counted already. */ again: z.boolean().default(false) });
const AI = /(^|\.)(chatgpt\.com|chat\.openai\.com|openai\.com|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|claude\.ai|meta\.ai|grok\.com|you\.com)$/;
const SEARCH = /(^|\.)(google\.[a-z.]{2,6}|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org|search\.brave\.com|yandex\.(com|ru))$/;
const SOCIAL = /(^|\.)(facebook\.com|instagram\.com|youtube\.com|linkedin\.com|x\.com|twitter\.com|t\.co|threads\.net|whatsapp\.com|wa\.me|pinterest\.[a-z.]{2,6})$/;
/**
 * Which kind of place sent this visitor. Google shows its AI answers on the ordinary search page, so those visits count as search.
 * null means the visitor only moved around on the same site.
 */
export function classifyVisit(v: { ref: string; source: string; medium: string }, ownHost: string): VisitMedium | null {
  const source = v.source.toLowerCase(), medium = v.medium.toLowerCase();
  const host = URL.canParse(v.ref) ? new URL(v.ref).hostname.toLowerCase().replace(/^www\./, "") : "";
  if (/^(gmb|gbp|google[-_ ]?(my[-_ ]?)?business|google[-_ ]?maps|maps)$/.test(source) || /^(gmb|gbp|maps)$/.test(medium)) return "maps";
  if (AI.test(source)) return "ai";
  if (/^(cpc|ppc|paid|ads?|paid[-_ ]?(search|social))$/.test(medium)) return "ads";
  if (!host) return SOCIAL.test(source) || /^(facebook|instagram|youtube|linkedin|whatsapp)$/.test(source) ? "social" : "other";
  if (host === ownHost.replace(/^www\./, "")) return null;
  if (host.startsWith("maps.google.") || (/(^|\.)google\./.test(host) && new URL(v.ref).pathname.startsWith("/maps"))) return "maps";
  if (AI.test(host)) return "ai";
  // Gmail, Docs and the like are Google too, but nobody searched there.
  if (/^(mail|docs|drive|accounts|business|ads|classroom|calendar|meet|chat)\.google\./.test(host)) return "other";
  if (SEARCH.test(host)) return "search";
  if (SOCIAL.test(host)) return "social";
  return "website";
}

// ---- Being found (GET-01, GET-03)
export const detailsSchema = profileSchema.pick({ phone: true, whatsapp: true, email: true, address: true, city: true, areas: true, about: true, mapsUrl: true, googleReviewUrl: true, hours: true });
export type Details = z.infer<typeof detailsSchema>;
export const SEARCH_PLACES = ["google", "maps", "chatgpt", "gemini", "perplexity", "other"] as const;
export type SearchPlace = (typeof SEARCH_PLACES)[number];
export const searchCheckSchema = z.object({ place: z.enum(SEARCH_PLACES), question: words(200, 3), found: z.boolean(), position: z.number().int().min(1).max(100).nullable().default(null), note: z.string().trim().max(500).default("") });
export interface SearchCheck { id: string; place: SearchPlace; question: string; found: boolean; position: number | null; note: string; checkedOn: string }
/** What people nearby are likely to type or ask. */
export function searchQuestions(word: string, city: string, areas: string[]): string[] {
  const out = [`${word} near me`];
  if (city) out.push(`best ${word} in ${city}`, `which ${word} in ${city} is open now`);
  for (const a of areas.slice(0, 4)) out.push(`${word} in ${a}`);
  if (city && areas[0]) out.push(`good ${word} near ${areas[0]}, ${city}`);
  return out.slice(0, 8);
}
export const DISCOVERY_CHECKS = ["live", "contact", "hours", "mapsLink", "areas", "about", "items", "questions", "photos", "reviewLink", "google", "site", "searched", "mapsTag"] as const;
export type DiscoveryCheckId = (typeof DISCOVERY_CHECKS)[number];
export interface DiscoveryView {
  url: string | null; checks: { id: DiscoveryCheckId; ok: boolean; /** Who can put it right. */ by: "owner" | "agency" }[]; details: Details; questions: string[]; searches: SearchCheck[];
  visits: { medium: VisitMedium; now: number; before: number }[]; site: { first: { at: string; score: number } | null; last: { at: string; score: number } | null };
}

// ---- Before and after (GET-04)
export const FIGURES = ["enquiries", "orders", "salesPaise", "missedCalls", "ratings"] as const;
export type Figure = (typeof FIGURES)[number];
/** Orders and sales mean nothing to a business that takes neither orders nor bills here. */
export const figuresShown = (m: Partial<ModuleFlags> | null) => FIGURES.filter((f) => (f !== "orders" || m?.ordering) && (f !== "salesPaise" || m?.ordering || m?.bills));
export type Figures = Partial<Record<Figure, number>>;
const figures = z.object({ enquiries: count.optional(), orders: count.optional(), salesPaise: paise.optional(), missedCalls: count.optional(), ratings: count.optional() });
export const baselineSchema = z.object({ figures: figures.default({}), targets: figures.default({}) });
export interface GrowthView {
  startedOn: string; /** The figures that mean something for this business. */ shown: Figure[]; before: Figures; targets: Figures; months: { month: string; complete: boolean; figures: Required<Figures> }[];
  funnel: { visits: number; enquiries: number; customers: number; repeat: number };
  sources: { medium: Medium | "unknown"; visits: number; enquiries: number; customers: number; salesPaise: number }[];
}
/** Fewer missed calls is better; more of everything else is. */
export const better = (f: Figure, before: number, now: number) => (now === before ? 0 : (f === "missedCalls") === now < before ? 1 : -1);

// ---- The audit of a business before it signs up (GET-05)
const yes = z.boolean().nullable().default(null);
export const AUDIT_QUESTIONS = ["mapsListed", "hoursRight", "foundSearch", "foundAi", "repliesFast", "ordersOnline", "asksRatings", "customerList", "comesBack", "knowsSource"] as const;
export type AuditQuestion = (typeof AUDIT_QUESTIONS)[number];
export const prospectAuditSchema = z.object({
  website: web.default(""), answers: z.object(Object.fromEntries(AUDIT_QUESTIONS.map((q) => [q, yes])) as Record<AuditQuestion, typeof yes>),
  googleRating: z.number().min(1).max(5).nullable().default(null), googleReviews: count.nullable().default(null),
  figures: figures.default({}), averageOrderPaise: paise.nullable().default(null), targets: figures.default({}), note: z.string().trim().max(1000).default(""),
});
export type ProspectAnswers = z.output<typeof prospectAuditSchema>;
export type AuditPointId = AuditQuestion | "website" | "siteScore" | "manyRatings" | "missedCalls";
export interface AuditPoint { id: AuditPointId; state: "good" | "missing" | "unknown"; value: number | null; /** The feature that puts it right. */ fix: SwitchKey }
/** Every line comes from an answer or a measurement. What nobody checked stays "unknown" and is left out of the score. */
export function auditPoints(a: ProspectAnswers, siteScore: number | null): AuditPoint[] {
  const s = (v: boolean | null): AuditPoint["state"] => (v === null ? "unknown" : v ? "good" : "missing"), q = (id: AuditQuestion, fix: SwitchKey): AuditPoint => ({ id, state: s(a.answers[id]), value: null, fix });
  return [
    { id: "website", state: a.website ? "good" : "missing", value: null, fix: "website" },
    { id: "siteScore", state: a.website && siteScore !== null ? s(siteScore >= 70) : "unknown", value: siteScore, fix: "website" },
    q("mapsListed", "google"), q("hoursRight", "discovery"), q("foundSearch", "discovery"), q("foundAi", "discovery"),
    { id: "manyRatings", state: a.googleReviews === null ? "unknown" : s(a.googleReviews >= 50), value: a.googleReviews, fix: "reviews" }, q("asksRatings", "reviews"),
    q("repliesFast", "chatbot"), { id: "missedCalls", state: a.figures.missedCalls === undefined ? "unknown" : s(a.figures.missedCalls === 0), value: a.figures.missedCalls ?? null, fix: "voice" },
    q("ordersOnline", "ordering"), q("customerList", "crm"), q("comesBack", "campaigns"), q("knowsSource", "links"),
  ];
}
export const auditScore = (p: AuditPoint[]) => { const known = p.filter((x) => x.state !== "unknown"); return known.length ? Math.round((known.filter((x) => x.state === "good").length / known.length) * 100) : null; };
/** The most the missed calls could have been worth, if every caller had bought once. Nothing is promised. */
export const missedValue = (a: Pick<ProspectAnswers, "figures" | "averageOrderPaise">) => (a.figures.missedCalls && a.averageOrderPaise ? a.figures.missedCalls * a.averageOrderPaise : null);
export interface ProspectAudit { id: string; token: string; createdAt: string; expiresAt: string; answers: ProspectAnswers; siteScore: number | null; siteFaults: string[]; siteProblem: string | null }

// ---- Companies and other organisations (COR-01 to COR-06)
export const ORG_KINDS = ["office", "school", "hospital", "housing", "events", "government", "club", "other"] as const;
export type OrgKind = (typeof ORG_KINDS)[number];
export const ORG_STAGES = ["new", "contacted", "replied", "quoted", "won", "lost"] as const;
export type OrgStage = (typeof ORG_STAGES)[number];
export const TOUCH_KINDS = ["call", "email", "visit", "message", "reply"] as const;
export type TouchKind = (typeof TOUCH_KINDS)[number];
const orgFields = {
  name: words(160, 2), kind: z.enum(ORG_KINDS), contact: z.string().trim().max(120), phone: z.union([z.literal(""), phoneSchema]), email: z.union([z.literal(""), z.email().transform((e) => e.toLowerCase())]),
  website: web, area: z.string().trim().max(120), headcount: z.number().int().min(1).max(1_000_000).nullable(), notes: z.string().trim().max(4000),
};
export const organisationSchema = z.object({ ...orgFields, kind: orgFields.kind.default("office"), contact: orgFields.contact.default(""), phone: orgFields.phone.default(""), email: orgFields.email.default(""), website: orgFields.website.default(""), area: orgFields.area.default(""), headcount: orgFields.headcount.default(null), notes: orgFields.notes.default("") });
export const updateOrganisationSchema = z.object({ ...orgFields, stage: z.enum(ORG_STAGES), nextOn: z.iso.date().nullable(), doNotContact: z.boolean() }).partial();
export const touchSchema = z.object({ kind: z.enum(TOUCH_KINDS), note: z.string().trim().max(1000).default(""), nextOn: z.iso.date().nullable().default(null) });
export interface Organisation { id: string; name: string; kind: OrgKind; contact: string; phone: string | null; email: string | null; emailFrom: string | null; website: string | null; area: string; headcount: number | null; distanceKm: number | null; stage: OrgStage; nextOn: string | null; doNotContact: boolean; notes: string; source: "manual" | "csv" | "osm" | "website"; createdAt: string; lastTouchAt: string | null; enquiries: number; salesPaise: number }
export interface OrganisationDetail extends Organisation { touches: { id: string; kind: TouchKind; note: string; by: string | null; at: string }[]; mails: { id: string; subject: string; status: MailStatus; at: string }[]; leads: { id: string; name: string; createdAt: string }[] }
export type MailStatus = "sending" | "sent" | "test" | "failed" | "bounced";

export const finderSchema = z.object({ kinds: z.array(z.enum(ORG_KINDS)).min(1).max(8), radiusKm: z.number().int().min(1).max(15).default(5) });
export interface FoundOrganisation { outsideId: string; name: string; kind: OrgKind; phone: string; email: string; emailFrom: string; website: string; area: string; distanceKm: number; /** Already on the list. */ known: boolean }
export const addFoundSchema = z.object({ kinds: finderSchema.shape.kinds, radiusKm: finderSchema.shape.radiusKm, ids: z.array(z.string().max(60)).min(1).max(100) });

export const criteriaSchema = z.object({ kinds: z.array(z.enum(ORG_KINDS)).default([]), maxKm: z.number().min(1).max(100).nullable().default(null), minHeadcount: z.number().int().min(1).nullable().default(null), area: z.string().trim().max(120).default("") });
export type Criteria = z.infer<typeof criteriaSchema>;
export const outreachSchema = z.object({ name: words(80, 2), criteria: criteriaSchema, steps: z.array(z.object({ afterDays: z.number().int().min(0).max(30), subject: words(150, 3), body: words(3000, 40) })).min(1).max(3) })
  .refine((v) => v.steps.every((s, i) => (i === 0 ? s.afterDays === 0 : s.afterDays >= 3)), { message: "Leave at least 3 days between letters", path: ["steps"] });
export interface OutreachCampaign { id: string; name: string; criteria: Criteria; steps: { afterDays: number; subject: string; body: string }[]; status: "draft" | "running" | "paused" | "done"; pausedWhy: "bounces" | "mailbox" | "owner" | null; approvedBy: string | null; createdAt: string; matching: number; counts: { people: number; sent: number; replied: number; stopped: number; bounced: number; won: number } }
export const outreachMoveSchema = z.object({ to: z.enum(["running", "paused"]) });
/** Only the two usual ports: 465 is locked from the start, 587 locks before the password is sent. */
export const mailboxSchema = z.object({ fromName: words(80, 2), fromEmail: z.email().transform((e) => e.toLowerCase()), smtpHost: z.string().trim().toLowerCase().refine(domainText, "Enter a mail server such as smtp.gmail.com"), smtpPort: z.union([z.literal(465), z.literal(587)]), imapHost: z.string().trim().toLowerCase().refine(domainText, "Enter a mail server such as imap.gmail.com"), username: words(200, 2), /** Left out to keep the one already stored. */ password: z.string().min(4).max(300).optional(), perDay: z.number().int().min(1).max(30) });
/** Free addresses are refused: their rules forbid this kind of mail, and one complaint would block a person's own account. */
export const FREE_MAIL = /@(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|rediffmail|icloud|aol|proton|protonmail|zohomail)\.[a-z.]+$/i;
export const WARM_DAYS = 14;
export const warmupSchema = z.object({ step: z.enum(["start", "finish"]) });
export interface OutreachView { mailbox: { fromName: string; fromEmail: string; smtpHost: string; smtpPort: number; imapHost: string; username: string; perDay: number; hasPassword: boolean; checkedAt: string | null; problem: string | null; /** The same domain as the business's everyday email. */ sameDomain: boolean; domain: { spf?: boolean; dmarc?: boolean }; warmFrom: string | null; warmDone: boolean; /** The first day the warm-up can be called finished. */ warmReadyOn: string | null } | null; practice: boolean; today: { sent: number; limit: number }; campaigns: OutreachCampaign[] }
/** Even after the warm-up, real letters start at 10 a day and rise by 5 each week, because mail companies distrust sudden volume. */
export const dailyLimit = (perDay: number, daysSinceFirst: number | null) => Math.min(perDay, 10 + 5 * Math.floor((daysSinceFirst ?? 0) / 7));
/** Sends on Monday to Saturday between 10 in the morning and 6 in the evening, Indian time. */
export function sendingTime(now: Date): boolean { const t = new Date(now.getTime() + 19_800_000), h = t.getUTCHours(); return t.getUTCDay() !== 0 && h >= 10 && h < 18; }
export const matches = (c: Criteria, o: Pick<Organisation, "kind" | "distanceKm" | "headcount" | "area">) =>
  (!c.kinds.length || c.kinds.includes(o.kind)) && (c.maxKm === null || (o.distanceKm !== null && o.distanceKm <= c.maxKm)) && (c.minHeadcount === null || (o.headcount ?? 0) >= c.minHeadcount) && (!c.area || o.area.toLowerCase().includes(c.area.toLowerCase()));

// ---- Ready letters. {{organisation}}, {{contact}}, {{business}}, {{link}} and {{phone}} are filled in for each one.
export const LETTERS = ["first", "second", "third", "call", "visit"] as const;
export type Letter = (typeof LETTERS)[number];
const OFFER: Record<(typeof ESTIMATE_FEATURES)[number] | "plain", [string, string, string, string]> = {
  catering: ["office lunches, meetings and parties", "ऑफ़िस के लंच, मीटिंग और पार्टी", "অফিসের লাঞ্চ, মিটিং ও পার্টি", "office lunch, meeting aur party"],
  gifting: ["festival gifts and boxes for staff and clients", "स्टाफ़ और ग्राहकों के लिए त्योहार के उपहार", "কর্মী ও ক্লায়েন্টদের উৎসবের উপহার", "staff aur clients ke liye tyohaar ke gifts"],
  bridal: ["events and group bookings", "कार्यक्रम और ग्रुप बुकिंग", "অনুষ্ঠান ও গ্রুপ বুকিং", "events aur group booking"],
  tests: ["health check-ups for your team", "आपकी टीम की स्वास्थ्य जाँच", "আপনার টিমের স্বাস্থ্য পরীক্ষা", "aapki team ka health check-up"],
  plain: ["orders for your organisation", "आपकी संस्था के ऑर्डर", "আপনার প্রতিষ্ঠানের অর্ডার", "aapke organisation ke orders"],
};
const LETTER_TEXT: Record<Letter, [string, string][]> = {
  first: [
    ["{{offer}} for {{organisation}}", "Hello {{contact}},\n\nI am writing from {{business}}, close to you. We take {{offer}}.\n\nTell us the date, the number of people and your budget, and we will send a price in writing: {{link}}\n\nIf someone else looks after this, could you please pass it on? You can also call us on {{phone}}.\n\nThank you,\n{{business}}"],
    ["{{organisation}} के लिए {{offer}}", "नमस्ते {{contact}},\n\nमैं {{business}} से लिख रहा/रही हूँ, हम आपके पास ही हैं। हम {{offer}} के ऑर्डर लेते हैं।\n\nतारीख़, लोगों की संख्या और बजट बताएँ, हम लिखित में दाम भेज देंगे: {{link}}\n\nअगर यह काम कोई और देखता है तो कृपया उन्हें भेज दें। आप {{phone}} पर कॉल भी कर सकते हैं।\n\nधन्यवाद,\n{{business}}"],
    ["{{organisation}}-এর জন্য {{offer}}", "নমস্কার {{contact}},\n\nআমি {{business}} থেকে লিখছি, আমরা আপনার কাছেই আছি। আমরা {{offer}}-এর অর্ডার নিই।\n\nতারিখ, লোকসংখ্যা ও বাজেট জানান, আমরা লিখিত দাম পাঠিয়ে দেব: {{link}}\n\nঅন্য কেউ এই কাজ দেখলে দয়া করে তাঁকে পাঠিয়ে দিন। {{phone}} নম্বরে ফোনও করতে পারেন।\n\nধন্যবাদ,\n{{business}}"],
    ["{{organisation}} ke liye {{offer}}", "Namaste {{contact}},\n\nMain {{business}} se likh raha/rahi hoon, hum aapke paas hi hain. Hum {{offer}} ke orders lete hain.\n\nDate, logon ki ginti aur budget batayein, hum likhkar daam bhej denge: {{link}}\n\nAgar yeh kaam koi aur dekhta hai to please unhein bhej dein. Aap {{phone}} par call bhi kar sakte hain.\n\nDhanyavaad,\n{{business}}"],
  ],
  second: [
    ["A price for your next event at {{organisation}}", "Hello {{contact}},\n\nI wrote a few days ago about {{offer}}. If you have a date in mind, send it with the number of people and we will reply with a price: {{link}}\n\nIf this is not useful, just reply \"no\" and we will not write again.\n\nThank you,\n{{business}}"],
    ["{{organisation}} के अगले कार्यक्रम का दाम", "नमस्ते {{contact}},\n\nकुछ दिन पहले मैंने {{offer}} के बारे में लिखा था। कोई तारीख़ हो तो लोगों की संख्या के साथ भेज दें, हम दाम बता देंगे: {{link}}\n\nज़रूरत न हो तो बस \"नहीं\" लिख दें, हम फिर नहीं लिखेंगे।\n\nधन्यवाद,\n{{business}}"],
    ["{{organisation}}-এর পরের অনুষ্ঠানের দাম", "নমস্কার {{contact}},\n\nকয়েক দিন আগে {{offer}} নিয়ে লিখেছিলাম। কোনো তারিখ থাকলে লোকসংখ্যা সহ জানান, আমরা দাম জানিয়ে দেব: {{link}}\n\nদরকার না হলে শুধু \"না\" লিখুন, আমরা আর লিখব না।\n\nধন্যবাদ,\n{{business}}"],
    ["{{organisation}} ke agle event ka daam", "Namaste {{contact}},\n\nKuch din pehle maine {{offer}} ke baare mein likha tha. Koi date ho to logon ki ginti ke saath bhej dein, hum daam bata denge: {{link}}\n\nZaroorat na ho to bas \"nahi\" likh dein, hum phir nahi likhenge.\n\nDhanyavaad,\n{{business}}"],
  ],
  third: [
    ["Last note from {{business}}", "Hello {{contact}},\n\nThis is my last note about {{offer}}. If you ever need it, our price page is here: {{link}}\n\nOur number is {{phone}}.\n\nThank you,\n{{business}}"],
    ["{{business}} का आख़िरी संदेश", "नमस्ते {{contact}},\n\n{{offer}} के बारे में यह मेरा आख़िरी संदेश है। कभी ज़रूरत हो तो दाम यहाँ पूछें: {{link}}\n\nहमारा नंबर {{phone}} है।\n\nधन्यवाद,\n{{business}}"],
    ["{{business}}-এর শেষ চিঠি", "নমস্কার {{contact}},\n\n{{offer}} নিয়ে এটাই আমার শেষ চিঠি। কখনও দরকার হলে এখানে দাম জানতে চান: {{link}}\n\nআমাদের নম্বর {{phone}}।\n\nধন্যবাদ,\n{{business}}"],
    ["{{business}} ka aakhri message", "Namaste {{contact}},\n\n{{offer}} ke baare mein yeh mera aakhri message hai. Kabhi zaroorat ho to daam yahan poochein: {{link}}\n\nHamara number {{phone}} hai.\n\nDhanyavaad,\n{{business}}"],
  ],
  call: [
    ["What to say on the phone", "\"Hello, I am calling from {{business}}, close to your office. We take {{offer}}. May I ask who looks after this at {{organisation}}?\"\n\nThen ask: how often do you order, for how many people, and who do you use now?\n\nOffer: \"May I send one price for your next date?\" Write down the name, the email and the date.\n\nIf they say no: thank them, and mark \"Do not contact\"."],
    ["फ़ोन पर क्या कहें", "\"नमस्ते, मैं {{business}} से बोल रहा/रही हूँ, आपके दफ़्तर के पास। हम {{offer}} के ऑर्डर लेते हैं। {{organisation}} में यह काम कौन देखता है?\"\n\nफिर पूछें: कितनी बार मँगाते हैं, कितने लोगों के लिए, और अभी किससे?\n\nकहें: \"क्या मैं अगली तारीख़ के लिए एक दाम भेज दूँ?\" नाम, ईमेल और तारीख़ लिख लें।\n\nमना करें तो धन्यवाद कहें और \"संपर्क न करें\" लगा दें।"],
    ["ফোনে কী বলবেন", "\"নমস্কার, আমি {{business}} থেকে বলছি, আপনার অফিসের কাছেই। আমরা {{offer}}-এর অর্ডার নিই। {{organisation}}-এ এই কাজ কে দেখেন?\"\n\nতারপর জিজ্ঞেস করুন: কত ঘন ঘন অর্ডার দেন, কত জনের জন্য, এখন কার থেকে নেন?\n\nবলুন: \"পরের তারিখের জন্য একটা দাম পাঠাব?\" নাম, ইমেল ও তারিখ লিখে নিন।\n\nনা বললে ধন্যবাদ দিন ও \"যোগাযোগ নয়\" চিহ্ন দিন।"],
    ["Phone par kya kahein", "\"Namaste, main {{business}} se bol raha/rahi hoon, aapke office ke paas. Hum {{offer}} ke orders lete hain. {{organisation}} mein yeh kaam kaun dekhta hai?\"\n\nPhir poochein: kitni baar mangaate hain, kitne logon ke liye, aur abhi kisse?\n\nKahein: \"Kya main agli date ke liye ek daam bhej doon?\" Naam, email aur date likh lein.\n\nMana karein to dhanyavaad kahein aur \"Contact na karein\" laga dein."],
  ],
  visit: [
    ["A letter to leave at the front desk", "To: the person who looks after events and staff welfare, {{organisation}}\n\n{{business}} is close to you and takes {{offer}}.\n\nFor a written price, open {{link}} or call {{phone}}. Please tell us the date, the number of people and your budget.\n\n{{business}}"],
    ["रिसेप्शन पर देने का पत्र", "सेवा में: कार्यक्रम और स्टाफ़ सुविधा देखने वाले, {{organisation}}\n\n{{business}} आपके पास ही है और {{offer}} के ऑर्डर लेता है।\n\nलिखित दाम के लिए {{link}} खोलें या {{phone}} पर कॉल करें। तारीख़, लोगों की संख्या और बजट बताएँ।\n\n{{business}}"],
    ["রিসেপশনে দেওয়ার চিঠি", "প্রতি: অনুষ্ঠান ও কর্মী কল্যাণ যিনি দেখেন, {{organisation}}\n\n{{business}} আপনার কাছেই এবং {{offer}}-এর অর্ডার নেয়।\n\nলিখিত দামের জন্য {{link}} খুলুন বা {{phone}} নম্বরে ফোন করুন। তারিখ, লোকসংখ্যা ও বাজেট জানান।\n\n{{business}}"],
    ["Reception par dene ka letter", "To: events aur staff welfare dekhne wale, {{organisation}}\n\n{{business}} aapke paas hi hai aur {{offer}} ke orders leta hai.\n\nLikhit daam ke liye {{link}} kholein ya {{phone}} par call karein. Date, logon ki ginti aur budget batayein.\n\n{{business}}"],
  ],
};
/** The offer in the letter follows what the business can quote for. The other blanks stay, to be filled for each organisation. */
export function letter(kind: Letter, locale: Locale, features: readonly Feature[]): { subject: string; body: string } {
  const i = ({ en: 0, hi: 1, bn: 2, hinglish: 3 } as const)[locale], offer = OFFER[ESTIMATE_FEATURES.find((f) => features.includes(f)) ?? "plain"][i];
  const [subject, body] = LETTER_TEXT[kind][i]!, put = (s: string) => s.replaceAll("{{offer}}", offer);
  const s = put(subject);
  return { subject: s[0]!.toUpperCase() + s.slice(1), body: put(body) };
}
export function fillLetter(s: string, v: { organisation: string; contact: string; business: string; link: string; phone: string }): string {
  return s.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, k: string) => (k in v ? v[k as keyof typeof v] : all)).replace(/ +([,!])/g, "$1").replace(/[ \t]+\n/g, "\n");
}

export const isMedium = (v: unknown): v is Medium => (MEDIUMS as readonly unknown[]).includes(v);
export const profileOf = (d: Details, old: BusinessProfile): BusinessProfile => ({ ...old, ...d });
