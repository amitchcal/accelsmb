import type { SupportedLocale } from "../lib/types.ts";

export interface Dictionary {
  orderNow: string;
  menu: string;
  cart: string;
  vegOnly: string;
  inStock: string;
  outOfStock: string;
  takeOverChat: string;
  aiActive: string;
  humanTakeover: string;
  missedCallRecovery: string;
  dailyBriefTitle: string;
  whatsappCta: string;
  callNow: string;
  codConfirmPrompt: string;
  reviewBooster: string;
}

export const DICTIONARIES: Record<SupportedLocale, Dictionary> = {
  en: {
    orderNow: "Order Now",
    menu: "Menu",
    cart: "Your Cart",
    vegOnly: "Veg Only",
    inStock: "In Stock",
    outOfStock: "Out of Stock",
    takeOverChat: "Take Over Chat",
    aiActive: "AI Active",
    humanTakeover: "Human Takeover",
    missedCallRecovery: "Sorry we missed your call! Reply here for instant help or ordering.",
    dailyBriefTitle: "Daily 9 PM Executive Brief",
    whatsappCta: "Chat on WhatsApp",
    callNow: "Call Now",
    codConfirmPrompt: "Please tap Confirm to place your Cash on Delivery order.",
    reviewBooster: "How was your order today? Rate us 1-5 stars!",
  },
  hi: {
    orderNow: "अभी ऑर्डर करें",
    menu: "मेन्यू",
    cart: "आपका कार्ट",
    vegOnly: "केवल शाकाहारी",
    inStock: "उपलब्ध",
    outOfStock: "स्टॉक खत्म",
    takeOverChat: "चैट अपने हाथ में लें",
    aiActive: "AI सक्रिय",
    humanTakeover: "मानव हैंडऑफ़",
    missedCallRecovery: "हमें आपका कॉल मिस होने का खेद है! तुरंत सहायता या ऑर्डर के लिए यहाँ रिप्लाई करें।",
    dailyBriefTitle: "दैनिक रात 9 बजे रिपोर्ट",
    whatsappCta: "WhatsApp पर चैट करें",
    callNow: "कॉल करें",
    codConfirmPrompt: "अपना कैश ऑन डिलीवरी ऑर्डर कन्फर्म करने के लिए टैप करें।",
    reviewBooster: "आपका अनुभव कैसा रहा? हमें 1-5 स्टार रेट करें!",
  },
  bn: {
    orderNow: "এখনই অর্ডার করুন",
    menu: "মেনু",
    cart: "আপনার কার্ট",
    vegOnly: "শুধু নিরামিষ",
    inStock: "পাওয়া যাচ্ছে",
    outOfStock: "স্টক শেষ",
    takeOverChat: "চ্যাট নিজ হাতে নিন",
    aiActive: "AI সক্রিয়",
    humanTakeover: "মানুষের তত্ত্বাবধান",
    missedCallRecovery: "দুঃখিত, আপনার কল ধরতে পারিনি! সাথে সাথে অর্ডার বা সহায়তার জন্য এখানে রিপ্লাই দিন।",
    dailyBriefTitle: "দৈনিক রাত ৯টার রিপোর্ট",
    whatsappCta: "WhatsApp-এ চ্যাট করুন",
    callNow: "কল করুন",
    codConfirmPrompt: "ক্যাশ অন ডেলিভারি অর্ডার নিশ্চিত করতে ট্যাপ করুন।",
    reviewBooster: "আজকের অভিজ্ঞতা কেমন ছিল? ১-৫ স্টার দিন!",
  },
  hinglish: {
    orderNow: "Abhi Order Karein",
    menu: "Menu",
    cart: "Aapka Cart",
    vegOnly: "Sirf Veg",
    inStock: "Available",
    outOfStock: "Out of Stock",
    takeOverChat: "Chat Take Over Karein",
    aiActive: "AI Active",
    humanTakeover: "Human Mode",
    missedCallRecovery: "Sorry aapka call miss ho gaya! Instant help ya order ke liye yahan reply karein.",
    dailyBriefTitle: "Daily 9 PM Owner Brief",
    whatsappCta: "WhatsApp pe Chat Karein",
    callNow: "Call Karein",
    codConfirmPrompt: "Apna COD order confirm karne ke liye tap karein.",
    reviewBooster: "Aapka order kaisa laga? 1-5 stars rate karein!",
  },
};

export function detectLanguage(text: string): SupportedLocale {
  if (/[\u0980-\u09FF]/.test(text)) return "bn";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  const lower = text.toLowerCase();
  const hinglishHints = [
    "bhai",
    "kya",
    "hai",
    "chahiye",
    "kitna",
    "bhejo",
    "karna",
    "mera",
    "aapka",
    "abhi",
    "nahi",
    "thik",
  ];
  const matches = hinglishHints.filter((w) => new RegExp(`\\b${w}\\b`).test(lower)).length;
  if (matches >= 2) return "hinglish";
  return "en";
}

export function t(locale: SupportedLocale, key: keyof Dictionary): string {
  return DICTIONARIES[locale]?.[key] ?? DICTIONARIES.en[key];
}
