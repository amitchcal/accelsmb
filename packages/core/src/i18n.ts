import type { MessageStatus } from "./api.ts";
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
  inbox: ["Inbox", "इनबॉक्स", "ইনবক্স", "Inbox"],
  customers: ["Customers", "ग्राहक", "গ্রাহক", "Customers"],
  feedback: ["Feedback", "प्रतिक्रिया", "মতামত", "Feedback"],
  waitingChats: ["Chats waiting for you", "आपका इंतज़ार कर रही चैट", "আপনার অপেক্ষায় থাকা চ্যাট", "Aapka wait kar rahi chats"],
  openTickets: ["Complaints to settle", "सुलझाने वाली शिकायतें", "মেটানোর মতো অভিযোগ", "Suljhane wali shikayatein"],
  noChats: ["No chats yet. Messages from your website and WhatsApp appear here.", "अभी कोई चैट नहीं है। वेबसाइट और WhatsApp के संदेश यहाँ दिखेंगे।", "এখনও কোনো চ্যাট নেই। ওয়েবসাইট ও WhatsApp-এর বার্তা এখানে আসবে।", "Abhi koi chat nahi hai. Website aur WhatsApp ke messages yahan dikhenge."],
  needsYou: ["Needs you", "आपकी ज़रूरत है", "আপনাকে দরকার", "Aapki zaroorat hai"],
  aiReplying: ["AI is replying", "AI जवाब दे रहा है", "AI উত্তর দিচ্ছে", "AI reply kar raha hai"],
  youReplying: ["Your team is replying", "आपकी टीम जवाब दे रही है", "আপনার টিম উত্তর দিচ্ছে", "Aapki team reply kar rahi hai"],
  takeOver: ["Take over chat", "चैट खुद संभालें", "চ্যাট নিজে নিন", "Chat khud sambhalein"],
  giveBack: ["Give back to AI", "AI को वापस दें", "AI-কে ফিরিয়ে দিন", "AI ko wapas dein"],
  writeReply: ["Write a reply", "जवाब लिखें", "উত্তর লিখুন", "Reply likhein"],
  send: ["Send", "भेजें", "পাঠান", "Send karein"],
  windowClosed: ["WhatsApp allows free replies only within 24 hours of the customer's last message. Please call them instead.", "WhatsApp पर ग्राहक के आखिरी संदेश के 24 घंटे के भीतर ही जवाब दे सकते हैं। कृपया उन्हें कॉल करें।", "গ্রাহকের শেষ বার্তার ২৪ ঘণ্টার মধ্যেই WhatsApp-এ উত্তর দেওয়া যায়। অনুগ্রহ করে তাঁকে কল করুন।", "WhatsApp par customer ke aakhri message ke 24 ghante ke andar hi reply kar sakte hain. Kripya unhe call karein."],
  back: ["Back", "वापस", "ফিরে যান", "Wapas"],
  unknownCustomer: ["Website visitor", "वेबसाइट विज़िटर", "ওয়েবসাইট ভিজিটর", "Website visitor"],
  voiceNote: ["Voice note", "वॉइस नोट", "ভয়েস নোট", "Voice note"],
  statusTest: ["Test only, not sent", "सिर्फ़ टेस्ट, भेजा नहीं गया", "শুধু টেস্ট, পাঠানো হয়নি", "Sirf test, bheja nahi gaya"],
  statusFailed: ["Not delivered", "नहीं पहुँचा", "পৌঁছায়নি", "Deliver nahi hua"],
  statusSending: ["Sending", "भेजा जा रहा है", "পাঠানো হচ্ছে", "Bheja ja raha hai"],
  statusSent: ["Sent", "भेजा गया", "পাঠানো হয়েছে", "Bhej diya"],
  statusRead: ["Read", "पढ़ा गया", "পড়া হয়েছে", "Padh liya"],
  searchCustomers: ["Search name or number", "नाम या नंबर खोजें", "নাম বা নম্বর খুঁজুন", "Naam ya number search karein"],
  noCustomers: ["No customers yet. They appear here when someone writes, calls or leaves a number.", "अभी कोई ग्राहक नहीं है। कोई लिखे, कॉल करे या नंबर दे तो यहाँ दिखेगा।", "এখনও কোনো গ্রাহক নেই। কেউ লিখলে, কল করলে বা নম্বর দিলে এখানে দেখা যাবে।", "Abhi koi customer nahi hai. Koi likhe, call kare ya number de to yahan dikhega."],
  noCustomerMatch: ["No customer matches.", "कोई ग्राहक नहीं मिला।", "কোনো গ্রাহক মেলেনি।", "Koi customer nahi mila."],
  allStages: ["All", "सभी", "সব", "Sabhi"],
  stage: ["Stage", "स्थिति", "অবস্থা", "Stage"],
  stage_new: ["New", "नया", "নতুন", "Naya"],
  stage_contacted: ["Contacted", "संपर्क हुआ", "যোগাযোগ হয়েছে", "Contact hua"],
  stage_booked: ["Booked", "बुक हुआ", "বুক হয়েছে", "Book hua"],
  stage_won: ["Sale done", "बिक्री हुई", "বিক্রি হয়েছে", "Sale ho gayi"],
  stage_lost: ["Not interested", "रुचि नहीं", "আগ্রহ নেই", "Interest nahi"],
  notes: ["Notes", "नोट्स", "নোট", "Notes"],
  chats: ["Chats", "चैट", "চ্যাট", "Chats"],
  calls: ["Calls", "कॉल", "কল", "Calls"],
  orders: ["Orders", "ऑर्डर", "অর্ডার", "Orders"],
  callAnswered: ["Answered by AI voice", "AI वॉइस ने जवाब दिया", "AI ভয়েস উত্তর দিয়েছে", "AI voice ne jawab diya"],
  callMissed: ["Missed call", "मिस्ड कॉल", "মিসড কল", "Missed call"],
  callRecovered: ["WhatsApp message prepared", "WhatsApp संदेश तैयार किया गया", "WhatsApp বার্তা তৈরি হয়েছে", "WhatsApp message taiyaar kiya"],
  transcript: ["What was said", "क्या बात हुई", "কী কথা হয়েছে", "Kya baat hui"],
  followups: ["Follow-up messages", "फ़ॉलो-अप संदेश", "ফলো-আপ বার্তা", "Follow-up messages"],
  followupScheduled: ["Planned", "तय है", "নির্ধারিত", "Planned"],
  followupSent: ["Done", "हो गया", "হয়ে গেছে", "Ho gaya"],
  followupCancelled: ["Stopped", "रोका गया", "থামানো হয়েছে", "Rok diya"],
  askReview: ["Ask for a review", "समीक्षा माँगें", "রিভিউ চান", "Review maangein"],
  reviewAsked: ["Review request planned", "समीक्षा का अनुरोध तय हो गया", "রিভিউয়ের অনুরোধ নির্ধারিত হয়েছে", "Review request plan ho gayi"],
  needsPhone: ["This needs a customer who agreed to WhatsApp messages.", "इसके लिए ऐसा ग्राहक चाहिए जिसने WhatsApp संदेशों की सहमति दी हो।", "এর জন্য এমন গ্রাহক চাই যিনি WhatsApp বার্তায় সম্মতি দিয়েছেন।", "Iske liye aisa customer chahiye jisne WhatsApp messages ki permission di ho."],
  optedOut: ["Asked not to be messaged", "संदेश न भेजने को कहा है", "বার্তা না পাঠাতে বলেছেন", "Message na bhejne ko kaha hai"],
  addCustomer: ["Add customer", "ग्राहक जोड़ें", "গ্রাহক যোগ করুন", "Customer add karein"],
  noFeedback: ["No feedback yet.", "अभी कोई प्रतिक्रिया नहीं है।", "এখনও কোনো মতামত নেই।", "Abhi koi feedback nahi hai."],
  markSettled: ["Mark as settled", "सुलझ गया", "মিটে গেছে", "Suljh gaya"],
  settled: ["Settled", "सुलझ गया", "মিটে গেছে", "Suljh gaya"],
  dailyBrief: ["Daily summary", "दिन का सारांश", "দিনের সারাংশ", "Din ka summary"],
  briefAt9: ["Your first summary arrives at 9 PM.", "आपका पहला सारांश रात 9 बजे आएगा।", "আপনার প্রথম সারাংশ রাত ৯টায় আসবে।", "Aapka pehla summary raat 9 baje aayega."],
  newLeads: ["New leads", "नए लीड", "নতুন লিড", "Naye leads"],
  sales: ["Sales", "बिक्री", "বিক্রি", "Sales"],
  missedCalls: ["Missed calls", "मिस्ड कॉल", "মিসড কল", "Missed calls"],
  reviews: ["Reviews", "समीक्षाएँ", "রিভিউ", "Reviews"],
  getsBrief: ["Gets the 9 PM summary on WhatsApp", "रात 9 बजे WhatsApp पर सारांश मिले", "রাত ৯টায় WhatsApp-এ সারাংশ পাবেন", "Raat 9 baje WhatsApp par summary mile"],
  alertChat: ["A customer needs you", "एक ग्राहक को आपकी ज़रूरत है", "একজন গ্রাহকের আপনাকে দরকার", "Ek customer ko aapki zaroorat hai"],
  alertOrder: ["New order", "नया ऑर्डर", "নতুন অর্ডার", "Naya order"],
  alertOrderWaiting: ["An order is still waiting", "एक ऑर्डर अब भी इंतज़ार में है", "একটি অর্ডার এখনও অপেক্ষায়", "Ek order ab bhi wait kar raha hai"],
  alertRefund: ["A refund needs your help", "एक रिफ़ंड में आपकी मदद चाहिए", "একটি রিফান্ডে আপনার সাহায্য দরকার", "Ek refund mein aapki madad chahiye"],
  orderChanged: ["Someone else has just changed this order. Look again.", "किसी और ने अभी यह ऑर्डर बदला है। फिर देखें।", "অন্য কেউ এইমাত্র অর্ডারটি বদলেছেন। আবার দেখুন।", "Kisi aur ne abhi yeh order badla hai. Phir dekhein."],
  alertLead: ["New lead", "नया लीड", "নতুন লিড", "Naya lead"],
  alertTicket: ["An unhappy customer left feedback", "एक नाराज़ ग्राहक ने प्रतिक्रिया दी है", "একজন অসন্তুষ্ট গ্রাহক মতামত দিয়েছেন", "Ek naaraaz customer ne feedback diya hai"],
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
  if (code === "order_changed") return "orderChanged";
  if (code === "window_closed") return "windowClosed";
  if (code === "no_consent") return "needsPhone";
  if (code === "taken" || code === "invalid") return code;
  return "failed";
}

/** How a sent message's progress is worded. A received message has none. */
export const messageStatusKey = (s: MessageStatus): MessageKey | null =>
  s === "received" ? null : s === "test" ? "statusTest" : s === "failed" ? "statusFailed" : s === "read" ? "statusRead" : s === "queued" || s === "sending" ? "statusSending" : "statusSent";
const TAGS: Record<Locale, string> = { en: "en-IN", hi: "hi-IN-u-nu-latn", bn: "bn-IN-u-nu-latn", hinglish: "en-IN" };
/** Indian time: the clock for today, the date as well for any other day. */
export function when(iso: string, locale: Locale, now = new Date()): string {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d), at = new Date(iso), time = { hour: "numeric", minute: "2-digit" } as const;
  return new Intl.DateTimeFormat(TAGS[locale], { timeZone: "Asia/Kolkata", ...(day(at) === day(now) ? time : { day: "numeric", month: "short", ...time }) }).format(at);
}
