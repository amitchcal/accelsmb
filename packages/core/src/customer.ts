import { DAYS, type Day, type Locale } from "./domain.ts";
import type { Hours } from "./schemas.ts";

/** What customers read on client websites and in chats. Same order as the owner texts: English, Hindi, Bengali, Hinglish. */
const T = {
  call: ["Call", "कॉल करें", "কল করুন", "Call karein"],
  whatsapp: ["WhatsApp", "WhatsApp", "WhatsApp", "WhatsApp"],
  directions: ["Get directions", "रास्ता देखें", "পথনির্দেশ দেখুন", "Rasta dekhein"],
  offer: ["What we offer", "हमारी सेवाएँ और कीमतें", "আমাদের পরিষেবা ও দাম", "Hum kya dete hain"],
  about: ["About us", "हमारे बारे में", "আমাদের সম্পর্কে", "Hamare baare mein"],
  hours: ["Opening hours", "खुलने का समय", "খোলার সময়", "Khulne ka samay"],
  visit: ["Visit us", "हमसे मिलें", "আমাদের ঠিকানা", "Humse milein"],
  questions: ["Common questions", "आम सवाल", "সাধারণ প্রশ্ন", "Aam sawaal"],
  photos: ["Photos", "तस्वीरें", "ছবি", "Photos"],
  openNow: ["Open now", "अभी खुला है", "এখন খোলা", "Abhi khula hai"],
  closedNow: ["Closed now", "अभी बंद है", "এখন বন্ধ", "Abhi band hai"],
  closed: ["Closed", "बंद", "বন্ধ", "Band"],
  unavailable: ["Not available today", "आज उपलब्ध नहीं", "আজ পাওয়া যাবে না", "Aaj available nahi"],
  askPrice: ["Ask for price", "कीमत पूछें", "দাম জানতে চান", "Price poochein"],
  privacy: ["Privacy", "निजता", "গোপনীয়তা", "Privacy"],
  terms: ["Terms", "शर्तें", "শর্তাবলি", "Terms"],
  chat: ["Chat with us", "हमसे चैट करें", "আমাদের সঙ্গে চ্যাট করুন", "Humse chat karein"],
  close: ["Close", "बंद करें", "বন্ধ করুন", "Close karein"],
  chatHello: ["Hello! Ask about prices, timings or anything else. An AI assistant replies first; our team can take over.", "नमस्ते! कीमत, समय या कुछ भी पूछें। पहले AI सहायक जवाब देता है; ज़रूरत पर हमारी टीम जुड़ती है।", "নমস্কার! দাম, সময় বা যেকোনো কিছু জিজ্ঞাসা করুন। প্রথমে AI সহায়ক উত্তর দেয়; দরকারে আমাদের টিম যোগ দেয়।", "Namaste! Price, timing ya kuch bhi poochein. Pehle AI assistant jawab deta hai; zaroorat par hamari team judti hai."],
  typeMessage: ["Type your message", "अपना संदेश लिखें", "আপনার বার্তা লিখুন", "Apna message likhein"],
  send: ["Send", "भेजें", "পাঠান", "Send karein"],
  yourName: ["Your name", "आपका नाम", "আপনার নাম", "Aapka naam"],
  yourPhone: ["Mobile number", "मोबाइल नंबर", "মোবাইল নম্বর", "Mobile number"],
  leavePhone: ["Leave your number so our team can reach you", "अपना नंबर दें, ताकि हमारी टीम आपसे संपर्क कर सके", "আপনার নম্বর দিন, যাতে আমাদের টিম যোগাযোগ করতে পারে", "Apna number dein, taaki hamari team aapse contact kar sake"],
  consent: ["You may message me on WhatsApp about my enquiry", "मेरी पूछताछ के बारे में मुझे WhatsApp पर संदेश भेज सकते हैं", "আমার প্রশ্নের বিষয়ে WhatsApp-এ বার্তা পাঠাতে পারেন", "Meri enquiry ke baare mein WhatsApp par message kar sakte hain"],
  thanksPhone: ["Thank you. We have your number.", "धन्यवाद। आपका नंबर मिल गया।", "ধন্যবাদ। আপনার নম্বর পেয়েছি।", "Dhanyavaad. Aapka number mil gaya."],
  failed: ["That did not send. Please try again.", "संदेश नहीं गया। फिर कोशिश करें।", "পাঠানো যায়নি। আবার চেষ্টা করুন।", "Message nahi gaya. Phir se try karein."],
  tooMany: ["Please wait a minute before sending more.", "कृपया एक मिनट रुककर फिर भेजें।", "একটু অপেক্ষা করে আবার পাঠান।", "Ek minute ruk kar phir bhejein."],
  typing: ["Replying", "जवाब लिखा जा रहा है", "উত্তর লেখা হচ্ছে", "Jawab aa raha hai"],
  handoff: ["Thank you. I have asked our team to reply to you here.", "धन्यवाद। मैंने हमारी टीम से यहीं जवाब देने को कहा है।", "ধন্যবাদ। আমাদের টিমকে এখানে উত্তর দিতে বলেছি।", "Dhanyavaad. Maine hamari team ko yahin reply karne ko kaha hai."],
  stopped: ["You will not get any more offers or reminders from us. You can still write to us any time.", "अब आपको हमारी ओर से ऑफ़र या रिमाइंडर नहीं मिलेंगे। आप कभी भी हमें लिख सकते हैं।", "আপনি আর আমাদের অফার বা রিমাইন্ডার পাবেন না। যেকোনো সময় আমাদের লিখতে পারেন।", "Ab aapko hamari taraf se offers ya reminders nahi milenge. Aap kabhi bhi humein likh sakte hain."],
  rateTitle: ["How did we do?", "आपका अनुभव कैसा रहा?", "আপনার অভিজ্ঞতা কেমন ছিল?", "Aapka experience kaisa raha?"],
  star: ["stars out of 5", "में से 5 सितारे", "৫-এর মধ্যে তারা", "stars, 5 mein se"],
  rateGood: ["Thank you! It would help us if you shared this on Google.", "धन्यवाद! इसे Google पर भी साझा करें तो हमें मदद मिलेगी।", "ধন্যবাদ! Google-এ এটি জানালে আমাদের উপকার হবে।", "Dhanyavaad! Google par bhi share karein to hamari madad hogi."],
  rateBad: ["We are sorry. Tell us what went wrong and we will contact you.", "हमें खेद है। बताइए क्या गलत हुआ, हम आपसे संपर्क करेंगे।", "আমরা দুঃখিত। কী ভুল হয়েছে জানান, আমরা যোগাযোগ করব।", "Humein khed hai. Batayein kya galat hua, hum aapse contact karenge."],
  rateSent: ["Thank you. Our team has your message.", "धन्यवाद। आपका संदेश हमारी टीम को मिल गया।", "ধন্যবাদ। আপনার বার্তা আমাদের টিম পেয়েছে।", "Dhanyavaad. Aapka message hamari team ko mil gaya."],
  rateGoogle: ["Review us on Google", "Google पर समीक्षा लिखें", "Google-এ রিভিউ লিখুন", "Google par review likhein"],
  orderConfirmed: ["Thank you. Your order is confirmed.", "धन्यवाद। आपका ऑर्डर पक्का हो गया।", "ধন্যবাদ। আপনার অর্ডার নিশ্চিত হয়েছে।", "Dhanyavaad. Aapka order confirm ho gaya."],
  finishOrder: ["Add your address and finish your order here:", "पता भरें और यहाँ ऑर्डर पूरा करें:", "ঠিকানা দিয়ে এখানে অর্ডার সম্পূর্ণ করুন:", "Address bharein aur yahan order poora karein:"],
  open24: ["Open 24 hours", "24 घंटे खुला", "২৪ ঘণ্টা খোলা", "24 ghante khula"],
  notFound: ["This page does not exist.", "यह पेज मौजूद नहीं है।", "এই পাতাটি নেই।", "Yeh page maujood nahi hai."],
} satisfies Record<string, [string, string, string, string]>;
export type CustomerKey = keyof typeof T;
export const CUSTOMER_KEYS = Object.keys(T) as CustomerKey[];
const ORDER: Locale[] = ["en", "hi", "bn", "hinglish"];
export const customerText = (locale: Locale, key: CustomerKey): string => T[key][ORDER.indexOf(locale)]!;
export const htmlLang = (l: Locale) => (l === "hinglish" ? "hi-Latn" : l);

