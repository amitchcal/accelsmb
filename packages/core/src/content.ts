import { z } from "zod";
import { DAYS, LOCALES, formatPaise, hasFeature, type Day, type Locale, type ModuleFlag, type ModuleFlags, type Vertical } from "./domain.ts";
import { resolveOutlet, distanceKm, type OutletArea, type Point } from "./geofence.ts";
import { healthClaims, HEALTH_RULES } from "./health-claims.ts";
import type { Hours } from "./schemas.ts";
import type { Topic } from "./topics.ts";

// Organic content (ORG-03 to ORG-06): planning, drafting, the client's approval, and a pack that a person posts by hand.

// ---- Switches
/** Each part works only while "content" itself is on. A part joins this list when it does something. */
export const CONTENT_PARTS = ["content_social", "content_google_posts", "content_articles", "content_areas", "content_search_results"] as const satisfies readonly ModuleFlag[];
export type ContentPart = (typeof CONTENT_PARTS)[number];
/** The one place that decides whether a part is on. Health businesses wait until a lawyer has confirmed the list of claims (ORG-15). */
export const contentOn = (t: { modules: Partial<ModuleFlags>; vertical: Vertical }, part?: ContentPart) => contentAllowed(t.vertical) && t.modules.content === true && (!part || t.modules[part] === true);
export const isHealth = (v: Vertical) => hasFeature(v, "prescriptions");
export const contentAllowed = (v: Vertical) => !isHealth(v) || HEALTH_RULES.confirmedOn !== null;

