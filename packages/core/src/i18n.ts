import { LOCALES, type Locale } from "./domain.ts";

export const LOCALE_NAMES: Record<Locale, string> = { en: "English", hi: "हिन्दी", bn: "বাংলা", hinglish: "Hinglish" };

/** Order of each row: English, Hindi, Bengali, Hinglish. A missing translation is a type error. */
const T = {
  signIn: ["Sign in", "साइन इन करें", "সাইন ইন করুন", "Sign in karein"],
  phone: ["Mobile number", "मोबाइल नंबर", "মোবাইল নম্বর", "Mobile number"],
  sendCode: ["Send code", "कोड भेजें", "কোড পাঠান", "Code bhejein"],
  codeSent: ["If this number is registered, a 6-digit code is on its way.", "अगर यह नंबर पंजीकृत है, तो 6 अंकों का कोड भेजा जा रहा है।", "এই নম্বরটি নিবন্ধিত থাকলে ৬ সংখ্যার কোড পাঠানো হচ্ছে।", "Agar yeh number registered hai, to 6-digit code aa raha hai."],
  code: ["6-digit code", "6 अंकों का कोड", "৬ সংখ্যার কোড", "6-digit code"],
  verify: ["Verify and continue", "सत्यापित करें", "যাচাই করে এগিয়ে যান", "Verify karke aage badhein"],
  changeNumber: ["Use another number", "दूसरा नंबर इस्तेमाल करें", "অন্য নম্বর ব্যবহার করুন", "Doosra number use karein"],
  signOut: ["Sign out", "साइन आउट", "সাইন আউট", "Sign out"],
  home: ["Home", "होम", "হোম", "Home"],
  stock: ["Stock", "स्टॉक", "স্টক", "Stock"],
  team: ["Team", "टीम", "টিম", "Team"],
  settings: ["Settings", "सेटिंग्स", "সেটিংস", "Settings"],
  language: ["Language", "भाषा", "ভাষা", "Bhasha"],
  leadsToday: ["New leads today", "आज के नए लीड", "আজকের নতুন লিড", "Aaj ke naye leads"],
  openOrders: ["Open orders", "चालू ऑर्डर", "চলমান অর্ডার", "Open orders"],
  outOfStock: ["Out of stock", "स्टॉक में नहीं", "স্টকে নেই", "Out of stock"],
  inStock: ["In stock", "स्टॉक में है", "স্টকে আছে", "In stock"],
  searchItems: ["Search items", "आइटम खोजें", "আইটেম খুঁজুন", "Items search karein"],
  noItems: ["No items yet. Your AccelSMB team adds them for you.", "अभी कोई आइटम नहीं है। आपकी AccelSMB टीम इन्हें जोड़ती है।", "এখনও কোনো আইটেম নেই। আপনার AccelSMB টিম এগুলি যোগ করে।", "Abhi koi item nahi hai. Aapki AccelSMB team inhe add karti hai."],
  noMatch: ["No item matches your search.", "खोज से मेल खाता कोई आइटम नहीं।", "আপনার খোঁজের সঙ্গে কোনো আইটেম মেলেনি।", "Search se koi item match nahi hua."],
  alerts: ["Phone alerts", "फ़ोन अलर्ट", "ফোন অ্যালার্ট", "Phone alerts"],
  enableAlerts: ["Turn on alerts", "अलर्ट चालू करें", "অ্যালার্ট চালু করুন", "Alerts on karein"],
  alertsOn: ["Alerts are on for this device.", "इस डिवाइस पर अलर्ट चालू हैं।", "এই ডিভাইসে অ্যালার্ট চালু আছে।", "Is device par alerts on hain."],
  alertsBlocked: ["Alerts are blocked in this browser's settings.", "इस ब्राउज़र की सेटिंग में अलर्ट बंद हैं।", "এই ব্রাউজারের সেটিংসে অ্যালার্ট বন্ধ আছে।", "Is browser ki settings mein alerts block hain."],
  alertsUnavailable: ["Alerts are not available on this device yet.", "इस डिवाइस पर अलर्ट अभी उपलब्ध नहीं हैं।", "এই ডিভাইসে অ্যালার্ট এখনও উপলব্ধ নয়।", "Is device par alerts abhi available nahi hain."],
  testAlert: ["Send a test alert", "टेस्ट अलर्ट भेजें", "টেস্ট অ্যালার্ট পাঠান", "Test alert bhejein"],
  tryAgain: ["Try again", "फिर से कोशिश करें", "আবার চেষ্টা করুন", "Phir se try karein"],
  offline: ["No internet connection. Check it and try again.", "इंटरनेट कनेक्शन नहीं है। जाँचकर फिर कोशिश करें।", "ইন্টারনেট সংযোগ নেই। দেখে আবার চেষ্টা করুন।", "Internet connection nahi hai. Check karke phir try karein."],
  failed: ["That did not work. Please try again.", "यह नहीं हो पाया। कृपया फिर कोशिश करें।", "এটি হয়নি। আবার চেষ্টা করুন।", "Yeh nahi ho paya. Phir se try karein."],
  wrongCode: ["That code is wrong or has expired.", "कोड गलत है या उसकी समय-सीमा खत्म हो गई है।", "কোডটি ভুল বা মেয়াদ শেষ হয়ে গেছে।", "Code galat hai ya expire ho gaya hai."],
  tooMany: ["Too many attempts. Wait a few minutes and try again.", "बहुत अधिक प्रयास हुए। कुछ मिनट बाद कोशिश करें।", "অনেকবার চেষ্টা হয়েছে। কয়েক মিনিট পরে চেষ্টা করুন।", "Bahut zyada attempts. Kuch minute baad try karein."],
  badPhone: ["Enter a valid mobile number.", "सही मोबाइल नंबर डालें।", "সঠিক মোবাইল নম্বর দিন।", "Sahi mobile number daalein."],
  loading: ["Loading", "लोड हो रहा है", "লোড হচ্ছে", "Load ho raha hai"],
  catalog: ["Catalog", "कैटलॉग", "ক্যাটালগ", "Catalog"],
  addItem: ["Add item", "आइटम जोड़ें", "আইটেম যোগ করুন", "Item add karein"],
  edit: ["Edit", "बदलें", "বদলান", "Edit"],
  hidden: ["Hidden", "छिपा हुआ", "লুকানো", "Hidden"],
  itemName: ["Item name", "आइटम का नाम", "আইটেমের নাম", "Item ka naam"],
  category: ["Category", "श्रेणी", "বিভাগ", "Category"],
  price: ["Price (₹)", "कीमत (₹)", "দাম (₹)", "Price (₹)"],
  description: ["Description", "विवरण", "বিবরণ", "Description"],
  showCustomers: ["Show to customers", "ग्राहकों को दिखाएँ", "গ্রাহকদের দেখান", "Customers ko dikhayein"],
  save: ["Save", "सहेजें", "সংরক্ষণ করুন", "Save karein"],
  saved: ["Saved", "सहेजा गया", "সংরক্ষিত হয়েছে", "Save ho gaya"],
  cancel: ["Cancel", "रद्द करें", "বাতিল", "Cancel"],
  addPerson: ["Add person", "व्यक्ति जोड़ें", "লোক যোগ করুন", "Person add karein"],
  name: ["Name", "नाम", "নাম", "Naam"],
  roleStaff: ["Owner or staff", "मालिक या स्टाफ़", "মালিক বা কর্মী", "Owner ya staff"],
  roleManager: ["Manager", "मैनेजर", "ম্যানেজার", "Manager"],
  paused: ["Access paused", "एक्सेस रुका हुआ", "অ্যাক্সেস বন্ধ আছে", "Access ruka hua"],
  canSignIn: ["Can sign in", "साइन इन कर सकते हैं", "সাইন ইন করতে পারেন", "Sign in kar sakte hain"],
  taken: ["That already exists.", "यह पहले से मौजूद है।", "এটি আগে থেকেই আছে।", "Yeh pehle se maujood hai."],
  invalid: ["Check what you entered and try again.", "अपनी जानकारी जाँचकर फिर कोशिश करें।", "আপনার দেওয়া তথ্য দেখে আবার চেষ্টা করুন।", "Details check karke phir try karein."],
  clients: ["Clients", "क्लाइंट", "ক্লায়েন্ট", "Clients"],
  agencyOnly: ["Manage your clients on the AccelSMB website.", "अपने क्लाइंट AccelSMB वेबसाइट पर संभालें।", "AccelSMB ওয়েবসাইটে আপনার ক্লায়েন্টদের পরিচালনা করুন।", "Apne clients AccelSMB website par manage karein."],
} satisfies Record<string, [string, string, string, string]>;

export type MessageKey = keyof typeof T;
export const MESSAGE_KEYS = Object.keys(T) as MessageKey[];
export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);
export const translate = (locale: Locale, key: MessageKey): string => T[key][LOCALES.indexOf(locale)]!;

/** Maps an API error to a sentence the owner can read in their language. */
export function errorKey(e: unknown): MessageKey {
  const code = (e as { code?: string } | null)?.code;
  if (code === "offline") return "offline";
  if (code === "invalid_code") return "wrongCode";
  if (code === "rate_limited") return "tooMany";
  if (code === "taken" || code === "invalid") return code;
  return "failed";
}