const HINGLISH = /\b(kya|hai|hain|kitna|kitne|kitni|kab|kahan|kaise|chahiye|aap|mujhe|nahi|namaste|karo|karna|batao|bataiye|khula|bhai|milega|mil|ka|ki|ko|aaj|kal|price kya)\b/gi;
/** A quick guess from the letters used. The AI's own answer replaces it when there is one. */
export function detectLocale(text: string, fallback: Locale): Locale {
  if (/[\u0980-\u09ff]/.test(text)) return "bn";
  if (/[\u0900-\u097f]/.test(text)) return "hi";
  if ((text.match(HINGLISH) ?? []).length >= 2) return "hinglish";
  return /[a-z]{3}/i.test(text) ? "en" : fallback;
}
/** The whole message must be the word, so "please don't stop" is an ordinary sentence. */
export const isStop = (text: string) => /^\s*(stop|unsubscribe|band karo|बंद करो|बंद करें|বন্ধ করুন|বন্ধ)\s*[.!।]?\s*$/i.test(text);
/** The whole message must mean yes. Used only while a cash order waits to be confirmed. */
export const isYes = (text: string) => /^\s*(yes|y|ok|okay|confirm|haan|haan ji|ha|hyan|हाँ|हां|जी हाँ|হ্যাঁ|হ্যা)\s*[.!।]?\s*$/i.test(text);
export const asksForHuman = (text: string) =>
  /\b(human|real person|agent|manager|owner|complaint|complain|refund|insaan|shikayat|call me)\b|शिकायत|इंसान|मैनेजर|रिफंड|অভিযোগ|ম্যানেজার|মানুষের সঙ্গে|রিফান্ড/i.test(text);