// ---- One piece of content
export const CONTENT_KINDS = ["post", "story", "article", "area"] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];
export const CONTENT_CHANNELS = ["instagram", "facebook", "google", "whatsapp_status", "website"] as const;
export type ContentChannel = (typeof CONTENT_CHANNELS)[number];
export const CONTENT_STATUSES = ["idea", "draft", "waiting", "approved", "published", "failed", "declined", "cancelled"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
/** What each place takes: the longest text, the kinds, and whether a photo is a must. */
export const CHANNEL_RULES: Record<ContentChannel, { part: ContentPart; most: number; kinds: readonly ContentKind[]; photo: boolean }> = {
  instagram: { part: "content_social", most: 2200, kinds: ["post", "story"], photo: true },
  facebook: { part: "content_social", most: 5000, kinds: ["post", "story"], photo: false },
  google: { part: "content_google_posts", most: 1500, kinds: ["post"], photo: false },
  whatsapp_status: { part: "content_social", most: 700, kinds: ["story"], photo: false },
  website: { part: "content_articles", most: 20_000, kinds: ["article", "area"], photo: false },
};
export const partOf = (channel: ContentChannel, kind: ContentKind): ContentPart => (kind === "area" ? "content_areas" : CHANNEL_RULES[channel].part);
/** The types this client may plan, for each place. A place with none is left out. */
export const choicesFor = (t: { modules: Partial<ModuleFlags>; vertical: Vertical }) => CONTENT_CHANNELS.map((channel) => ({ channel, kinds: CHANNEL_RULES[channel].kinds.filter((k) => contentOn(t, partOf(channel, k))) })).filter((c) => c.kinds.length > 0);

/** Places the app can post to by itself once the client has connected them. Stories are still posted by hand. */
export const canSend = (channel: ContentChannel, kind: ContentKind) => kind === "post" && channel !== "whatsapp_status" && channel !== "website";
export const MOST_PHOTOS = 10;

// ---- Languages (ORG-14)
/** The language codes that browsers and search engines know. */
export const LANGUAGE_CODES: Record<Locale, string> = { en: "en", hi: "hi", bn: "bn", hinglish: "hi-Latn" };
const LETTERS: Partial<Record<Locale, RegExp>> = { hi: /[\u0900-\u097F]/gu, bn: /[\u0980-\u09FF]/gu };
/** These are read by a person who knows the language before the client sees them. */
export const needsReader = (l: Locale) => LETTERS[l] !== undefined;
/** Whether at least half of the letters are in the script of the language. Names of items often stay in Latin letters. */
export function rightScript(l: Locale, words: string): boolean {
  const own = LETTERS[l], all = words.replace(LIVE, " ").match(/[\p{L}\p{M}]/gu)?.length ?? 0;
  return !own || all === 0 || (words.replace(LIVE, " ").match(own)?.length ?? 0) * 2 >= all;
}

/** Late means its day has passed and it is still not out. */
export const isLate = (c: { status: ContentStatus; day: string }, today: string) => c.day < today && ["idea", "draft", "waiting", "approved", "failed"].includes(c.status);

const text = (max: number) => z.string().trim().max(max);
export const contentSchema = z.object({ title: text(120).min(2), kind: z.enum(CONTENT_KINDS), channel: z.enum(CONTENT_CHANNELS), day: z.iso.date(), notes: text(1000).default(""), body: text(20_000).default(""), locale: z.enum(LOCALES).optional() });
export const copyContentSchema = z.object({ channel: z.enum(CONTENT_CHANNELS), locale: z.enum(LOCALES), day: z.iso.date().optional() });
export const readContentSchema = z.object({ version: z.number().int().min(1), name: text(80).min(2) });
export const contentSettingsSchema = z.object({ locales: z.array(z.enum(LOCALES)).max(4), autoPost: z.boolean(), reviewerId: z.uuid().nullable().default(null), reviewerTitle: text(120).default("") });
/** The place an area page is about, and what is true only there. */
export const areaSchema = z.object({ name: text(80).min(2), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), facts: z.array(text(200).min(3)).max(12).default([]) });
export type ContentArea = z.infer<typeof areaSchema>;
export const slugText = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
const slug = z.string().trim().toLowerCase().max(70).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use small letters, digits and hyphens");
export const updateContentSchema = z.object({ title: text(120).min(2), kind: z.enum(CONTENT_KINDS), channel: z.enum(CONTENT_CHANNELS), day: z.iso.date(), notes: text(1000), body: text(20_000), slug, description: text(160), author: text(80), area: areaSchema, linkTarget: z.enum(["site", "order", "book"]) }).partial();
/** `more` adds the photo after those that are there; without it, the photo takes the first place. */
const more = z.boolean().default(false);
export const contentPhotoSchema = z.union([
  z.object({ data: z.base64().max(11_000_000, "Choose a picture under 8 MB"), alt: text(160).min(2, "Describe the picture in a few words"), more }),
  z.object({ mediaId: z.uuid(), more }),
  z.object({ photoId: z.uuid(), more }),
]);
export const dropPhotoSchema = z.object({ photoId: z.uuid().optional() });
export const PHOTO_LABELS = ["item", "outlet", "area", "other"] as const;
export type PhotoLabel = (typeof PHOTO_LABELS)[number];
/** A photo from the client. Without the permission, and the agreement of anyone in it, it cannot be saved. */
export const sharePhotoSchema = z.object({
  data: z.base64().max(11_000_000, "Choose a picture under 8 MB"), alt: text(160).min(2, "Describe the picture in a few words"), kind: z.enum(PHOTO_LABELS), label: text(120).default(""),
  permission: z.literal(true, "Confirm that we may use this photo"), hasPeople: z.boolean(), peopleAgreed: z.boolean().default(false),
}).refine((v) => !v.hasPeople || v.peopleAgreed, { path: ["peopleAgreed"], message: "Ask the people in the photo first" }).refine((v) => v.kind === "other" || !!v.label, { path: ["label"], message: "Choose what the photo is of" });
export const visitSchema = z.object({ path: z.string().max(300), from: z.string().max(300).default("") });
/** Only the host is looked at. Assistants that answer questions with links count as search as well. */
const SEARCH = /(^|\.)(google\.[a-z.]{2,6}|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org|search\.brave\.com|yandex\.[a-z]{2,3}|chatgpt\.com|perplexity\.ai|copilot\.microsoft\.com)$/;
/** A visit from Gmail, Maps or another Google product is not a search. */
export const fromSearch = (referrer: string) => { try { const host = new URL(referrer).hostname.toLowerCase(); return SEARCH.test(host) && !/^(mail|maps|docs|drive|accounts|business|ads|classroom|calendar|meet|chat)\./.test(host); } catch { return false; } };
/** The version is part of the answer, so that a yes always belongs to the words the person really saw. */
const version = z.object({ id: z.uuid(), version: z.number().int().min(1) });
export const openContentSchema = z.object({ version: z.number().int().min(1) });
export const decideContentSchema = z.object({ pieces: z.array(version).min(1).max(50), approve: z.boolean(), note: text(500).default("") });
export const postedSchema = z.object({ url: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).default("") });

