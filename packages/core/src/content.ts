import { z } from "zod";
import { DAYS, formatPaise, hasFeature, type Day, type ModuleFlag, type ModuleFlags, type Vertical } from "./domain.ts";
import type { Hours } from "./schemas.ts";

// Organic content (ORG-03 to ORG-06): planning, drafting, the client's approval, and a pack that a person posts by hand.

// ---- Switches
/** Each part works only while "content" itself is on. A part joins this list when it does something. */
export const CONTENT_PARTS = ["content_social", "content_google_posts"] as const satisfies readonly ModuleFlag[];
export type ContentPart = (typeof CONTENT_PARTS)[number];
/** The one place that decides whether a part is on. Health businesses wait until their claims can be checked (ORG-15). */
export const contentOn = (t: { modules: Partial<ModuleFlags>; vertical: Vertical }, part?: ContentPart) => contentAllowed(t.vertical) && t.modules.content === true && (!part || t.modules[part] === true);
export const contentAllowed = (v: Vertical) => !hasFeature(v, "prescriptions");

// ---- One piece of content
export const CONTENT_KINDS = ["post", "story"] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];
export const CONTENT_CHANNELS = ["instagram", "facebook", "google", "whatsapp_status"] as const;
export type ContentChannel = (typeof CONTENT_CHANNELS)[number];
export const CONTENT_STATUSES = ["idea", "draft", "waiting", "approved", "published", "failed", "declined", "cancelled"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
/** What each place takes: the longest text, the kinds, and whether a photo is a must. */
export const CHANNEL_RULES: Record<ContentChannel, { part: ContentPart; most: number; kinds: readonly ContentKind[]; photo: boolean }> = {
  instagram: { part: "content_social", most: 2200, kinds: ["post", "story"], photo: true },
  facebook: { part: "content_social", most: 5000, kinds: ["post", "story"], photo: false },
  google: { part: "content_google_posts", most: 1500, kinds: ["post"], photo: false },
  whatsapp_status: { part: "content_social", most: 700, kinds: ["story"], photo: false },
};
export const channelsFor = (t: { modules: Partial<ModuleFlags>; vertical: Vertical }) => CONTENT_CHANNELS.filter((c) => contentOn(t, CHANNEL_RULES[c].part));

/** Late means its day has passed and it is still not out. */
export const isLate = (c: { status: ContentStatus; day: string }, today: string) => c.day < today && ["idea", "draft", "waiting", "approved", "failed"].includes(c.status);

const text = (max: number) => z.string().trim().max(max);
export const contentSchema = z.object({ title: text(120).min(2), kind: z.enum(CONTENT_KINDS), channel: z.enum(CONTENT_CHANNELS), day: z.iso.date(), notes: text(1000).default(""), body: text(5000).default("") });
export const updateContentSchema = z.object({ title: text(120).min(2), kind: z.enum(CONTENT_KINDS), channel: z.enum(CONTENT_CHANNELS), day: z.iso.date(), notes: text(1000), body: text(5000) }).partial();
export const contentPhotoSchema = z.union([
  z.object({ data: z.base64().max(11_000_000, "Choose a picture under 8 MB"), alt: text(160).min(2, "Describe the picture in a few words") }),
  z.object({ mediaId: z.uuid() }),
]);
/** The version is part of the answer, so that a yes always belongs to the words the person really saw. */
const version = z.object({ id: z.uuid(), version: z.number().int().min(1) });
export const openContentSchema = z.object({ version: z.number().int().min(1) });
export const decideContentSchema = z.object({ pieces: z.array(version).min(1).max(50), approve: z.boolean(), note: text(500).default("") });
export const postedSchema = z.object({ url: z.union([z.literal(""), z.url({ protocol: /^https$/ })]).default("") });

// ---- What a draft may say
export interface ContentFacts {
  about: string; address: string; city: string; phone: string; hours: Hours;
  items: { name: string; description: string; prices: { label: string; paise: number }[] }[];
  offers: { code: string; label: string; kind: "percent" | "flat"; value: number; minOrderPaise: number; maxDiscountPaise: number | null; lastDay: string | null }[];
  faqs: { question: string; answer: string }[];
}
export type FactKind = "business" | "item" | "offer" | "hours" | "faq" | "note";
export interface Fact { kind: FactKind; text: string }
export type ProblemKind = "price" | "offer" | "hours";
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
export function checkContent(draft: string, facts: ContentFacts, notes = ""): { used: Fact[]; problems: ContentProblem[] } {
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
      if (item) use("item", itemLine(item.i)); else if (offer && (isOffer || !items.length)) use("offer", offerLine(offer)); else wrong(isOffer && !items.length ? "offer" : "price", m[0]);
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
  return { used: [...used.values()], problems: [...problems.values()] };
}
export type NotReady = "empty" | "long" | "photo" | "facts";
/** Why a piece cannot go to the client yet; empty when it can. */
export function notReady(c: { body: string; channel: ContentChannel; hasPhoto: boolean }, problems: ContentProblem[]): NotReady[] {
  const r = CHANNEL_RULES[c.channel];
  return [...(!c.body.trim() ? ["empty" as const] : []), ...(c.body.length > r.most ? ["long" as const] : []), ...(r.photo && !c.hasPhoto ? ["photo" as const] : []), ...(problems.length ? ["facts" as const] : [])];
}

// ---- What the screens are given
export interface ContentPiece {
  id: string; title: string; kind: ContentKind; channel: ContentChannel; day: string; status: ContentStatus; late: boolean; version: number;
  /** Empty for people who only approve, until the piece is sent to them. */
  body: string; notes: string; photo: { id: string; alt: string } | null;
  opened: boolean; decisionNote: string; approvedBy: string | null; approvedAt: string | null; postedAt: string | null; postedUrl: string;
  used: Fact[]; problems: ContentProblem[]; notReady: NotReady[];
}
export interface ContentView { pieces: ContentPiece[]; channels: ContentChannel[]; canWrite: boolean; budgetLeft: boolean; facts: Fact[]; photos: { id: string; alt: string }[] }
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
    dropContentPhoto: (id: string, piece: string) => call<Ok>("POST", at(id, `/${piece}/photo/remove`), {}),
    sendContent: (id: string, piece: string) => call<Ok>("POST", at(id, `/${piece}/send`), {}),
    openContent: (id: string, piece: string, version: number) => call<Ok>("POST", at(id, `/${piece}/open`), { version }),
    decideContent: (id: string, pieces: { id: string; version: number }[], approve: boolean, note = "") => call<Ok>("POST", at(id, "/decide"), { pieces, approve, note }),
    cancelContent: (id: string, piece: string) => call<Ok>("POST", at(id, `/${piece}/cancel`), {}),
    postedContent: (id: string, piece: string, url = "") => call<Ok>("POST", at(id, `/${piece}/posted`), { url }),
  };
};
