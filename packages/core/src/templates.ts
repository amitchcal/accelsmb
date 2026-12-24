import type { Locale } from "./domain.ts";

/** WhatsApp allows free text only within 24 hours of the customer's last message. Anything later needs one of these, approved by Meta first. */
export interface WaTemplate { category: "marketing" | "utility"; text: Record<"en" | "hi" | "bn", string> }
export const WA_TEMPLATES = {
  accelsmb_followup_1: { category: "marketing", text: {
    en: "Hello, this is {{1}}. Thank you for your enquiry. Is there anything we can help you with? Reply STOP to opt out.",
    hi: "नमस्ते, {{1}} की ओर से। आपकी पूछताछ के लिए धन्यवाद। क्या हम आपकी कोई मदद कर सकते हैं? संदेश बंद करने के लिए STOP लिखें।",
    bn: "নমস্কার, {{1}} থেকে বলছি। যোগাযোগ করার জন্য ধন্যবাদ। আমরা কি কোনো সাহায্য করতে পারি? বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_followup_2: { category: "marketing", text: {
    en: "Hello from {{1}}. If you still have a question about our prices or timings, just reply here. Reply STOP to opt out.",
    hi: "{{1}} की ओर से नमस्ते। कीमत या समय के बारे में कोई सवाल हो तो यहीं जवाब दें। संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}} থেকে নমস্কার। দাম বা সময় নিয়ে কোনো প্রশ্ন থাকলে এখানেই উত্তর দিন। বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_followup_3: { category: "marketing", text: {
    en: "This is our last message about your enquiry with {{1}}. Reply any time and we will be glad to help. Reply STOP to opt out.",
    hi: "{{1}} से आपकी पूछताछ के बारे में यह हमारा आखिरी संदेश है। कभी भी जवाब दें, हमें मदद करके खुशी होगी। संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}-এ আপনার যোগাযোগ সম্পর্কে এটি আমাদের শেষ বার্তা। যেকোনো সময় উত্তর দিন, সাহায্য করতে পারলে খুশি হব। বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_missed_call: { category: "utility", text: {
    en: "Hello, this is {{1}}. Sorry we missed your call. Tell us here what you need and we will help you.",
    hi: "नमस्ते, {{1}} की ओर से। क्षमा करें, हम आपका कॉल नहीं ले पाए। आपको क्या चाहिए, यहीं लिखें, हम मदद करेंगे।",
    bn: "নমস্কার, {{1}} থেকে বলছি। দুঃখিত, আপনার কলটি ধরতে পারিনি। কী প্রয়োজন এখানে লিখুন, আমরা সাহায্য করব।" } },
  accelsmb_call_summary: { category: "utility", text: {
    en: "Hello, this is {{1}}. Thank you for calling. You can continue the conversation here.",
    hi: "नमस्ते, {{1}} की ओर से। कॉल करने के लिए धन्यवाद। आप बातचीत यहाँ जारी रख सकते हैं।",
    bn: "নমস্কার, {{1}} থেকে বলছি। কল করার জন্য ধন্যবাদ। আপনি এখানেই কথা চালিয়ে যেতে পারেন।" } },
  accelsmb_review: { category: "marketing", text: {
    en: "Thank you for choosing {{1}}. How did we do? Please tell us here: {{2}} Reply STOP to opt out.",
    hi: "{{1}} चुनने के लिए धन्यवाद। आपका अनुभव कैसा रहा? यहाँ बताएँ: {{2}} संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}} বেছে নেওয়ার জন্য ধন্যবাদ। আপনার অভিজ্ঞতা কেমন ছিল? এখানে জানান: {{2}} বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_daily_brief: { category: "utility", text: {
    en: "{{1}}, today: {{2}}. Open AccelSMB for details.",
    hi: "{{1}}, आज: {{2}}। विवरण के लिए AccelSMB खोलें।",
    bn: "{{1}}, আজ: {{2}}। বিস্তারিত দেখতে AccelSMB খুলুন।" } },
} satisfies Record<string, WaTemplate>;
export type TemplateName = keyof typeof WA_TEMPLATES;
/** Meta has no Hinglish, so those customers get English. */
export const templateLocale = (l: Locale | null | undefined): "en" | "hi" | "bn" => (l === "hi" || l === "bn" ? l : "en");
export const renderTemplate = (name: TemplateName, locale: "en" | "hi" | "bn", params: string[]) =>
  WA_TEMPLATES[name].text[locale].replace(/\{\{(\d)\}\}/g, (_, n) => params[Number(n) - 1] ?? "");