// ---- What a draft may say
export interface ContentFacts {
  about: string; address: string; city: string; phone: string; hours: Hours;
  items: { name: string; description: string; prices: { label: string; paise: number }[]; rx?: boolean }[];
  offers: { code: string; label: string; kind: "percent" | "flat"; value: number; minOrderPaise: number; maxDiscountPaise: number | null; lastDay: string | null }[];
  faqs: { question: string; answer: string }[];
  /** Charges the app works out itself, such as the delivery fee to the area a page is about. */
  fees?: { text: string; paise: number }[];
  /** Set for clinics, pharmacies and labs, whose words are also checked for claims. */
  health?: boolean;
}
export type FactKind = "business" | "item" | "offer" | "hours" | "faq" | "note";
export interface Fact { kind: FactKind; text: string }
export type ProblemKind = "price" | "offer" | "hours" | "fixed_price" | "claim";
export interface ContentProblem { kind: ProblemKind; found: string }

const DAY_WORDS: Record<Day, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const clock = (t: string) => { const [h, m] = t.split(":").map(Number) as [number, number]; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`; };
const itemLine = (i: ContentFacts["items"][number]) => `${i.name}: ${i.prices.map((p) => `${p.label ? `${p.label} ` : ""}${formatPaise(p.paise)}`).join(", ")}${i.description ? `. ${i.description}` : ""}`;
const offerLine = (o: ContentFacts["offers"][number]) => `Code ${o.code}: ${o.kind === "percent" ? `${o.value}% off` : `${formatPaise(o.value)} off`}, ${o.label}${o.minOrderPaise ? `, on orders from ${formatPaise(o.minOrderPaise)}` : ""}${o.maxDiscountPaise ? `, up to ${formatPaise(o.maxDiscountPaise)}` : ""}${o.lastDay ? `, until ${o.lastDay}` : ""}`;
const hoursLine = (h: Hours) => DAYS.filter((d) => h[d] !== undefined).map((d) => `${DAY_WORDS[d]} ${h[d] ? (h[d].open === h[d].close ? "open 24 hours" : `${clock(h[d].open)} to ${clock(h[d].close)}`) : "closed"}`).join("; ");

/** Everything the writer is given, one line each. */
export function factLines(f: ContentFacts, notes: string): Fact[] {
  const list: Fact[] = [];
  const add = (kind: FactKind, s: string) => { if (s.trim()) list.push({ kind, text: s.trim() }); };
  add("note", notes); add("business", f.about); add("business", [f.address, f.city].filter(Boolean).join(", ")); add("business", f.phone && `Phone ${f.phone}`);
  add("hours", hoursLine(f.hours));
  for (const i of f.items) add("item", itemLine(i));
  for (const o of f.offers) add("offer", offerLine(o));
  for (const q of f.faqs) add("faq", `${q.question} ${q.answer}`);
  return list;
}

const DIGITS = /[०-९০-৯]/g;
/** Hindi and Bengali digits become plain ones, and thousands commas go. */
const plain = (s: string) => s.replace(DIGITS, (d) => String(d.charCodeAt(0) - (d >= "০" ? 0x09e6 : 0x0966))).replace(/(\d),(?=\d{2,3}\b)/g, "$1");
const N = String.raw`(\d+(?:\.\d{1,2})?)`;
// Each finds an amount of money: with a sign or word before it, with a word after it, or the way prices are said aloud.
const MONEY = [new RegExp(String.raw`(?:₹|\brs\.?|\binr|\brupees?)\s*${N}`, "giu"), new RegExp(String.raw`${N}\s*(?:/-|₹|rs\b|inr\b|rupees?\b|rupaye\b|rupay\b|taka\b|रुपये|रुपए|रुपय|रु\.?|টাকা|রুপি)`, "giu"), new RegExp(String.raw`(?:\b(?:at|just|only)|@)\s*${N}(?![\d:.]*\s*(?:am|pm|a\.m|p\.m|baje|%|percent|o'clock|min|hour|day|km|outlets?|people))(?=[\s,.!)]|$)`, "giu"), new RegExp(String.raw`${N}\s+only\b`, "giu")];
const PERCENT = new RegExp(String.raw`${N}\s*(?:%|percent\b|per cent\b|प्रतिशत|फ़ीसदी|শতাংশ)`, "giu");
const OFFER_WORDS = /\b(?:off|discount|offer|sale|save|cashback|chhoot|flat)\b|छूट|ऑफ़र|ऑफर|ছাড়|ছাড়|অফার/iu;
const FREE_OFFERS = /\bbuy\s*(?:one|two|\d+)\s*,?\s*get\b[^.\n]*|\bbogo\b|\bhalf\s+price\b|\bfree\s+(?:delivery|gift|trial|dessert|drink|item)\b|मुफ़्त|मुफ्त|\bmuft\b|বিনামূল্যে|ফ্রি/giu;
const CODE = /(?:\bcodes?|\bcoupons?|कोड|কোড)\s*[:-]?\s*["'“]?([A-Z][A-Z0-9]{3,15}|[0-9]+[A-Z][A-Z0-9]*)\b/gu;
const TIME = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)(?![a-z])|\b([01]?\d|2[0-3]):([0-5]\d)\b|\b(\d{1,2})(?:[:.](\d{2}))?\s*(?:baje|बजे)|(?:সকাল|দুপুর|বিকেল|সন্ধ্যা|সন্ধে|রাত|ভোর)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(?:টা|টায়|টায়)?/giu;
const MORNING = /(?:সকাল|ভোর|सुबह|\bsubah)\s*$/iu, LATER = /(?:দুপুর|বিকেল|সন্ধ্যা|সন্ধে|दोपहर|शाम|\bdopahar|\bshaam|\bsham)\s*$/iu, NIGHT = /(?:রাত|रात|\braat)\s*$/iu;
/** The half of the day a word such as "raat" or "সকাল" points to, for an hour on a twelve-hour clock. */
function halfOf(before: string, h: number): "a" | "p" | undefined { return MORNING.test(before) ? "a" : LATER.test(before) ? "p" : NIGHT.test(before) ? (h === 12 || h < 6 ? "a" : "p") : undefined; }
const OPENING = /\b(?:open|opens|opening|close|closes|closing|closed|hours|timings?|khula|khulta|band|till|until)\b|खुल|बंद|समय|খোলা|বন্ধ|সময়/iu;
const ALL_DAY = /\b24\s*(?:x|\/|\*)\s*7\b|\b24\s*(?:hours|hrs|ghante)|24\s*(?:घंटे|ঘণ্টা)/iu;

const same = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase());
const minutes = (t: string) => { const [h, m] = t.split(":").map(Number) as [number, number]; return h * 60 + m; };

/**
 * Compares every price, offer and time in a draft with what the business has saved. It finds figures, not every
 * possible wording: an amount written out in words is left for the person who approves.
 */
export function checkContent(draft: string, facts: ContentFacts, notes = "", live = false): { used: Fact[]; problems: ContentProblem[] } {
  const used = new Map<string, Fact>(), problems = new Map<string, ContentProblem>();
  const use = (kind: FactKind, t: string) => used.set(`${kind}${t}`, { kind, text: t });
  const wrong = (kind: ProblemKind, found: string) => problems.set(`${kind}${found.trim()}`, { kind, found: found.trim() });
  const whole = plain(draft), noteTimes = new Set([...plain(notes).matchAll(TIME)].map((m) => m[0].toLowerCase().replace(/\s/g, "")));
  if (notes.trim()) use("note", notes.trim());
  if (facts.phone && whole.replace(/\D/g, "").includes(facts.phone.replace(/\D/g, "").slice(-10))) use("business", `Phone ${facts.phone}`);
  if ([facts.address, facts.city].some((x) => x && same(whole, x))) use("business", [facts.address, facts.city].filter(Boolean).join(", "));

  // The longest names go first, so that "Chicken Biryani Family Pack" is not taken for "Chicken Biryani".
  const byLength = [...facts.items].sort((a, b) => b.name.length - a.name.length);
  const named = (line: string) => { let rest = line.toLowerCase(); return byLength.filter((i) => { const n = plain(i.name).toLowerCase(); if (!rest.includes(n)) return false; rest = rest.split(n).join(" "); return true; }); };
  for (const i of named(whole)) use("item", itemLine(i));

  // A sentence is judged by the items it names. A sentence that names none may use any saved price.
  for (const line of whole.split(/\n|(?<=[!?।])\s|(?<!\brs)(?<=\.)\s+(?=\D)/iu)) {
    const items = named(line), prices = (items.length ? items : facts.items).flatMap((i) => i.prices.map((p) => ({ i, paise: p.paise })));
    const isOffer = OFFER_WORDS.test(line);
    for (const re of MONEY) for (const m of line.matchAll(re)) {
      const paise = Math.round(Number(m[1]) * 100), item = prices.find((p) => p.paise === paise);
      const offer = facts.offers.find((o) => (o.kind === "flat" && o.value === paise) || o.minOrderPaise === paise || o.maxDiscountPaise === paise);
      const fee = facts.fees?.find((f) => f.paise === paise);
      if (fee) use("business", fee.text); else if (item && live) wrong("fixed_price", m[0]); else if (item) use("item", itemLine(item.i)); else if (offer && (isOffer || !items.length)) use("offer", offerLine(offer)); else wrong(isOffer && !items.length ? "offer" : "price", m[0]);
    }
    if (isOffer) for (const m of line.matchAll(PERCENT)) { const offer = facts.offers.find((o) => o.kind === "percent" && o.value === Number(m[1])); if (offer) use("offer", offerLine(offer)); else wrong("offer", m[0]); }
    for (const m of line.matchAll(FREE_OFFERS)) { const offer = facts.offers.find((o) => same(o.label, m[0].trim())); if (offer) use("offer", offerLine(offer)); else wrong("offer", m[0]); }
    for (const m of line.matchAll(CODE)) { const offer = facts.offers.find((o) => o.code === m[1]); if (offer) use("offer", offerLine(offer)); else wrong("offer", m[1]!); }

    const opening = OPENING.test(line), days = DAYS.filter((d) => new RegExp(`\\b(?:${DAY_WORDS[d]}|${d})s?\\b`, "i").test(line)), open = (days.length ? days : DAYS).flatMap((d) => facts.hours[d] ?? []);
    if (ALL_DAY.test(line)) { if (open.some((h) => h.open === h.close)) use("hours", hoursLine(facts.hours)); else wrong("hours", ALL_DAY.exec(line)![0]); }
    for (const m of line.matchAll(TIME)) {
      const h = Number(m[1] ?? m[4] ?? m[6] ?? m[8]), min = Number(m[2] ?? m[5] ?? m[7] ?? m[9] ?? 0), half = m[3]?.[0]?.toLowerCase() ?? halfOf(line.slice(0, line.indexOf(String(h), m.index)), h % 12 || 12);
      // "11 baje" alone does not say morning or night, so either is accepted.
      const at = m[4] !== undefined ? h * 60 + min : (h % 12) * 60 + min + (half === "p" ? 720 : 0), either = m[4] === undefined && !half;
      const ok = open.some((x) => [x.open, x.close].some((t) => (either ? minutes(t) % 720 === at : minutes(t) === at)));
      if (ok) use("hours", hoursLine(facts.hours));
      // Any other time, such as when an event starts, has to be in the notes. Opening times never come from the notes.
      else if (opening || !noteTimes.has(m[0].toLowerCase().replace(/\s/g, ""))) wrong("hours", m[0]);
    }
  }
  if (facts.health) for (const found of healthClaims(draft, facts.items.filter((i) => i.rx).map((i) => i.name))) wrong("claim", found);
  return { used: [...used.values()], problems: [...problems.values()] };
}

// ---- Pages on the client's website
const LIVE = /\[price:\s*([^\]|]+?)\s*(?:\|\s*([^\]]+?)\s*)?\]/giu;
const priceOf = (items: ContentFacts["items"], name: string, size?: string) => { const i = items.find((x) => x.name.toLowerCase() === name.toLowerCase()); return i && (size ? i.prices.filter((p) => p.label.toLowerCase() === size.toLowerCase()) : i.prices); };
/** Puts today's saved price in place of each "[price: Chicken Biryani]". `none` is said for an item that is no longer sold. */
export const showPrices = (body: string, items: ContentFacts["items"], none: string) => body.replace(LIVE, (_, name: string, size?: string) => { const p = priceOf(items, name, size); return p?.length ? p.map((x) => `${!size && x.label ? `${x.label} ` : ""}${formatPaise(x.paise)}`).join(", ") : none; });
/** Turns a price written after an item's name into one that follows the catalogue. */
export function linkPrices(body: string, items: ContentFacts["items"]): string {
  const byLength = [...items].sort((a, b) => b.name.length - a.name.length);
  return body.split(/(\n|(?<=[!?।])\s|(?<!\brs)(?<=\.)\s+(?=\D))/iu).map((line) => {
    let rest = line.replace(LIVE, " ").toLowerCase();
    const named = byLength.filter((i) => { const n = i.name.toLowerCase(); if (!rest.includes(n)) return false; rest = rest.split(n).join(" "); return true; });
    return line.replace(/(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d{1,2})?)(?:\s*\/-)?/giu, (all, n: string) => {
      const paise = Math.round(Number(n.replace(/,/g, "")) * 100), hit = named.flatMap((i) => i.prices.filter((p) => p.paise === paise).map((p) => ({ i, p })))[0];
      return hit ? `[price: ${hit.i.name}${hit.p.label ? ` | ${hit.p.label}` : ""}]${/,$/.test(n) ? "," : ""}` : all;
    });
  }).join("");
}
/** The same check as for a post, and every item price must follow the catalogue. */
export function checkPage(text: string, facts: ContentFacts, notes = "") {
  const c = checkContent(text.replace(LIVE, " "), facts, notes, true);
  for (const m of text.matchAll(LIVE)) {
    if (!priceOf(facts.items, m[1]!, m[2])?.length) c.problems.push({ kind: "price", found: m[0] });
    else { const line = itemLine(facts.items.find((i) => i.name.toLowerCase() === m[1]!.toLowerCase())!); if (!c.used.some((u) => u.text === line)) c.used.push({ kind: "item", text: line }); }
  }
  return c;
}

