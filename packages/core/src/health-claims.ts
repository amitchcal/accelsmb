// What a clinic, pharmacy or lab may not say in its content (ORG-15).

/**
 * The list below is a proposal. Content stays off for every health business until a lawyer has confirmed it.
 * Then write the date here, such as "2027-02-01"; nothing else has to change.
 */
export const HEALTH_RULES: { confirmedOn: string | null } = { confirmedOn: null };

const CLAIMS = [
  // Cures
  /\b(?:cures?|cured|curing|heals?|eradicates?|reverses?)\b(?:\s+[\p{L}'-]+){0,3}/giu, /\b(?:permanent(?:ly)?|complete|total|sure[- ]?shot|miracle)\s+(?:cure|relief|solution|treatment|remedy|recovery)\b/giu,
  /\b(?:pakka|poora|pura|jad se)\s+(?:ilaa?j|theek|khatam)\b/giu, /(?:पक्का|पूरा|स्थायी)\s*इलाज|जड़\s*से\s*(?:ख़त्म|खत्म|ठीक)|रोग\s*मुक्त/gu, /(?:সম্পূর্ণ|স্থায়ী|স্থায়ী)\s*(?:নিরাময়|নিরাময়|আরোগ্য|সমাধান)|সারিয়ে\s*(?:দেয়|তোলে)|সারিয়ে\s*(?:দেয়|তোলে)|গোড়া\s*থেকে\s*সারে/gu,
  // Promises
  /\b(?:guarantee[ds]?|guaranteed\s+results?|risk[- ]free|painless)\b/giu, /\b100\s*%\s*(?:safe|effective|results?|success|accurate|cure)\b/giu, /\b(?:no|zero|without(?:\s+any)?)\s+side[- ]effects?\b/giu, /गारंटी|कोई\s*साइड\s*इफ़?ेक्ट\s*नहीं|গ্যারান্টি|পার্শ্বপ্রতিক্রিয়া\s*(?:নেই|ছাড়া)|পার্শ্বপ্রতিক্রিয়া\s*(?:নেই|ছাড়া)/gu,
  // Before and after
  /\bbefore\s*(?:and|&|\/|-|–)\s*after\b/giu, /पहले\s*और\s*बाद|আগে\s*(?:ও|এবং|আর)\s*পরে/gu, /\bpehle\s+aur\s+baad\b/giu,
];
/** Medicines sold only on a prescription, by the names people know. The client's own items that need one are added to these. */
const MEDICINES = ["amoxicillin", "azithromycin", "augmentin", "ciprofloxacin", "cefixime", "doxycycline", "metformin", "glimepiride", "insulin", "ozempic", "semaglutide", "wegovy", "mounjaro", "tirzepatide", "atorvastatin", "rosuvastatin", "amlodipine", "telmisartan", "losartan", "alprazolam", "clonazepam", "tramadol", "pregabalin", "prednisolone", "isotretinoin", "sildenafil", "viagra", "tadalafil", "finasteride", "botox"];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Finds wording that may not appear. It knows these words only, so the named reviewer still reads every piece. */
export function healthClaims(text: string, prescriptionItems: string[] = []): string[] {
  const found = CLAIMS.flatMap((re) => [...text.matchAll(re)].map((m) => m[0]));
  const names = [...MEDICINES, ...prescriptionItems.filter((n) => n.trim().length > 2)];
  for (const n of names) { const m = new RegExp(`(?<![\\p{L}\\p{N}])${escape(n.trim())}(?![\\p{L}\\p{N}])`, "iu").exec(text); if (m) found.push(m[0]); }
  return [...new Set(found.map((f) => f.trim()))];
}
