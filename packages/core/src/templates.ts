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
  accelsmb_cod_confirm: { category: "utility", text: {
    en: "{{1}}: you placed order {{2}} for {{3}}, to pay in cash. Reply YES or open this link to confirm it: {{4}} We start only after you confirm.",
    hi: "{{1}}: आपने ऑर्डर {{2}} किया है, {{3}} नकद देने हैं। पक्का करने के लिए YES लिखें या यह लिंक खोलें: {{4}} आपके पक्का करने के बाद ही हम बनाना शुरू करेंगे।",
    bn: "{{1}}: আপনি অর্ডার {{2}} দিয়েছেন, {{3}} নগদে দেবেন। নিশ্চিত করতে YES লিখুন বা এই লিঙ্ক খুলুন: {{4}} আপনি নিশ্চিত করলে তবেই আমরা শুরু করব।" } },
  accelsmb_order_accepted: { category: "utility", text: {
    en: "{{1}} has accepted your order {{2}}. Expected in about {{3}} minutes. Follow it here: {{4}} Thank you.",
    hi: "{{1}} ने आपका ऑर्डर {{2}} स्वीकार कर लिया है। लगभग {{3}} मिनट लगेंगे। यहाँ देखें: {{4}} धन्यवाद।",
    bn: "{{1}} আপনার অর্ডার {{2}} নিয়েছে। প্রায় {{3}} মিনিট লাগবে। এখানে দেখুন: {{4}} ধন্যবাদ।" } },
  accelsmb_order_out: { category: "utility", text: {
    en: "{{1}}: your order {{2}} is on its way. See the rider and your delivery code here: {{3}} Give the code only when you have the order.",
    hi: "{{1}}: आपका ऑर्डर {{2}} रास्ते में है। राइडर और डिलीवरी कोड यहाँ देखें: {{3}} कोड तभी दें जब ऑर्डर मिल जाए।",
    bn: "{{1}}: আপনার অর্ডার {{2}} রওনা হয়েছে। রাইডার ও ডেলিভারি কোড এখানে দেখুন: {{3}} অর্ডার হাতে পেলে তবেই কোড দিন।" } },
  accelsmb_order_cancelled: { category: "utility", text: {
    en: "{{1}}: your order {{2}} was cancelled. If you paid online, the full amount will be returned to you.",
    hi: "{{1}}: आपका ऑर्डर {{2}} रद्द हो गया। अगर आपने ऑनलाइन भुगतान किया था, तो पूरी रकम वापस की जाएगी।",
    bn: "{{1}}: আপনার অর্ডার {{2}} বাতিল হয়েছে। অনলাইনে টাকা দিয়ে থাকলে পুরো টাকা ফেরত দেওয়া হবে।" } },
  accelsmb_order_link: { category: "utility", text: {
    en: "{{1}}: your basket is ready. Add your address and pay here: {{2}} Thank you.",
    hi: "{{1}}: आपकी टोकरी तैयार है। पता भरें और यहाँ भुगतान करें: {{2}} धन्यवाद।",
    bn: "{{1}}: আপনার ঝুড়ি তৈরি। ঠিকানা দিন ও এখানে টাকা দিন: {{2}} ধন্যবাদ।" } },
} satisfies Record<string, WaTemplate>;
export type TemplateName = keyof typeof WA_TEMPLATES;
/** Meta has no Hinglish, so those customers get English. */
export const templateLocale = (l: Locale | null | undefined): "en" | "hi" | "bn" => (l === "hi" || l === "bn" ? l : "en");
export const renderTemplate = (name: TemplateName, locale: "en" | "hi" | "bn", params: string[]) =>
  WA_TEMPLATES[name].text[locale].replace(/\{\{(\d)\}\}/g, (_, n) => params[Number(n) - 1] ?? "");