export interface AreaService { how: "delivery" | "outlet" | "visit"; outlet: string; km: number; feePaise: number | null }
/** An outlet this near counts as being in the area. */
const NEAR_KM = 2, VISIT_KM = 15;
/** How the business really serves a place, or null when it does not. Nothing else makes an area page allowed. */
export function servesArea(at: Point, outlets: (OutletArea & { name: string; visits: boolean })[], delivers: boolean): AreaService | null {
  const found = delivers ? resolveOutlet(outlets, at) : null;
  if (found) return { how: "delivery", outlet: found.outlet.name, km: found.km, feePaise: found.feePaise };
  const near = outlets.flatMap((o) => (o.lat === null || o.lng === null ? [] : [{ o, km: distanceKm({ lat: o.lat, lng: o.lng }, at) }])).sort((a, b) => a.km - b.km);
  const shop = near[0], visit = near.find((n) => n.o.visits);
  if (shop && shop.km <= NEAR_KM) return { how: "outlet", outlet: shop.o.name, km: shop.km, feePaise: null };
  return visit && visit.km <= VISIT_KM ? { how: "visit", outlet: visit.o.name, km: visit.km, feePaise: null } : null;
}
export const LOCAL_FACTS = 3;
const flat = (s: string, names: string[]) => names.reduce((x, n) => x.split(n.toLowerCase()).join(" "), s.toLowerCase()).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
/** Facts that no other area page of this client uses. Changing only the area's name does not make a fact local. */
export const localFacts = (a: ContentArea, others: ContentArea[]) => { const names = [a.name, ...others.map((o) => o.name)], taken = new Set(others.flatMap((o) => o.facts.map((f) => flat(f, names).join(" ")))); return [...new Map(a.facts.map((f) => [flat(f, names).join(" "), f])).entries()].filter(([k]) => k && !taken.has(k)).map(([, f]) => f); };
/** How much of the shorter text is also in the other, from 0 to 1, by runs of four words and without the areas' names. */
export function sameShare(a: string, b: string, names: string[]): number {
  const runs = (s: string) => { const w = flat(s, names); return new Set(w.length < 4 ? [w.join(" ")] : w.slice(3).map((_, i) => w.slice(i, i + 4).join(" "))); };
  const x = runs(a), y = runs(b), [few, many] = x.size <= y.size ? [x, y] : [y, x];
  return few.size ? [...few].filter((r) => many.has(r)).length / few.size : 0;
}

