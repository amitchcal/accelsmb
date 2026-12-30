import type { Locale } from "./domain.ts";

// What customers ask about, worked out so that no person can be recognised (ORG-16).

/** A subject appears only when at least this many different people asked about it. */
export const TOPIC_PEOPLE = 3;
export interface Topic { /** An item, a common subject, or another word that people used. */ kind: "item" | "subject" | "word"; key: string; people: number; questions: number; /** Other words that at least as many people used in the same questions. */ words: string[] }
export const SUBJECTS = ["delivery", "price", "hours", "place", "booking", "party", "offers", "payment", "ingredients", "cancel"] as const;
export type Subject = (typeof SUBJECTS)[number];
const FIND: Record<Subject, RegExp> = {
  delivery: /\b(?:deliver(?:y|ed|s|ing)?|home delivery|bhej(?:o|na|te|oge)?|pahuncha\w*)\b|डिलीवर|पहुँचा|पहुंचा|भेज|ডেলিভারি|পাঠা|পৌঁছ/iu,
  price: /\b(?:price|prices|cost|costs|rate|rates|charge|charges|fee|fees|how much|kitn[ae]\s*(?:ka|ke|ki)|daam|kimat|koto)\b|कीमत|क़ीमत|दाम|कितने\s*(?:का|की|के)|দাম|কত\s*(?:টাকা|করে)|মূল্য/iu,
  hours: /\b(?:open|opens|close|closes|closed|timings?|hours|khul\w*|band)\b|खुल|बंद|समय|টাইম|খোলা|বন্ধ|কটা|কখন/iu,
  place: /\b(?:where|address|location|parking|landmark|branch|outlet|kahan?|kothay)\b|कहाँ|कहां|पता|पार्किंग|কোথায়|কোথায়|ঠিকানা|পার্কিং/iu,
  booking: /\b(?:book|booking|appointment|reserve|reservation|slot|table)\b|बुक|अपॉइंटमेंट|বুক|অ্যাপয়েন্টমেন্ট/iu,
  party: /\b(?:party|parties|catering|bulk|wedding|function|event|guests?|people|shaadi|corporate)\b|पार्टी|शादी|मेहमान|কেটারিং|পার্টি|বিয়ে|বিয়ে|অতিথি/iu,
  offers: /\b(?:offers?|discounts?|coupons?|codes?|combo|cashback)\b|ऑफ़?र|छूट|অফার|ছাড়|ছাড়/iu,
  payment: /\b(?:pay|payment|upi|card|cash|cod|gpay|phonepe|paytm)\b|भुगतान|पेमेंट|পেমেন্ট|ক্যাশ/iu,
  ingredients: /\b(?:ingredients?|spicy|spice|veg|vegetarian|halal|jain|egg|eggless|sugar|sugar-free|gluten|allerg\w*|nuts?)\b|तीखा|शाकाहारी|हलाल|ঝাল|নিরামিষ|হালাল/iu,
  cancel: /\b(?:cancel|cancell?ation|refund|return|exchange)\b|रद्द|रिफ़?ंड|वापस|বাতিল|রিফান্ড|ফেরত/iu,
};
const ASKS = /[?？]|\b(?:what|when|where|which|who|how|why|can|do|does|is|are|will|would|could|any|have you|kya|kab|kahan?|kaun|kaise|kitn[aei]|kyun?|milega|hai kya|ki|kobe|koto|kothay|keno)\b|क्या|कब|कहाँ|कहां|कौन|कैसे|कितन|क्यों|मिलेगा|(?:^|\s)কি(?=[\s?।]|$)|কী|কবে|কখন|কোথায়|কোথায়|কত|কেন|কেমন|পাওয়া|পাওয়া/iu;
const COMMON = new Set(("a an the and or but of to for from in on at by with without about as is are was were be been am do does did have has had can could will would shall should may might i me my we us our you your he she it they them this that these those there here what when where which who how why any some all no not yes please thanks thank hello hi hey sir madam good morning evening want need like get give tell know much many more also today tomorrow now ok okay just one two " +
  "hai hain ho hoga kya kab kahan kaise kitna kitne kitni ka ke ki ko se mein par aur ya nahi nahin haan mujhe hum aap mera meri bhi toh to kar karo karna chahiye namaste bhai didi ji ami tumi apni apnar amar ache achhe ache ki koto kobe er te ta na " +
  "है हैं हो क्या कब कहाँ कैसे कितना कितने का के की को से में पर और या नहीं हाँ मुझे हम आप मेरा भी तो कर नमस्ते जी " + "কি কী কবে কখন কোথায় কত আমি আমার আপনি আপনার আছে না হ্যাঁ এবং ও এর তে টা নমস্কার করে হবে").split(/\s+/));
