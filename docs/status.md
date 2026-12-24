# Status by story

| Story | State | What is there | What is missing |
|---|---|---|---|
| ADM-01 | Built, partly live | Create and suspend clients, business type, modules, saved domain | Pointing a domain through Cloudflare. The program is ready for it (`CUSTOM_DOMAINS`), untested with a real domain |
| ADM-02 | Built | Profile, hours, catalog, prices, staff and roles, read by the website, chatbot and voice instructions | |
| DFY-01 | Built | Health per client: WhatsApp state, events, budget, leads; client switcher | Live figures need live accounts |
| DFY-02 | Built | Three roles, four manager switches, enforced in the server; client separation enforced in the database | |
| PLT-01 | Built, partly checked | Responsive website, installable web app, Android and iPhone app, browser alerts with a test button | Alert delivery is untested; alerts in the phone app while it is closed |
| PLT-02 | Built, partly | Owner screens in English, Hindi, Bengali and Hinglish | Agency screens and client legal pages are English only; a native speaker should review the wording |
| WEB-01 | Built | Website per client, small WebP photos, Call/WhatsApp/Chat bar, privacy and terms pages | Speed on a real 4G phone not measured; a lawyer should read the legal pages |
| WEB-02 | Built, partly | Audit using the seo-geo-aeo finding list, 40 of 71 checks automatic | The other 31 need outside data or a person's judgement; no AI-visibility tracking |
| WEB-03 | Built | Business and question markup, sitemap, llms.txt, questions editor | Not checked in Google's own testing tool |
| BOT-01 | Built, test data only | Website and WhatsApp chatbot answering from the client's own facts | Never run with a real Gemini or WhatsApp account |
| BOT-02 | Built, test data only | Voice notes written down and answered in the customer's language | Never run with real audio; spoken replies not built |
| BOT-03 | Built | Shared inbox, take over and give back, two-line summary, alert | Alert delivery is untested |
| VOC-01 | Built, test data only | Finished Bolna calls saved with summary; instructions to paste into Bolna | Never run with a real Bolna agent |
| VOC-02 | Built, test data only | Missed caller gets a WhatsApp message in the same step | The 5-second target needs a real call to confirm |
| CRM-01 | Built | One customer record joining chats, calls and orders by phone number | |
| CRM-02 | Built, test data only | Messages on days 1, 3 and 7, ending on reply, booking, sale or STOP | Meta must approve the message texts |
| CRM-03 | Built, changed on purpose | Rating page, private complaints for 1 to 3 stars, Google link for everyone | The blueprint shows the Google link only to happy customers, which Google forbids |
| ANA-01 | Built, test data only | Summary at 9 PM on the Home screen, by alert and WhatsApp | Meta must approve the message text |
| FC-01 | Built | Head office sees every outlet; a branch login sees only its own orders, riders and stock, enforced in the database | |
| FC-02 | Built, test data only | Orders from the website, a WhatsApp catalogue basket and the voice agent arrive on one board | Never run with a real WhatsApp catalogue or Bolna agent; the catalogue must be set up in Meta |
| FC-03 | Built | Map pin, nearest outlet that is open and delivers there, radius or drawn area, fee by distance | No address search. A drawn area can be stored but there is no drawing tool yet. Distance is a straight line, not by road |
| FC-04 | Built | One-tap stock for all outlets or for one | |
| FC-05 | Built, test data only | Online payment to the client's own Razorpay account, full refund on refusal or cancellation, cash orders confirmed on WhatsApp | Never run with a Razorpay account, not even in its test mode |
| FC-06 | Built, partly checked | One path of steps for every order, ringing bell on website and app, promised time, customer messages | The bell rings only while the website or app is open; the sound was not heard by a person |
| FC-07 | Built, test data only | Rider page by link without a login, live map, 4-digit code or photo, cash to collect. Another delivery company by name and tracking link | Not tried on a real ride; a phone shares its position only while the page is open. A delivery company's own system is Sprint 4 |
| PAY-01 | Partly built | Razorpay checkout, printable receipt | Dodo, Paddle and Creem for foreign clients; the receipt is saved as PDF through the browser's print window and is not a GST invoice |

All other stories are not started. Next is Sprint 4.

## Order of remaining work
1. Sprint 4: acquisition, campaigns, Google Business Profile, reports, one delivery company
2. Other business types