export type NotReady = "empty" | "long" | "photo" | "facts" | "description" | "place" | "local" | "same" | "script" | "reader" | "reviewer";
/** Why a piece cannot go to the client yet; empty when it can. */
export function notReady(c: { body: string; channel: ContentChannel; hasPhoto: boolean; /** Not in the script of its language, or not yet read by a person who knows it. */ script?: boolean; reader?: boolean; /** A health business has not named who answers for its content. */ reviewer?: boolean; page?: { kind: ContentKind; description: string; served: boolean; localFacts: number; same: boolean } }, problems: ContentProblem[]): NotReady[] {
  const p = c.page, area = p?.kind === "area", r = CHANNEL_RULES[c.channel];
  return [...(!c.body.trim() ? ["empty" as const] : []), ...(c.body.length > r.most ? ["long" as const] : []), ...((r.photo || p?.kind === "article") && !c.hasPhoto ? ["photo" as const] : []), ...(p && !p.description.trim() ? ["description" as const] : []), ...(area && !p.served ? ["place" as const] : []),
    ...(area && p.localFacts < LOCAL_FACTS ? ["local" as const] : []), ...(area && p.same ? ["same" as const] : []), ...(problems.length ? ["facts" as const] : []), ...(c.script ? ["script" as const] : []), ...(c.reviewer ? ["reviewer" as const] : []),
    // Asked last, so that nobody reads words that must still change.
    ...(c.reader && c.body.trim() && !c.script && !problems.length ? ["reader" as const] : [])];
}