const PRIVATE = /https?:\/\/\S+|\S+@\S+|\+?\d[\d\s()-]{3,}\d|[\d०-९০-৯]+/gu;
const wordsOf = (s: string) => s.toLowerCase().replace(PRIVATE, " ").match(/[\p{L}\p{M}][\p{L}\p{M}'-]{2,}/gu) ?? [];

/**
 * Groups questions by subject and counts the people behind them. Nothing a single person wrote is ever returned: a word
 * is shown only when enough different people used it, and never when it is part of a saved customer's name.
 */
export function topicsFrom(messages: { person: string; text: string }[], itemNames: string[], customerNames: string[], least = TOPIC_PEOPLE): Topic[] {
  const names = new Set(customerNames.flatMap(wordsOf)), items = [...new Set(itemNames)].map((n) => ({ name: n, low: n.toLowerCase() })).sort((a, b) => b.low.length - a.low.length), itemWords = new Set(items.flatMap((i) => wordsOf(i.name)));
  const asked = messages.filter((m) => m.text.length <= 1000 && ASKS.test(m.text)), groups = new Map<string, { kind: Topic["kind"]; key: string; from: { person: string; words: string[] }[] }>();
  const put = (kind: Topic["kind"], key: string, person: string, words: string[]) => { const id = `${kind}:${key}`, g = groups.get(id) ?? { kind, key, from: [] }; g.from.push({ person, words }); groups.set(id, g); };
  for (const m of asked) {
    let rest = m.text.toLowerCase(); const words = [...new Set(wordsOf(m.text))].filter((w) => !COMMON.has(w) && !names.has(w)); let known = false;
    for (const i of items) if (i.low.length > 2 && rest.includes(i.low)) { rest = rest.split(i.low).join(" "); put("item", i.name, m.person, words.filter((w) => !i.low.includes(w))); known = true; }
    for (const s of SUBJECTS) if (FIND[s].test(m.text)) { put("subject", s, m.person, words.filter((w) => !FIND[s].test(w))); known = true; }
    if (!known) for (const w of words) if (!itemWords.has(w)) put("word", w, m.person, words.filter((x) => x !== w));
  }
  const people = (list: { person: string }[]) => new Set(list.map((x) => x.person)).size;
  return [...groups.values()].flatMap(({ kind, key, from }): Topic[] => {
    const n = people(from);
    if (n < least) return [];
    const words = [...new Set(from.flatMap((f) => f.words))].map((w) => ({ w, n: people(from.filter((f) => f.words.includes(w))) })).filter((x) => x.n >= least).sort((a, b) => b.n - a.n || a.w.localeCompare(b.w)).slice(0, 6).map((x) => x.w);
    return [{ kind, key, people: n, questions: from.length, words }];
  }).sort((a, b) => b.people - a.people || b.questions - a.questions || a.key.localeCompare(b.key)).slice(0, 25);
}
/** The name of a piece planned from a subject. */
export const TOPIC_TITLES: Record<Subject, [string, string, string, string]> = {
  delivery: ["Where and how we deliver", "हम कहाँ और कैसे डिलीवरी करते हैं", "আমরা কোথায় ও কীভাবে ডেলিভারি দিই", "Hum kahan aur kaise delivery karte hain"],
  price: ["Our prices explained", "हमारी कीमतें", "আমাদের দাম", "Hamari prices"],
  hours: ["When we are open", "हम कब खुले रहते हैं", "আমরা কখন খোলা থাকি", "Hum kab khule rehte hain"],
  place: ["How to find us", "हम तक कैसे पहुँचें", "আমাদের কীভাবে খুঁজে পাবেন", "Hum tak kaise pahunchein"],
  booking: ["How to book with us", "बुकिंग कैसे करें", "কীভাবে বুক করবেন", "Booking kaise karein"],
  party: ["Planning a party or a large order", "पार्टी या बड़ा ऑर्डर", "পার্টি বা বড় অর্ডার", "Party ya bada order"],
  offers: ["Our offers and how to use them", "हमारे ऑफ़र और उनका इस्तेमाल", "আমাদের অফার ও ব্যবহারের নিয়ম", "Hamare offers aur unka istemal"],
  payment: ["Ways to pay", "भुगतान के तरीके", "কীভাবে টাকা দেবেন", "Payment ke tareeke"],
  ingredients: ["What goes into what we make", "हमारी चीज़ों में क्या होता है", "আমাদের জিনিসে কী থাকে", "Hamari cheezon mein kya hota hai"],
  cancel: ["Changing or cancelling an order", "ऑर्डर बदलना या रद्द करना", "অর্ডার বদলানো বা বাতিল করা", "Order badalna ya cancel karna"],
};
const AT: Record<Locale, number> = { en: 0, hi: 1, bn: 2, hinglish: 3 };
export const topicTitle = (t: Pick<Topic, "kind" | "key">, locale: Locale) => (t.kind === "subject" ? TOPIC_TITLES[t.key as Subject][AT[locale]]! : t.key);
