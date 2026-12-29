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
  accelsmb_preorder_accepted: { category: "utility", text: {
    en: "{{1}} has accepted your order {{2}} for {{3}}. Follow it here: {{4}} Thank you.",
    hi: "{{1}} ने {{3}} के लिए आपका ऑर्डर {{2}} स्वीकार कर लिया है। यहाँ देखें: {{4}} धन्यवाद।",
    bn: "{{1}} {{3}}-এর জন্য আপনার অর্ডার {{2}} নিয়েছে। এখানে দেখুন: {{4}} ধন্যবাদ।" } },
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
  accelsmb_campaign_offer: { category: "marketing", text: {
    en: "{{1}}: {{2}} Use code {{3}} by {{4}}. Reply STOP to opt out.",
    hi: "{{1}}: {{2}} {{4}} तक कोड {{3}} इस्तेमाल करें। संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}: {{2}} {{4}}-এর মধ্যে কোড {{3}} ব্যবহার করুন। বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_campaign_festival: { category: "marketing", text: {
    en: "{{1}} wishes you a happy {{2}}. {{3}} Reply STOP to opt out.",
    hi: "{{1}} की ओर से {{2}} की शुभकामनाएँ। {{3}} संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}-এর পক্ষ থেকে {{2}}-এর শুভেচ্ছা। {{3}} বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_campaign_news: { category: "marketing", text: {
    en: "News from {{1}}: {{2}} Reply STOP to opt out.",
    hi: "{{1}} की ओर से खबर: {{2}} संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}} থেকে খবর: {{2}} বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_lead_reply: { category: "marketing", text: {
    en: "Hello, this is {{1}}. We have your enquiry about {{2}}. Reply here with your question and we will help you at once. Reply STOP to opt out.",
    hi: "नमस्ते, {{1}} की ओर से। {{2}} के बारे में आपकी पूछताछ मिल गई है। अपना सवाल यहीं लिखें, हम तुरंत मदद करेंगे। संदेश बंद करने के लिए STOP लिखें।",
    bn: "নমস্কার, {{1}} থেকে বলছি। {{2}} নিয়ে আপনার বার্তা পেয়েছি। আপনার প্রশ্ন এখানে লিখুন, আমরা এখনই সাহায্য করব। বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_club_welcome: { category: "marketing", text: {
    en: "Welcome to the {{1}} club. Your code {{2}} gives you {{3}} off your next direct order: {{4}} Reply STOP to opt out.",
    hi: "{{1}} क्लब में आपका स्वागत है। कोड {{2}} से अगले सीधे ऑर्डर पर {{3}} की छूट पाएँ: {{4}} संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}} ক্লাবে স্বাগতম। {{2}} কোড দিয়ে পরের সরাসরি অর্ডারে {{3}} ছাড় পান: {{4}} বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_winback: { category: "marketing", text: {
    en: "Hello from {{1}}. We have not seen you for a while. {{2}} Visit us here: {{3}} Reply STOP to opt out.",
    hi: "{{1}} की ओर से नमस्ते। काफ़ी समय से आपसे मुलाकात नहीं हुई। {{2}} यहाँ देखें: {{3}} संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}} থেকে নমস্কার। অনেক দিন আপনার দেখা পাইনি। {{2}} এখানে দেখুন: {{3}} বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_reward: { category: "marketing", text: {
    en: "{{1}}: {{2}} points were added for you. You now have {{3}} points. Reply STOP to opt out.",
    hi: "{{1}}: आपको {{2}} पॉइंट मिले हैं। अब आपके पास {{3}} पॉइंट हैं। संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}: আপনি {{2}} পয়েন্ট পেয়েছেন। এখন আপনার {{3}} পয়েন্ট আছে। বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_apology: { category: "marketing", text: {
    en: "{{1}}: we are sorry we let you down. Code {{2}} gives you {{3}} off your next order. Reply STOP to opt out.",
    hi: "{{1}}: हमें खेद है कि आपको परेशानी हुई। कोड {{2}} से अगले ऑर्डर पर {{3}} की छूट मिलेगी। संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}: আপনার অসুবিধার জন্য আমরা দুঃখিত। {{2}} কোড দিয়ে পরের অর্ডারে {{3}} ছাড় পাবেন। বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_refill: { category: "marketing", text: {
    en: "{{1}}: it may be time to refill {{2}}. Order again here: {{3}} Reply STOP to opt out.",
    hi: "{{1}}: {{2}} फिर से लेने का समय हो सकता है। यहाँ ऑर्डर करें: {{3}} संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}: {{2}} আবার নেওয়ার সময় হতে পারে। এখানে অর্ডার করুন: {{3}} বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_revisit: { category: "marketing", text: {
    en: "{{1}}: it is {{2}} days since your last visit. Choose your next time here: {{3}} Reply STOP to opt out.",
    hi: "{{1}}: आपकी पिछली मुलाकात को {{2}} दिन हो गए हैं। अगला समय यहाँ चुनें: {{3}} संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}: আপনার শেষ আসার পর {{2}} দিন হয়েছে। পরের সময় এখানে বেছে নিন: {{3}} বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_absent: { category: "marketing", text: {
    en: "{{1}}: we have not seen you for {{2}} days. Is everything all right? Reply here if we can help you start again. Reply STOP to opt out.",
    hi: "{{1}}: आप {{2}} दिन से नहीं आए। सब ठीक है? फिर शुरू करने में मदद चाहिए तो यहीं लिखें। संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}: আপনি {{2}} দিন আসেননি। সব ঠিক আছে তো? আবার শুরু করতে সাহায্য লাগলে এখানে লিখুন। বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_renewal: { category: "utility", text: {
    en: "{{1}}: your plan {{2}} ends on {{3}}. Renew it here: {{4}} Thank you.",
    hi: "{{1}}: आपका प्लान {{2}} {{3}} को खत्म होगा। यहाँ रिन्यू करें: {{4}} धन्यवाद।",
    bn: "{{1}}: আপনার প্ল্যান {{2}} {{3}} তারিখে শেষ হবে। এখানে রিনিউ করুন: {{4}} ধন্যবাদ।" } },
  accelsmb_due: { category: "utility", text: {
    en: "{{1}}: a reminder. {{2}} is due on {{3}}. Write here if you need help. To stop these messages, reply STOP.",
    hi: "{{1}}: याद दिला रहे हैं। {{2}} की तारीख {{3}} है। मदद चाहिए तो यहीं लिखें। संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}: মনে করিয়ে দিচ্ছি। {{2}}, তারিখ {{3}}। সাহায্য লাগলে এখানে লিখুন। বার্তা বন্ধ করতে STOP লিখুন।" } },
  accelsmb_booking: { category: "utility", text: {
    en: "{{1}}: your booking for {{2}} is confirmed, {{3}}. See or cancel it here: {{4}} Thank you.",
    hi: "{{1}}: {{2}} के लिए आपकी बुकिंग पक्की है, {{3}}। यहाँ देखें या रद्द करें: {{4}} धन्यवाद।",
    bn: "{{1}}: {{2}}-এর বুকিং নিশ্চিত হয়েছে, {{3}}। এখানে দেখুন বা বাতিল করুন: {{4}} ধন্যবাদ।" } },
  accelsmb_booking_reminder: { category: "utility", text: {
    en: "{{1}}: a reminder of your booking for {{2}}, {{3}}. Details: {{4}} Thank you.",
    hi: "{{1}}: {{2}} की आपकी बुकिंग याद दिला रहे हैं, {{3}}। जानकारी: {{4}} धन्यवाद।",
    bn: "{{1}}: {{2}}-এর বুকিং মনে করিয়ে দিচ্ছি, {{3}}। বিস্তারিত: {{4}} ধন্যবাদ।" } },
  accelsmb_booking_cancelled: { category: "utility", text: {
    en: "{{1}}: your booking for {{2}}, {{3}}, was cancelled. Thank you.",
    hi: "{{1}}: {{2}} की आपकी बुकिंग, {{3}}, रद्द हो गई। धन्यवाद।",
    bn: "{{1}}: {{2}}-এর বুকিং, {{3}}, বাতিল হয়েছে। ধন্যবাদ।" } },
  accelsmb_queue: { category: "utility", text: {
    en: "{{1}}: your number is {{2}} for {{3}}. Watch the queue here: {{4}} Thank you.",
    hi: "{{1}}: {{3}} के लिए आपका नंबर {{2}} है। कतार यहाँ देखें: {{4}} धन्यवाद।",
    bn: "{{1}}: {{3}}-এর জন্য আপনার নম্বর {{2}}। লাইন এখানে দেখুন: {{4}} ধন্যবাদ।" } },
  accelsmb_queue_soon: { category: "utility", text: {
    en: "{{1}}: your turn is near. Number {{2}} is next but one or sooner. Please be ready. Thank you.",
    hi: "{{1}}: आपकी बारी आने वाली है। नंबर {{2}} बस एक के बाद या उससे पहले है। कृपया तैयार रहें। धन्यवाद।",
    bn: "{{1}}: আপনার পালা কাছে। নম্বর {{2}} আর একজনের পরে বা তার আগেই। তৈরি থাকুন। ধন্যবাদ।" } },
  accelsmb_waitlist_ready: { category: "utility", text: {
    en: "{{1}}: a place is free for you now, {{2}}. Please come within {{3}} minutes. Thank you.",
    hi: "{{1}}: अब आपके लिए जगह खाली है, {{2}}। कृपया {{3}} मिनट में आ जाएँ। धन्यवाद।",
    bn: "{{1}}: এখন আপনার জন্য জায়গা খালি, {{2}}। {{3}} মিনিটের মধ্যে আসুন। ধন্যবাদ।" } },
  accelsmb_estimate: { category: "utility", text: {
    en: "{{1}}: your estimate {{2}} for {{3}} is ready. See it and accept it here: {{4}} Thank you.",
    hi: "{{1}}: आपका अनुमान {{2}}, {{3}}, तैयार है। यहाँ देखें और स्वीकार करें: {{4}} धन्यवाद।",
    bn: "{{1}}: আপনার হিসাব {{2}}, {{3}}, তৈরি। এখানে দেখুন ও সম্মতি দিন: {{4}} ধন্যবাদ।" } },
  accelsmb_invoice: { category: "utility", text: {
    en: "{{1}}: invoice {{2}} for {{3}}. Pay it here: {{4}} Thank you.",
    hi: "{{1}}: बिल {{2}}, रकम {{3}}। यहाँ भुगतान करें: {{4}} धन्यवाद।",
    bn: "{{1}}: বিল {{2}}, মোট {{3}}। এখানে টাকা দিন: {{4}} ধন্যবাদ।" } },
  accelsmb_invoice_late: { category: "utility", text: {
    en: "{{1}}: invoice {{2}} for {{3}} was due on {{4}}. Pay it here: {{5}} If you have paid, please ignore this. Thank you.",
    hi: "{{1}}: बिल {{2}}, रकम {{3}}, {{4}} तक देना था। यहाँ भुगतान करें: {{5}} भुगतान हो गया हो तो इसे छोड़ दें। धन्यवाद।",
    bn: "{{1}}: বিল {{2}}, মোট {{3}}, {{4}} তারিখে দেওয়ার কথা ছিল। এখানে দিন: {{5}} দিয়ে থাকলে এটি উপেক্ষা করুন। ধন্যবাদ।" } },
  accelsmb_receipt: { category: "utility", text: {
    en: "{{1}} has received {{2}}. Your receipt: {{3}} Thank you.",
    hi: "{{1}} को {{2}} मिल गए। आपकी रसीद: {{3}} धन्यवाद।",
    bn: "{{1}} {{2}} পেয়েছে। আপনার রসিদ: {{3}} ধন্যবাদ।" } },
  accelsmb_report: { category: "utility", text: {
    en: "{{1}}: your report is ready. Open it privately here: {{2}} Thank you.",
    hi: "{{1}}: आपकी रिपोर्ट तैयार है। यहाँ निजी तौर पर खोलें: {{2}} धन्यवाद।",
    bn: "{{1}}: আপনার রিপোর্ট তৈরি। এখানে একান্তে খুলুন: {{2}} ধন্যবাদ।" } },
  accelsmb_progress: { category: "utility", text: {
    en: "{{1}}: news about {{2}}. {{3}} Thank you.",
    hi: "{{1}}: {{2}} के बारे में जानकारी। {{3}} धन्यवाद।",
    bn: "{{1}}: {{2}} সম্পর্কে খবর। {{3}} ধন্যবাদ।" } },
  accelsmb_series: { category: "marketing", text: {
    en: "{{1}}: {{2}} Reply STOP to opt out.",
    hi: "{{1}}: {{2}} संदेश बंद करने के लिए STOP लिखें।",
    bn: "{{1}}: {{2}} বার্তা বন্ধ করতে STOP লিখুন।" } },
} satisfies Record<string, WaTemplate>;
export type TemplateName = keyof typeof WA_TEMPLATES;
/** Meta has no Hinglish, so those customers get English. */
export const templateLocale = (l: Locale | null | undefined): "en" | "hi" | "bn" => (l === "hi" || l === "bn" ? l : "en");
export const renderTemplate = (name: TemplateName, locale: "en" | "hi" | "bn", params: string[]) =>
  WA_TEMPLATES[name].text[locale].replace(/\{\{(\d)\}\}/g, (_, n) => params[Number(n) - 1] ?? "");