const istParts = (at: Date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map((x) => [x.type, x.value]));
  return { day: p.weekday!.toLowerCase() as Day, time: `${p.hour}:${p.minute}` };
};
/** null when hours for today are not known. A closing time earlier than opening means after midnight. */
export function isOpen(hours: Hours, at = new Date()): boolean | null {
  const { day, time } = istParts(at);
  const before = hours[DAYS[(DAYS.indexOf(day) + 6) % 7]!];
  if (before && before.close <= before.open && time < before.close) return true;
  const h = hours[day];
  if (h === undefined) return null;
  if (!h) return false;
  return h.close <= h.open ? time >= h.open : time >= h.open && time < h.close;
}
const DAY_NAMES: Record<Locale, string[]> = {
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  hi: ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार"],
  bn: ["সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার", "রবিবার"],
  hinglish: ["Somvaar", "Mangalvaar", "Budhvaar", "Guruvaar", "Shukravaar", "Shanivaar", "Ravivaar"],
};
export const dayName = (locale: Locale, day: Day) => DAY_NAMES[locale][DAYS.indexOf(day)]!;
export const clock = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number) as [number, number]; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`; };

/** Days 1, 3 and 7 after `from`, moved into 10 am to 7 pm Indian time so nobody is messaged at night. */
export function followupTimes(from: Date): Date[] {
  const IST = 330 * 60_000;
  return [1, 3, 7].map((days) => {
    const d = new Date(from.getTime() + days * 86_400_000 + IST); // UTC fields now read as Indian time
    if (d.getUTCHours() < 10) d.setUTCHours(10, 0, 0, 0);
    else if (d.getUTCHours() >= 19) { d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(10, 0, 0, 0); }
    return new Date(d.getTime() - IST);
  });
}

/** Black or white, whichever is easier to read on the brand colour. */
export function textOn(hex: string): "#ffffff" | "#10231f" {
  const lum = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.0655 ? "#ffffff" : "#10231f";
}