// ---- What the screens are given
export interface ContentPiece {
  id: string; title: string; kind: ContentKind; channel: ContentChannel; day: string; status: ContentStatus; late: boolean; version: number;
  /** Empty for people who only approve, until the piece is sent to them. */
  body: string; notes: string; photo: { id: string; alt: string } | null; /** The photos after the first. */ more: { id: string; alt: string }[];
  locale: Locale; /** Who read the words in their language, while those words are unchanged. */ readBy: string | null; linkTarget: "site" | "order" | "book"; weekly: boolean;
  /** Other pieces from the same idea: other places, and other languages. */
  family: { id: string; channel: ContentChannel; kind: ContentKind; locale: Locale; status: ContentStatus }[];
  /** What became of sending it to the connected page. "test" means nothing left this server. */
  sent: { state: "sending" | "sent" | "test" | "failed"; error: string; at: string } | null;
  opened: boolean; decisionNote: string; approvedBy: string | null; approvedAt: string | null; postedAt: string | null; postedUrl: string;
  used: Fact[]; problems: ContentProblem[]; notReady: NotReady[];
  /** Only for a page on the website. `shown` has today's prices filled in. */
  page: { slug: string; description: string; author: string; area: ContentArea | null; service: AreaService | null; shown: string; live: boolean; everLive: boolean; url: string } | null;
  /** The address that shows what this piece brought. Empty until it is made. */
  link: string;
}
export interface ContentView { pieces: ContentPiece[]; choices: { channel: ContentChannel; kinds: ContentKind[] }[]; /** Pages need the client's own domain. */ ownDomain: boolean; centre: Point | null; canWrite: boolean; budgetLeft: boolean; facts: Fact[]; photos: { id: string; alt: string }[];
  /** What the client has shared, what this week's request still lacks, and the names a photo can be labelled with. */
  library: SharedPhoto[]; ask: { kind: PhotoLabel; label: string }[]; canShare: boolean; labels: Record<Exclude<PhotoLabel, "other">, string[]>;
  locales: Locale[]; mainLocale: Locale; settings: ContentSettings | null; /** Places connected to the client's own accounts. */ /** Nothing leaves this server; sending is only tried. */ practice: boolean; connected: Partial<Record<ContentChannel, "ok" | "again">>; searchOn: boolean }
