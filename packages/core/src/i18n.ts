import type { MessageStatus } from "./api.ts";
import { LOCALES, type Locale } from "./domain.ts";
import { ADVISOR_TEXTS } from "./i18n-advisor.ts";
import { TOOL_TEXTS } from "./i18n-tools.ts";
import { REACH_TEXTS } from "./i18n-reach.ts";
import { SWITCH_TEXTS } from "./i18n-switches.ts";

export const LOCALE_NAMES: Record<Locale, string> = { en: "English", hi: "हिन्दी", bn: "বাংলা", hinglish: "Hinglish" };

/** Order of each row: English, Hindi, Bengali, Hinglish. A missing translation is a type error. */
const T = {
  ...TOOL_TEXTS,
  ...SWITCH_TEXTS,
  ...ADVISOR_TEXTS,
  ...REACH_TEXTS,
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
  order_PLACED: ["Waiting for payment", "भुगतान का इंतज़ार", "পেমেন্টের অপেক্ষায়", "Payment ka intezaar"],
  order_RX_VERIFICATION: ["Check the prescription", "पर्चा जाँचें", "প্রেসক্রিপশন দেখুন", "Parcha check karein"],
  order_COD_CONFIRM: ["Waiting for the customer to confirm", "ग्राहक के पक्का करने का इंतज़ार", "গ্রাহকের নিশ্চিত করার অপেক্ষায়", "Customer ke confirm karne ka intezaar"],
  order_ACKNOWLEDGED: ["New", "नया", "নতুন", "Naya"],
  order_ACCEPTED: ["Accepted", "स्वीकार किया", "নেওয়া হয়েছে", "Accept kiya"],
  order_PACKING: ["Being prepared", "तैयार हो रहा है", "তৈরি হচ্ছে", "Taiyaar ho raha hai"],
  order_READY_FOR_DISPATCH: ["Ready", "तैयार", "তৈরি", "Taiyaar"],
  order_DISPATCHED: ["Given to a rider", "राइडर को दिया", "রাইডারকে দেওয়া হয়েছে", "Rider ko diya"],
  order_OUT_FOR_DELIVERY: ["On the way", "रास्ते में", "পথে আছে", "Raste mein"],
  order_DELIVERED: ["Handed over", "सौंप दिया", "হাতে দেওয়া হয়েছে", "De diya"],
  order_REJECTED: ["Refused", "मना किया", "ফিরিয়ে দেওয়া হয়েছে", "Mana kiya"],
  order_CANCELLED: ["Cancelled", "रद्द", "বাতিল", "Cancel hua"],
  do_ACKNOWLEDGED: ["Customer confirmed by phone", "ग्राहक ने फ़ोन पर पक्का किया", "গ্রাহক ফোনে নিশ্চিত করেছেন", "Customer ne phone par confirm kiya"],
  do_ACCEPTED: ["Accept", "स्वीकार करें", "অর্ডার নিন", "Accept karein"],
  do_PACKING: ["Start preparing", "तैयारी शुरू करें", "তৈরি শুরু করুন", "Taiyaari shuru karein"],
  do_READY_FOR_DISPATCH: ["Mark as ready", "तैयार है", "তৈরি হয়েছে", "Taiyaar hai"],
  do_DISPATCHED: ["Give to a rider", "राइडर को दें", "রাইডারকে দিন", "Rider ko dein"],
  do_OUT_FOR_DELIVERY: ["Rider has left", "राइडर निकल गया", "রাইডার বেরিয়েছেন", "Rider nikal gaya"],
  do_DELIVERED: ["Mark as handed over", "सौंप दिया", "হাতে দেওয়া হয়েছে", "De diya"],
  do_REJECTED: ["Refuse", "मना करें", "ফিরিয়ে দিন", "Mana karein"],
  do_CANCELLED: ["Cancel order", "ऑर्डर रद्द करें", "অর্ডার বাতিল করুন", "Order cancel karein"],
  noOrders: ["No orders yet. New ones appear here and ring.", "अभी कोई ऑर्डर नहीं। नए ऑर्डर यहाँ आएँगे और घंटी बजेगी।", "এখনও কোনো অর্ডার নেই। নতুন অর্ডার এখানে আসবে ও ঘণ্টা বাজবে।", "Abhi koi order nahi. Naye orders yahan aayenge aur ghanti bajegi."],
  finishedToday: ["Finished in the last 24 hours", "पिछले 24 घंटों में पूरे हुए", "গত ২৪ ঘণ্টায় শেষ হয়েছে", "Pichhle 24 ghanton mein poore hue"],
  takingOrders: ["Taking online orders", "ऑनलाइन ऑर्डर ले रहे हैं", "অনলাইন অর্ডার নেওয়া হচ্ছে", "Online orders le rahe hain"],
  ordersWaiting: ["New orders waiting", "नए ऑर्डर इंतज़ार में", "নতুন অর্ডার অপেক্ষায়", "Naye orders wait kar rahe hain"],
  soundOn: ["Turn on the bell", "घंटी चालू करें", "ঘণ্টা চালু করুন", "Ghanti chalu karein"],
  soundOff: ["Your browser is keeping the bell silent.", "ब्राउज़र ने घंटी बंद रखी है।", "ব্রাউজার ঘণ্টা বন্ধ রেখেছে।", "Browser ne ghanti band rakhi hai."],
  delivery: ["Delivery", "डिलीवरी", "ডেলিভারি", "Delivery"],
  pickup: ["Customer collects", "ग्राहक खुद लेगा", "গ্রাহক নিজে নেবেন", "Customer khud lega"],
  cashDue: ["Collect in cash", "नकद लेना है", "নগদে নিতে হবে", "Cash lena hai"],
  paidOnline: ["Paid online", "ऑनलाइन भुगतान हुआ", "অনলাইনে টাকা দেওয়া হয়েছে", "Online paid"],
  paidCash: ["Paid in cash", "नकद मिला", "নগদ পাওয়া গেছে", "Cash mila"],
  refund_due: ["Refund on its way", "रिफ़ंड जा रहा है", "রিফান্ড পাঠানো হচ্ছে", "Refund ja raha hai"],
  refund_done: ["Refunded in full", "पूरा रिफ़ंड हुआ", "পুরো রিফান্ড হয়েছে", "Poora refund hua"],
  refund_failed: ["Refund failed. Return the money from your Razorpay account.", "रिफ़ंड नहीं हुआ। अपने Razorpay खाते से पैसे लौटाएँ।", "রিফান্ড হয়নি। আপনার Razorpay অ্যাকাউন্ট থেকে টাকা ফেরত দিন।", "Refund nahi hua. Apne Razorpay account se paise lautayein."],
  reasonAsk: ["Tell the customer why", "ग्राहक को कारण बताएँ", "গ্রাহককে কারণ জানান", "Customer ko wajah batayein"],
  expectedBy: ["Promised by", "इस समय तक का वादा", "এই সময়ের কথা দেওয়া", "Is samay tak ka vaada"],
  deliveryFee: ["Delivery fee", "डिलीवरी शुल्क", "ডেলিভারি চার্জ", "Delivery fee"],
  total: ["Total", "कुल", "মোট", "Total"],
  history: ["History", "अब तक क्या हुआ", "এ পর্যন্ত যা হয়েছে", "Ab tak kya hua"],
  call: ["Call", "कॉल करें", "কল করুন", "Call karein"],
  openMap: ["Open in Maps", "Maps में खोलें", "Maps-এ খুলুন", "Maps mein kholein"],
  outlet: ["Outlet", "आउटलेट", "আউটলেট", "Outlet"],
  allOutlets: ["All outlets", "सभी आउटलेट", "সব আউটলেট", "Sabhi outlets"],
  riders: ["Riders", "राइडर", "রাইডার", "Riders"],
  addRider: ["Add rider", "राइडर जोड़ें", "রাইডার যোগ করুন", "Rider jodein"],
  noRiders: ["No riders yet. Add the people who deliver for you.", "अभी कोई राइडर नहीं। अपने डिलीवरी वाले लोगों को जोड़ें।", "এখনও কোনো রাইডার নেই। যাঁরা ডেলিভারি করেন তাঁদের যোগ করুন।", "Abhi koi rider nahi. Apne delivery wale logon ko jodein."],
  chooseRider: ["Choose a rider", "राइडर चुनें", "রাইডার বাছুন", "Rider chunein"],
  changeRider: ["Choose another rider", "दूसरा राइडर चुनें", "অন্য রাইডার বাছুন", "Doosra rider chunein"],
  otherCompany: ["Or a delivery company", "या डिलीवरी कंपनी", "অথবা ডেলিভারি কোম্পানি", "Ya delivery company"],
  companyName: ["Company name", "कंपनी का नाम", "কোম্পানির নাম", "Company ka naam"],
  trackingLink: ["Tracking link (optional)", "ट्रैकिंग लिंक (ज़रूरी नहीं)", "ট্র্যাকিং লিঙ্ক (ঐচ্ছিক)", "Tracking link (zaroori nahi)"],
  sendRiderLink: ["Send the link to the rider on WhatsApp", "राइडर को WhatsApp पर लिंक भेजें", "রাইডারকে WhatsApp-এ লিঙ্ক পাঠান", "Rider ko WhatsApp par link bhejein"],
  copyLink: ["Copy link", "लिंक कॉपी करें", "লিঙ্ক কপি করুন", "Link copy karein"],
  copied: ["Copied", "कॉपी हो गया", "কপি হয়েছে", "Copy ho gaya"],
  deliveryPhoto: ["Photo of the delivery", "डिलीवरी की तस्वीर", "ডেলিভারির ছবি", "Delivery ki photo"],
  riderMap: ["Where the rider is", "राइडर कहाँ है", "রাইডার কোথায়", "Rider kahan hai"],
  riderStart: ["I have the order, start delivery", "ऑर्डर मिल गया, डिलीवरी शुरू करें", "অর্ডার পেয়েছি, ডেলিভারি শুরু করুন", "Order mil gaya, delivery shuru karein"],
  riderShares: ["Your position is shown to the customer and the outlet until you deliver. Keep this page open.", "डिलीवरी होने तक आपकी लोकेशन ग्राहक और दुकान को दिखेगी। यह पेज खुला रखें।", "ডেলিভারি পর্যন্ত আপনার লোকেশন গ্রাহক ও দোকান দেখবে। এই পাতা খোলা রাখুন।", "Delivery hone tak aapki location customer aur outlet ko dikhegi. Yeh page khula rakhein."],
  riderNoGps: ["Your phone is not sharing its location. You can still deliver.", "फ़ोन लोकेशन नहीं दे रहा। फिर भी आप डिलीवरी कर सकते हैं।", "ফোন লোকেশন দিচ্ছে না। তবু আপনি ডেলিভারি করতে পারেন।", "Phone location nahi de raha. Phir bhi aap delivery kar sakte hain."],
  riderCode: ["Ask the customer for their 4-digit code", "ग्राहक से 4 अंकों का कोड पूछें", "গ্রাহকের কাছে ৪ সংখ্যার কোড চান", "Customer se 4-digit code poochein"],
  riderDeliver: ["Delivered", "डिलीवर हो गया", "ডেলিভারি হয়েছে", "Deliver ho gaya"],
  riderPhoto: ["No code? Take a photo", "कोड नहीं है? फ़ोटो लें", "কোড নেই? ছবি তুলুন", "Code nahi hai? Photo lein"],
  riderDone: ["Delivered. Thank you.", "डिलीवर हो गया। धन्यवाद।", "ডেলিভারি হয়েছে। ধন্যবাদ।", "Deliver ho gaya. Dhanyavaad."],
  riderOver: ["This delivery is no longer with you.", "यह डिलीवरी अब आपके पास नहीं है।", "এই ডেলিভারি আর আপনার কাছে নেই।", "Yeh delivery ab aapke paas nahi hai."],
  riderWrongCode: ["That is not the customer's code. Ask again.", "यह ग्राहक का कोड नहीं है। फिर पूछें।", "এটি গ্রাহকের কোড নয়। আবার জিজ্ঞাসা করুন।", "Yeh customer ka code nahi hai. Phir poochein."],
  riderLocked: ["Too many wrong codes. Take a photo instead.", "कई बार गलत कोड डाला गया। अब फ़ोटो लें।", "অনেকবার ভুল কোড দেওয়া হয়েছে। এবার ছবি তুলুন।", "Kai baar galat code dala gaya. Ab photo lein."],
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
const REACH_ERRORS = { switched_off: "switchedOff", last_owner: "lastOwner", free_mail: "freeMail", need_password: "mailboxRefused", mailbox_refused: "mailboxRefused", no_mailbox: "noMailbox", mailbox_problem: "why_mailbox", not_warm: "notWarm", pause_first: "pauseFirst", organisation_exists: "taken", no_place: "noPlace", finder_down: "finderDown" } as const satisfies Record<string, MessageKey>;
export function errorKey(e: unknown): MessageKey {
  const code = (e as { code?: string } | null)?.code;
  if (code === "offline") return "offline";
  if (code === "invalid_code") return "wrongCode";
  if (code === "rate_limited") return "tooMany";
  if (code === "wrong_code") return "riderWrongCode";
  if (code === "code_locked") return "riderLocked";
  if (code === "order_changed") return "orderChanged";
  if (code === "window_closed") return "windowClosed";
  const reach = code && Object.hasOwn(REACH_ERRORS, code) ? REACH_ERRORS[code as keyof typeof REACH_ERRORS] : null;
  if (reach) return reach;
  if (code === "slot_taken") return "slotTaken";
  if (code === "party_too_large") return "tooManyPeople";
  if (code === "not_enough_points") return "fewPoints";
  if (code === "call_not_allowed") return "noCallAllowed";
  if (code === "prescription") return "checkRxFirst";
  if (code?.startsWith("courier_")) return "courierFailed";
  if (code === "not_set_up" || code === "no_online_payment") return "notSetUp";
  if (code === "budget_used") return "co_budgetUsed";
  if (code === "not_ready") return "co_notReady";
  if (code === "open_first") return "co_openFirst";
  if (code === "already_there") return "co_alreadyThere";
  if (code === "photo_in_use") return "ph_busy";
  if (code === "expired" || code === "unavailable" || code === "plan_ended" || code === "coupon") return "outOfDate";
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
/** A calendar day such as 2026-12-25, written the way the reader writes it. The year is added only when it is not this year. */
export const dayText = (day: string, locale: Locale) => new Intl.DateTimeFormat(TAGS[locale], { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", ...(day.slice(0, 4) === new Date(Date.now() + 19_800_000).toISOString().slice(0, 4) ? {} : { year: "numeric" }) }).format(new Date(`${day}T00:00:00Z`));
export const timeText = (iso: string, locale: Locale) => new Intl.DateTimeFormat(TAGS[locale], { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
