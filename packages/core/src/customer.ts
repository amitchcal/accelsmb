import { DAYS, type Day, type Locale } from "./domain.ts";
import { CUSTOMER_TOOL_TEXTS } from "./customer-tools.ts";
import type { Hours } from "./schemas.ts";

/** What customers read on client websites and in chats. Same order as the owner texts: English, Hindi, Bengali, Hinglish. */
const T = {
  ...CUSTOMER_TOOL_TEXTS,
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
  askUs: ["Ask us", "हमसे पूछें", "আমাদের জিজ্ঞাসা করুন", "Humse poochein"],
  adviceForPerson: ["That is a question for a person, not for me. I have asked our team to reply to you here.", "इस सवाल का जवाब मैं नहीं, हमारी टीम का कोई व्यक्ति देगा। मैंने उनसे यहीं जवाब देने को कहा है।", "এই প্রশ্নের উত্তর আমি নয়, আমাদের টিমের একজন দেবেন। আমি তাঁদের এখানে উত্তর দিতে বলেছি।", "Is sawaal ka jawab main nahi, hamari team ka koi vyakti dega. Maine unse yahin jawab dene ko kaha hai."],
  fundRisk: ["Mutual fund investments are subject to market risks, read all scheme related documents carefully.", "म्यूचुअल फंड निवेश बाज़ार जोखिमों के अधीन हैं, योजना से जुड़े सभी दस्तावेज़ ध्यान से पढ़ें।", "মিউচুয়াল ফান্ডে বিনিয়োগ বাজারগত ঝুঁকির অধীন, প্রকল্প সংক্রান্ত সব নথি মন দিয়ে পড়ুন।", "Mutual fund investments are subject to market risks, read all scheme related documents carefully."],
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
  orderOnline: ["Order online", "ऑनलाइन ऑर्डर करें", "অনলাইনে অর্ডার করুন", "Online order karein"],
  add: ["Add", "जोड़ें", "যোগ করুন", "Add karein"],
  less: ["One less", "एक कम", "একটি কম", "Ek kam"],
  more: ["One more", "एक और", "আরও একটি", "Ek aur"],
  yourOrder: ["Your order", "आपका ऑर्डर", "আপনার অর্ডার", "Aapka order"],
  checkout: ["Continue", "आगे बढ़ें", "এগিয়ে যান", "Aage badhein"],
  changeItems: ["Change items", "आइटम बदलें", "আইটেম বদলান", "Items badlein"],
  delivery: ["Delivery", "डिलीवरी", "ডেলিভারি", "Delivery"],
  pickup: ["I will collect it", "मैं खुद ले जाऊँगा/जाऊँगी", "আমি নিজে নিয়ে যাব", "Main khud le jaunga/jaungi"],
  pickupFrom: ["Collect from", "यहाँ से लें", "এখান থেকে নিন", "Yahan se lein"],
  mapHelp: ["Move the map until the pin is on your door.", "नक्शे को खिसकाएँ, जब तक पिन आपके दरवाज़े पर न आ जाए।", "পিনটি আপনার দরজায় না আসা পর্যন্ত ম্যাপ সরান।", "Map ko khiskayein jab tak pin aapke darwaze par na aa jaye."],
  mapLabel: ["Map for choosing the delivery place. Use the arrow keys to move it.", "डिलीवरी की जगह चुनने का नक्शा। इसे तीर वाली कुंजियों से खिसकाएँ।", "ডেলিভারির জায়গা বাছার ম্যাপ। তীর চিহ্নের বোতাম দিয়ে সরান।", "Delivery ki jagah chunne ka map. Arrow keys se khiskayein."],
  useLocation: ["Use my location", "मेरी लोकेशन लें", "আমার লোকেশন নিন", "Meri location lein"],
  noLocation: ["Your phone did not share its location. Move the map instead.", "फ़ोन से लोकेशन नहीं मिली। नक्शा खिसकाकर चुनें।", "ফোন থেকে লোকেশন পাওয়া যায়নি। ম্যাপ সরিয়ে বাছুন।", "Phone se location nahi mili. Map khiska kar chunein."],
  address: ["Flat, building and street", "फ़्लैट, बिल्डिंग और गली", "ফ্ল্যাট, বাড়ি ও রাস্তা", "Flat, building aur gali"],
  orderNote: ["Note for the outlet (optional)", "दुकान के लिए नोट (ज़रूरी नहीं)", "দোকানের জন্য নোট (ঐচ্ছিক)", "Outlet ke liye note (zaroori nahi)"],
  orderUpdates: ["We send news of this order to this number on WhatsApp.", "इस ऑर्डर की जानकारी हम इसी नंबर पर WhatsApp से भेजेंगे।", "এই অর্ডারের খবর আমরা এই নম্বরে WhatsApp-এ পাঠাব।", "Is order ki khabar hum isi number par WhatsApp se bhejenge."],
  orderConsent: ["You may also message me after this order, for example to ask for a review", "इस ऑर्डर के बाद भी मुझे संदेश भेज सकते हैं, जैसे समीक्षा माँगने के लिए", "এই অর্ডারের পরেও আমাকে বার্তা পাঠাতে পারেন, যেমন রিভিউ চাইতে", "Is order ke baad bhi mujhe message kar sakte hain, jaise review maangne ke liye"],
  howPay: ["How will you pay?", "भुगतान कैसे करेंगे?", "কীভাবে টাকা দেবেন?", "Payment kaise karenge?"],
  payOnline: ["UPI or card, now", "UPI या कार्ड से, अभी", "UPI বা কার্ডে, এখনই", "UPI ya card se, abhi"],
  payCash: ["Cash, when it arrives", "नकद, ऑर्डर मिलने पर", "নগদে, অর্ডার পেলে", "Cash, order milne par"],
  noWayToPay: ["Please call us to place this order.", "यह ऑर्डर देने के लिए हमें कॉल करें।", "এই অর্ডার দিতে আমাদের কল করুন।", "Yeh order dene ke liye humein call karein."],
  placeOrder: ["Place order", "ऑर्डर करें", "অর্ডার দিন", "Order karein"],
  subtotal: ["Items", "आइटम", "আইটেম", "Items"],
  deliveryFee: ["Delivery fee", "डिलीवरी शुल्क", "ডেলিভারি চার্জ", "Delivery fee"],
  total: ["Total", "कुल", "মোট", "Total"],
  aboutMinutes: ["About {n} minutes", "लगभग {n} मिनट", "আনুমানিক {n} মিনিট", "Lagbhag {n} minute"],
  p_closed: ["We are closed now. Please order when we open.", "अभी हम बंद हैं। खुलने पर ऑर्डर करें।", "আমরা এখন বন্ধ। খুললে অর্ডার করুন।", "Abhi hum band hain. Khulne par order karein."],
  p_too_far: ["We do not deliver to that place yet.", "हम अभी उस जगह डिलीवरी नहीं करते।", "আমরা এখনও ওই জায়গায় ডেলিভারি করি না।", "Hum abhi us jagah delivery nahi karte."],
  p_no_outlet: ["Choose where the order should go.", "चुनें कि ऑर्डर कहाँ चाहिए।", "অর্ডার কোথায় যাবে বেছে নিন।", "Chunein ki order kahan chahiye."],
  p_paused: ["We are not taking orders just now. Please try a little later.", "अभी हम ऑर्डर नहीं ले रहे। थोड़ी देर बाद कोशिश करें।", "এখন আমরা অর্ডার নিচ্ছি না। একটু পরে চেষ্টা করুন।", "Abhi hum order nahi le rahe. Thodi der baad try karein."],
  p_unavailable: ["Some items are finished at this outlet:", "इस दुकान पर ये आइटम खत्म हैं:", "এই দোকানে এগুলো শেষ:", "Is outlet par yeh items khatam hain:"],
  removeThem: ["Remove them", "इन्हें हटाएँ", "এগুলো বাদ দিন", "Inhein hatayein"],
  p_minimum: ["The smallest order we take is", "हम कम से कम इतने का ऑर्डर लेते हैं:", "আমরা কমপক্ষে এত টাকার অর্ডার নিই:", "Hum kam se kam itne ka order lete hain:"],
  priceChanged: ["The total has changed. Please look again before you order.", "कुल रकम बदल गई है। ऑर्डर से पहले फिर देखें।", "মোট টাকা বদলে গেছে। অর্ডারের আগে আবার দেখুন।", "Total badal gaya hai. Order se pehle phir dekhein."],
  orderFailed: ["Your order was not placed. Please try again.", "आपका ऑर्डर नहीं हुआ। फिर कोशिश करें।", "আপনার অর্ডার হয়নি। আবার চেষ্টা করুন।", "Aapka order nahi hua. Phir se try karein."],
  tooManyOrders: ["Too many unfinished orders from this number. Please wait an hour or call us.", "इस नंबर से कई अधूरे ऑर्डर हैं। एक घंटा रुकें या हमें कॉल करें।", "এই নম্বর থেকে অনেক অসম্পূর্ণ অর্ডার আছে। এক ঘণ্টা অপেক্ষা করুন বা কল করুন।", "Is number se kai adhoore orders hain. Ek ghanta rukein ya humein call karein."],
  st_ACKNOWLEDGED: ["Received", "मिल गया", "পাওয়া গেছে", "Mil gaya"],
  st_ACCEPTED: ["Accepted", "स्वीकार", "নেওয়া হয়েছে", "Accept hua"],
  st_PACKING: ["Preparing", "तैयारी", "তৈরি", "Taiyaari"],
  st_OUT_FOR_DELIVERY: ["On the way", "रास्ते में", "পথে", "Raste mein"],
  st_READY_FOR_DISPATCH: ["Ready to collect", "ले जाने के लिए तैयार", "নেওয়ার জন্য তৈরি", "Le jaane ke liye taiyaar"],
  st_DELIVERED: ["Handed over", "मिल गया", "হাতে পেয়েছেন", "Aapko mil gaya"],
  cs_PLACED: ["Waiting for your payment", "आपके भुगतान का इंतज़ार है", "আপনার পেমেন্টের অপেক্ষায়", "Aapke payment ka intezaar hai"],
  cs_RX_VERIFICATION: ["We are checking your prescription", "हम आपका पर्चा जाँच रहे हैं", "আমরা আপনার প্রেসক্রিপশন দেখছি", "Hum aapka parcha check kar rahe hain"],
  cs_COD_CONFIRM: ["Confirm this order from your WhatsApp", "इस ऑर्डर को अपने WhatsApp से पक्का करें", "আপনার WhatsApp থেকে অর্ডারটি নিশ্চিত করুন", "Is order ko apne WhatsApp se confirm karein"],
  cs_ACKNOWLEDGED: ["The outlet has your order", "आपका ऑर्डर दुकान को मिल गया", "দোকান আপনার অর্ডার পেয়েছে", "Outlet ko aapka order mil gaya"],
  cs_ACCEPTED: ["Your order is accepted", "आपका ऑर्डर स्वीकार हो गया", "আপনার অর্ডার নেওয়া হয়েছে", "Aapka order accept ho gaya"],
  cs_PACKING: ["Your order is being prepared", "आपका ऑर्डर तैयार हो रहा है", "আপনার অর্ডার তৈরি হচ্ছে", "Aapka order taiyaar ho raha hai"],
  cs_READY_FOR_DISPATCH: ["Your order is ready", "आपका ऑर्डर तैयार है", "আপনার অর্ডার তৈরি", "Aapka order taiyaar hai"],
  cs_DISPATCHED: ["A rider is picking up your order", "राइडर आपका ऑर्डर ले रहा है", "রাইডার আপনার অর্ডার নিচ্ছেন", "Rider aapka order le raha hai"],
  cs_OUT_FOR_DELIVERY: ["Your order is on its way", "आपका ऑर्डर रास्ते में है", "আপনার অর্ডার রওনা হয়েছে", "Aapka order raste mein hai"],
  cs_DELIVERED: ["Your order was handed over", "आपका ऑर्डर मिल गया", "আপনার অর্ডার দেওয়া হয়েছে", "Aapka order mil gaya"],
  cs_REJECTED: ["The outlet could not take your order", "दुकान आपका ऑर्डर नहीं ले सकी", "দোকান আপনার অর্ডার নিতে পারেনি", "Outlet aapka order nahi le saka"],
  cs_CANCELLED: ["This order was cancelled", "यह ऑर्डर रद्द हो गया", "এই অর্ডার বাতিল হয়েছে", "Yeh order cancel ho gaya"],
  codHelp: ["We sent a message to your WhatsApp number. Reply YES to it, or open its link. We start only after that. An order nobody confirms is cancelled after 30 minutes.", "हमने आपके WhatsApp नंबर पर संदेश भेजा है। उस पर YES लिखें या उसका लिंक खोलें। इसके बाद ही हम शुरू करेंगे। पक्का न होने पर ऑर्डर 30 मिनट बाद रद्द हो जाता है।", "আমরা আপনার WhatsApp নম্বরে বার্তা পাঠিয়েছি। তাতে YES লিখুন বা লিঙ্কটি খুলুন। তার পরেই আমরা শুরু করব। নিশ্চিত না হলে ৩০ মিনিট পরে অর্ডার বাতিল হয়।", "Humne aapke WhatsApp number par message bheja hai. Us par YES likhein ya uska link kholein. Uske baad hi hum shuru karenge. Confirm na hone par order 30 minute baad cancel ho jata hai."],
  confirmOrder: ["Confirm my order", "मेरा ऑर्डर पक्का करें", "আমার অর্ডার নিশ্চিত করুন", "Mera order confirm karein"],
  payNow: ["Pay now", "अभी भुगतान करें", "এখনই টাকা দিন", "Abhi pay karein"],
  payHelp: ["The outlet starts once your payment arrives. An unpaid order is cancelled after 30 minutes.", "भुगतान मिलते ही दुकान शुरू करेगी। भुगतान न होने पर ऑर्डर 30 मिनट बाद रद्द हो जाता है।", "পেমেন্ট এলেই দোকান শুরু করবে। টাকা না এলে ৩০ মিনিট পরে অর্ডার বাতিল হয়।", "Payment milte hi outlet shuru karega. Payment na hone par order 30 minute baad cancel ho jata hai."],
  payChecking: ["We are checking your payment. If money has left your account, do not pay again.", "हम आपका भुगतान जाँच रहे हैं। अगर पैसे कट गए हैं, तो दोबारा भुगतान न करें।", "আমরা আপনার পেমেন্ট দেখছি। টাকা কেটে থাকলে আবার দেবেন না।", "Hum aapka payment check kar rahe hain. Agar paise kat gaye hain to dobara pay na karein."],
  payFailed: ["The payment window did not open. Please try again.", "भुगतान की विंडो नहीं खुली। फिर कोशिश करें।", "পেমেন্টের উইন্ডো খোলেনি। আবার চেষ্টা করুন।", "Payment window nahi khuli. Phir se try karein."],
  practicePay: ["Practice payment. No money moves.", "अभ्यास भुगतान। कोई पैसा नहीं कटेगा।", "অনুশীলনের পেমেন্ট। কোনো টাকা কাটবে না।", "Practice payment. Koi paisa nahi katega."],
  cancelOrder: ["Cancel order", "ऑर्डर रद्द करें", "অর্ডার বাতিল করুন", "Order cancel karein"],
  cancelSure: ["Cancel this order?", "यह ऑर्डर रद्द करें?", "এই অর্ডার বাতিল করবেন?", "Yeh order cancel karein?"],
  keepOrder: ["Keep it", "रहने दें", "থাক", "Rehne dein"],
  expectedAt: ["Expected by", "इस समय तक", "এই সময়ের মধ্যে", "Is samay tak"],
  yourRider: ["Your rider", "आपका राइडर", "আপনার রাইডার", "Aapka rider"],
  riderCode: ["Delivery code", "डिलीवरी कोड", "ডেলিভারি কোড", "Delivery code"],
  riderCodeHelp: ["Give this code only when the order is in your hands.", "यह कोड तभी दें जब ऑर्डर आपके हाथ में हो।", "অর্ডার হাতে পেলে তবেই এই কোড দিন।", "Yeh code tabhi dein jab order aapke haath mein ho."],
  followRider: ["Follow the delivery", "डिलीवरी देखें", "ডেলিভারি দেখুন", "Delivery dekhein"],
  riderMap: ["Map showing your rider", "आपके राइडर का नक्शा", "আপনার রাইডারের ম্যাপ", "Aapke rider ka map"],
  refund_due: ["Your full payment is being returned.", "आपका पूरा भुगतान वापस किया जा रहा है।", "আপনার পুরো টাকা ফেরত দেওয়া হচ্ছে।", "Aapka poora payment wapas kiya ja raha hai."],
  refund_done: ["Your full payment was returned. Banks can take a few days to show it.", "आपका पूरा भुगतान वापस कर दिया गया। बैंक में दिखने में कुछ दिन लग सकते हैं।", "আপনার পুরো টাকা ফেরত দেওয়া হয়েছে। ব্যাঙ্কে দেখাতে কয়েক দিন লাগতে পারে।", "Aapka poora payment wapas kar diya gaya. Bank mein dikhne mein kuch din lag sakte hain."],
  refund_failed: ["Your refund needs our attention. We are on it; please call us if you wish.", "आपके रिफ़ंड पर हम काम कर रहे हैं। चाहें तो हमें कॉल करें।", "আপনার রিফান্ড নিয়ে আমরা কাজ করছি। চাইলে কল করুন।", "Aapke refund par hum kaam kar rahe hain. Chahein to humein call karein."],
  paid: ["Paid", "भुगतान हो गया", "টাকা দেওয়া হয়েছে", "Paid"],
  toPay: ["To pay in cash", "नकद देना है", "নগদে দিতে হবে", "Cash dena hai"],
  receipt: ["Print or save receipt", "रसीद प्रिंट या सेव करें", "রসিদ প্রিন্ট বা সেভ করুন", "Receipt print ya save karein"],
  orderNumber: ["Order", "ऑर्डर", "অর্ডার", "Order"],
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
  /\b(human|real person|agent|manager|owner|complaint|complain|refund|insaan|shikayat|call me|(talk|speak) (to|with) (a |some|your )?(person|someone|somebody|one|staff|team)|kisi se baat)\b|शिकायत|इंसान|मैनेजर|रिफंड|অভিযোগ|ম্যানেজার|মানুষের সঙ্গে|রিফান্ড/i.test(text);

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