/** `people` are those who may be named as reviewer; only for health businesses. */
export interface ContentSettings { locales: Locale[]; autoPost: boolean; reviewerId: string | null; reviewerTitle: string; health: boolean; people: { id: string; name: string }[] }
export interface SearchPage { path: string; title: string; views: number; clicks: number; position: number; words: { word: string; views: number; clicks: number }[]; low: boolean }
/** `practice` marks figures that were made up to try the screen. */
export interface SearchView { latest: string | null; from: string | null; practice: boolean; connected: boolean; problem: string | null; views: number; clicks: number; pages: SearchPage[] }
/** Seen often in search and rarely opened. */
export const seldomOpened = (p: { views: number; clicks: number }) => p.views >= 100 && p.clicks / p.views < 0.02;
export interface SharedPhoto { id: string; alt: string; kind: PhotoLabel; label: string; hasPeople: boolean; by: string | null; at: string; inUse: boolean }
export interface ContentRow { id: string; tenantId: string; tenantName: string; title: string; kind: ContentKind; channel: ContentChannel; day: string; status: ContentStatus; late: boolean }

type Ok = { ok: true };
export const contentCalls = (call: <T>(method: string, path: string, body?: unknown) => Promise<T>) => {
  const at = (id: string, rest = "") => `/tenants/${id}/content${rest}`;
  return {
    content: (id: string) => call<ContentView>("GET", at(id)),
    allContent: () => call<ContentRow[]>("GET", "/content"),
    addContent: (id: string, v: unknown) => call<{ id: string }>("POST", at(id), v),
    editContent: (id: string, piece: string, v: unknown) => call<Ok>("PATCH", at(id, `/${piece}`), v),
    writeContent: (id: string, piece: string) => call<Ok>("POST", at(id, `/${piece}/write`), {}),
    contentPhoto: (id: string, piece: string, v: unknown) => call<Ok>("PUT", at(id, `/${piece}/photo`), v),
    dropContentPhoto: (id: string, piece: string, photoId?: string) => call<Ok>("POST", at(id, `/${piece}/photo/remove`), { photoId }),
    sendContent: (id: string, piece: string) => call<Ok>("POST", at(id, `/${piece}/send`), {}),
    openContent: (id: string, piece: string, version: number) => call<Ok>("POST", at(id, `/${piece}/open`), { version }),
    decideContent: (id: string, pieces: { id: string; version: number }[], approve: boolean, note = "") => call<Ok>("POST", at(id, "/decide"), { pieces, approve, note }),
    cancelContent: (id: string, piece: string) => call<Ok>("POST", at(id, `/${piece}/cancel`), {}),
    publishContent: (id: string, piece: string) => call<Ok>("POST", at(id, `/${piece}/publish`), {}),
    takeDownContent: (id: string, piece: string) => call<Ok>("POST", at(id, `/${piece}/take-down`), {}),
    linkContent: (id: string, piece: string) => call<Ok>("POST", at(id, `/${piece}/link`), {}),
    sharePhoto: (id: string, v: unknown) => call<{ id: string }>("POST", at(id, "/photos"), v),
    removePhoto: (id: string, photo: string) => call<Ok>("POST", at(id, `/photos/${photo}/remove`), {}),
    copyContent: (id: string, piece: string, v: unknown) => call<{ id: string }>("POST", at(id, `/${piece}/copy`), v),
    readContent: (id: string, piece: string, version: number, name: string) => call<Ok>("POST", at(id, `/${piece}/read`), { version, name }),
    pushContent: (id: string, piece: string) => call<{ state: "sent" | "test" | "failed" }>("POST", at(id, `/${piece}/push`), {}),
    saveContentSettings: (id: string, v: unknown) => call<Ok>("PUT", at(id, "/settings"), v),
    contentTopics: (id: string) => call<Topic[]>("GET", at(id, "/topics")),
    contentSearch: (id: string) => call<SearchView>("GET", at(id, "/search")),
    postedContent: (id: string, piece: string, url = "") => call<Ok>("POST", at(id, `/${piece}/posted`), { url }),
  };
};
