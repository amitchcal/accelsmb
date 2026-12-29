# Status by story

| Story | State | What is there | What is missing |
|---|---|---|---|
| ADM-01 | Built, partly live | Create and suspend clients, business type, modules, saved domain | Pointing a domain through Cloudflare. The program is ready for it (`CUSTOM_DOMAINS`), untested with a real domain |
| ADM-02 | Built | Profile, hours, catalog, prices, staff and roles, read by the website, chatbot and voice instructions | |
| DFY-01 | Built | Health per client: WhatsApp state, events, budget, leads; client switcher | Live figures need live accounts |
| DFY-02 | Built | Four roles (agency, owner, manager, shop staff), four manager switches, enforced in the server; client separation enforced in the database | |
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
| FC-07 | Built, test data only | Rider page by link without a login, live map, 4-digit code or photo, cash to collect. Another delivery company by name and tracking link | Not tried on a real ride; a phone shares its position only while the page is open. Borzo is built for prepaid orders but never run with a real account |
| ACQ-01 | Built, test data only | Enquiries from the website form, Meta Lead Ads, Instagram messages and portal emails join one list and get an instant reply | Never run with a Meta account or a real portal email. A portal enquiry is not taken as permission to message |
| ACQ-02 | Built, test data only | Offers by group, saved WhatsApp texts, STOP, one nudge per person in about 20 hours, 9 am to 9 pm only | Meta must approve the message texts |
| ACQ-03 | Built, changed on purpose | Message series by WhatsApp and email for people with recorded permission, with an unsubscribe link | No first messages to private persons: WhatsApp and Resend forbid them. Organisations are written to through COR-04. Email steps are set up on the website only |
| ACQ-04 | Built | Tagged links, printable QR codes, WhatsApp links that carry their source | |
| ACQ-05 | Built, partly | Prospect list with stages, CSV in and out, Google Maps lookup | The lookup needs a Google key. Google's terms do not allow saving or exporting its results |
| DFY-03 | Built | The client approves each offer; the agency cannot approve its own | |
| DFY-04 | Built | Change request in writing or voice, answered by the agency | The voice note is played, not written down, without an AI key |
| ORG-01 | Built | Six switches for content on the client's page, each a part that waits for the content calendar; off for every new client | Clinics, pharmacies and labs are not offered them |
| ORG-02 | Built | A switched-off part disappears from screens and website, and the server refuses it; nothing saved is deleted | |
| ORG-03 | Built | Content calendar per client, and one view of what is late or waiting across all clients | |
| ORG-04 | Built, test data only | Drafts from saved details and typed notes; wrong prices, offers and times are stopped; AI use is charged and stops with the budget | AI writing never run with a real Gemini key. Amounts written out in words are not found |
| ORG-05 | Built | The client opens and approves, one or several, on the website and in the phone app | |
| ORG-06 | Built | Copy the words, download the photo as JPEG, mark as posted with a link | In the phone app the words can be shared but the photo is downloaded from the website |
| ORG-07 | Built | Articles on the client's website with their own address, description, photo, date and author; prices follow the catalogue; sitemap, home page links and take-down | Needs the client's own domain. No AI writing with a real key |
| ORG-08 | Built | Area pages, allowed only where an outlet, delivery or home visits reach; three facts of their own; copies are stopped | The map was not seen with its pictures here, because the map server could not be reached |
| ORG-09 | Built | First page of each new enquiry, "Search" as a source, and visits, enquiries, orders and sales for each piece in the weekly and monthly reports | A post without its own link is shown as not traceable |
| ORG-10 | Built | Weekly photo request, permission, agreement of people in the photo, labels, location removed | The camera in the phone app was not tried on a real phone |
| ORG-11 | Partly built | Approved posts to a connected Instagram account or Facebook Page: once each, by a person or by itself from 10 am on the day, up to ten photos, failures with their reason, the ready-to-post pack as the way out | Not connected to Meta. Tried only against a stand-in. The client's own sign-in with Meta waits for Meta's approval of the app. Stories are posted by hand |
| ORG-12 | Built | The weekly Google draft and Google posts in the same calendar and approval; one idea for several places, each with its own words; earlier posts stay on the Google screen | Not sent to a real Google profile |
| ORG-13 | Partly built | Daily reading of Google Search, kept day by day; screen with searches, views, clicks and position for each page, and pages seen often but rarely opened | Only made-up figures, marked as such. Needs the client's domain in Search Console and read-only permission |
| ORG-14 | Built | Languages chosen for each client; each language version has its own address and names the others; a named reader checks Hindi and Bengali before the client sees them | No real reader has used it. No AI writing with a real key |
| ORG-15 | Partly built, switched off | Claims are stopped in four languages; prescription medicines too; only the named reviewer can approve | The list of claims is a proposal. Content stays off for clinics, pharmacies and labs until a lawyer has confirmed it |
| ORG-16 | Built | Subjects customers ask about in chats, counted by people, with no message, name or number; one step to plan an answer | Works from known words in four languages. Phone calls are not read |
| WEB-04 | Built, test data only | Google connection, hours, posts, drafted review answers that a person sends | Needs Google's approval for Business Profile access. The exact address for updating hours is not confirmed |
| BOT-04 | Built, test data only | Appointments, queues, tables, home visits, advances, Google Calendar | Calendar never run with a real Google account |
| BOT-05 | Built, test data only | Shopping lists, prescriptions, test slips and study questions as pictures, checked by a person | AI reading never run with a real key |
| VOC-03 | Built, test data only | Order status and bookings by phone, instructions for passing a call to a person | Never run with a real Bolna agent or call transfer |
| VOC-04 | Built, test data only | Calls out from 9 am to 9 pm, only with recorded permission and no do-not-disturb mark | Never placed a real call. A lawyer or TRAI adviser should confirm the rules |
| CRM-04 | Built, test data only | Points, friend codes, win-back at 30, 60 and 90 days | Meta must approve the message texts |
| PAY-01 | Built, partly | Razorpay checkout, estimates, invoices, printable receipt | Dodo, Paddle and Creem are left out: they do not take payments for food or local services. The receipt is saved as PDF by the browser and is not a GST invoice |
| ANA-02 | Built, test data only | Weekly report on Monday, monthly report, printable | |
| ANA-03 | Built | Cost and income per client for the agency | Real costs need live accounts |
| ANA-04 | Built | Customers and sales by source; the first source is kept | |
| ADM-03 | Built | Agency name, support phone and credit on client websites; warnings at 80% and 100% of the budget | |
| FC-08 | Built | Club by QR code, single-use welcome code | |
| FC-09 | Built | Catering estimate on the website, by chat and by phone, turned into an invoice | |
| FC-10 | Built, test data only | Till sales through one address, apology code, complaint raised after 4 hours | Petpooja and Posist need a small connector and their approval |
| FC-11 | Built | Outlets side by side, direct sales against delivery apps | |
| FC-12 | Built, test data only | "Where is my order?" by WhatsApp and phone, only for the number that ordered | Never run with a real call |
| OWN-01 | Built | Owner's home with sales, comparison and what waits; owners manage managers and shop staff; a business always keeps one owner | |
| OWN-02 | Built | Shop view without sales figures, enforced in the server and the database | |
| OWN-03 | Built | 51 switches per client with a usual set per kind of business, a history, and a request button for owners | |
| GET-01 | Built | List of what helps Google, maps and AI assistants, with who has to do it | |
| GET-02 | Built, changed on purpose | A person notes what Google or an AI assistant showed | The program does not search by itself |
| GET-03 | Built | Visits, enquiries, customers and sales by source, nothing about the visitor | Many apps and browsers do not say where a visitor came from |
| GET-04 | Built | Figures from before beside each month since, targets shown as targets | |
| GET-05 | Built, partly checked | Audit of a business before sign-up, private report in four languages, figures carried over | The website check was tested with made-up pages, not with a real business's site |
| COR-01 | Built | List of organisations, notes, stages, follow-up dates, spreadsheet import on the website | |
| COR-02 | Built, test data only | Finder by kind and distance from OpenStreetMap; general addresses only | Never run against the real map service or real websites |
| COR-03 | Built, test data only | Separate mailbox, 14-day warm-up rule | The warming itself needs an outside service. Never connected to a real mailbox |
| COR-04 | Built, test data only | Up to three letters, 10 to 30 a day, after the client's yes | No real email has been sent. A lawyer should confirm the rules for business addresses |
| COR-05 | Built, test data only | Stops on answer, stop link and returned letters; pauses when many come back | Reading answers from a real mailbox is untested |
| COR-06 | Built | Estimate requests and sales counted for the organisation | |
| FIN-01 | Built | A switch for each product a business deals in; registration numbers and the mutual fund risk line at the foot of its website | The wording should be read by somebody who knows the AMFI and IRDAI rules |
| FIN-02 | Built, test data only | Policy renewals, SIP, maturity and loan dates; one WhatsApp reminder per date, only to people who agreed | No real message has been sent. Meta has to approve the template |
| FIN-03 | Built | What each family member holds through the business; closed to the front desk, in the database too; only the last 4 characters of a number are kept | |
| FIN-04 | Built | Each application with its stage and missing papers | |
| FIN-05 | Built, test data only | Questions about what to buy or what it will earn go to a person before any AI sees them, in four languages | It works from a list of words, so an unusual question can slip through to the AI, which has the same rule in its instructions |
| Business types | Built, test data only | Financial services, sweet shop, gym, salon, restaurant, clinic, coaching, lab, grocer and chemist settings and their own tools | |

All stories in the blueprint are now built, except the parts named in the last column. The OWN, GET and COR stories were asked for on 27 December 2026 and are described in `docs/stories-owners-and-reach.md`.

## Not checked by anyone yet
A real Android phone or iPhone, Safari, a hosted database, any live outside account, alerts reaching a phone, 4G speed, a real delivery ride, the Hindi, Bengali and Hinglish wording, and the legal pages.

## Left out for now
Address search on the map, a tool for drawing a delivery area, spoken replies to voice notes, agency screens in other languages.
