# How it works

**Four kinds of people, one sign-in.** The agency runs everything. An owner sees the whole business: sales, reports, offers to approve, companies and staff. A manager is an owner's helper whose extra powers are switched on one at a time. The person in the shop sees only the work: orders, chats, bookings, stock and duty. The database itself refuses sales figures and company lists to shop staff.

**One system, many clients.** All clients share the same program and database. Each record carries its client's id, and the database itself refuses to show or change another client's records, even if a screen has a mistake.

**Signing in.** A person enters a mobile number and receives a 6-digit code. A code lasts 5 minutes, works once, and locks after 5 wrong tries. Suspending a client or pausing a person takes effect on their next click.

**Business types.** Choosing "Food chain" or "Clinic" sets which modules start switched on. It is a setting, not separate software.

**Features per client.** Every feature has its own switch on the client's page. What is off disappears from the client's screens, app and website, and the server refuses it. Nothing saved is deleted, so switching it on again brings everything back. An owner sees what else exists and can ask for it with one button.

**Investments, insurance and loans.** A business of this kind switches on the products it is registered for and enters its registration numbers, which appear at the foot of its website. It notes what each customer and family member holds, with the dates that matter. Customers who agreed get a WhatsApp reminder: 30, 7 and 1 days before a renewal, 30 and 7 days before a maturity, 3 days before an SIP or EMI. SIP and EMI dates move on by themselves; a renewal stays on the list until somebody presses Done. The system shows no fund values and no returns, compares no products and sells nothing online. A question such as "which fund should I buy?" goes to a person.

**Usage budget.** Each client has a monthly budget. The dashboard warns at 80% and turns red at 100%.

**Website and app.** Both talk to the same server, so a stock change in one appears in the other the next time that screen loads.

**Local and live.** On your computer the system uses a small built-in PostgreSQL and prints codes in the terminal. Live use needs a hosted PostgreSQL and WhatsApp sign-in; without them the live server refuses to work instead of falling back to the local shortcuts.

**Client websites.** Each client gets a website built from their profile, prices, questions and photos. Change a price and the site, the chatbot and the voice instructions all use the new one. The page also carries the hidden labels that search engines and AI assistants read.

**Website audit.** It checks a client's site against the finding list in your `seo-geo-aeo` project. 40 of the 71 checks run automatically; the rest are listed as not done. The scores describe how the page is built, not its position on Google.

**The chatbot.** It answers only from what is stored for that client. When it is unsure, or the customer wants a person, it says the team will reply, writes a two-line summary and alerts the staff. Voice notes on WhatsApp are written down first and then answered as text; spoken replies are not built.

**Taking over.** "Take over chat" silences the AI for that chat at once, even if it is halfway through a reply. "Give back to AI" switches it on again. WhatsApp allows free replies only within 24 hours of the customer's last message.

**Calls.** The Bolna voice agent reports each finished call, which is saved with the customer. A missed caller gets a WhatsApp message straight away. Copy the voice instructions from the client's page into Bolna, again after each price change.

**Follow-ups.** A customer who wrote on WhatsApp, or ticked the box on the website, gets a message on days 1, 3 and 7, between 10 am and 7 pm. Any reply, booking, sale or STOP ends them.

**Reviews.** Two hours after a sale is marked done, the customer is asked for a rating. One to three stars opens a private complaint and alerts the team. The Google link is shown to everyone, because Google forbids asking only happy customers. This differs from the blueprint on purpose.

**9 PM summary.** The day's figures are saved, shown on the Home screen, and sent by phone alert and WhatsApp. Sales mean the same everywhere, today, in the month and in reports: orders handed over plus invoices paid. Orders still in progress are counted as open orders, not as sales.

**Ordering.** A customer chooses items, places a pin on the map, and the system finds the nearest outlet that is open, delivers there and has the items. The price, fee and total are always worked out again by the server, so a changed page cannot change a price. Orders from WhatsApp and phone calls join the same board.

**One path for every order.** New, accepted, being prepared, ready, with the rider, handed over. A step cannot be skipped, and if two people press at the same time only the first counts. A new order rings on every open staff screen until someone accepts it. If nobody has accepted after three minutes, the staff are alerted again.

**Paying online.** The money goes straight to the client's own Razorpay account and never passes through the agency. An order becomes real only when Razorpay's signed message, or a direct question to Razorpay, confirms the payment. If the outlet refuses or cancels, the full amount is returned automatically. An unpaid order ends after 30 minutes.

**Paying cash.** The customer confirms the order from their own WhatsApp first, which stops most fake orders. The agency can switch this off or set the largest cash order.

**Riders.** A rider needs no app or login, only the link for that one order. The page shows the address, the cash to collect and a button to start. Until delivery the customer sees the rider on a map. The rider finishes with the customer's 4-digit code, or a photo. Afterwards the link no longer shows the customer's details.

**Outlets.** Head office sees everything. A person tied to one outlet sees only that outlet's orders, riders and stock, and the database enforces it.

**Bookings.** The customer sees only times that are really free, and the database refuses a second booking for the same time. If an advance is needed, the time is held for 20 minutes. The advance is returned when the booking is cancelled, but not when the customer does not come. A clinic gives queue numbers instead of times.

**Estimates and bills.** The server works out every total. The customer opens a bill by its private link, accepts an estimate, and pays online or by hand. An estimate is valid for 15 days.

**Offers.** The agency prepares an offer and the client approves it. It goes only to people who agreed, never after STOP, between 9 am and 9 pm, and one person gets at most one nudge in about 20 hours.

**Content.** The agency plans and writes posts; the client opens each one and approves it. An approval belongs to the exact words, photo, place and day that were read: a change sends the post back for approval, and the database refuses an approved or posted state without one. Every price, offer, code and time written in figures is compared with what the business has saved, before the client sees it and again when they approve. An amount written out in words is left for the client to notice. Where no account is connected, a person copies the words, downloads the photo and marks it as posted. Clinics, pharmacies and labs cannot have this yet: their check exists (`health-claims.ts`), but stays off until `HEALTH_RULES.confirmedOn` holds the day a lawyer confirmed the list.

**Posting by the app.** Only an approved piece can be sent (`posting.ts`), and the database holds it in `sending` so that two attempts cannot both post it. A failure keeps its reason and the piece can still be posted by hand. A send that was cut off is marked for a person to check, never repeated by itself. Automatic posting is off for each client until switched on in the content settings; it goes from 10 am on the planned day or the day after. Without a connected account the screen only practises and says so. Stories are always posted by hand.

**Languages and places.** Each place and language of one idea is its own piece with its own words and approval, tied together by `idea_id`. A Hindi or Bengali piece cannot go to the client until a named person has read it, and changing the words ends that check. Language versions of a page name each other for search engines.

**Google in the calendar.** While the client has the Google posts switch, the weekly draft is written into the calendar and the older Google screen no longer posts.

**Search figures.** `search.ts` reads Google Search once a day, read only, and keeps every day in `search_results`. On a developer's computer without a connection it shows practice figures, marked as made up.

**Topics.** `topics.ts` counts how many different people asked about a subject in 90 days. Fewer than three people is not shown, and no message, name or number leaves the server.

**Who prepares, who approves.** Preparing a post is its own permission, `content.prepare`: the agency has it, and a manager who may send offers. The owner reads, approves and sends photos, and does not see drafts that failed the check. The person in the shop sees none of it, and the database keeps the reading and search figures from them.

**Pages on the website.** Articles and area pages are pieces of the same calendar and need the same approval. Publishing copies the approved version into `content_items.live`; visitors see only that copy, so a later change waits for approval while the old page stays up. The database refuses a live copy without an approval. A price is kept as `[price: Item name]` and filled in when the page is drawn. An area page appears only while an outlet really serves the place (`servesArea`), needs three facts no other area page uses, and is stopped when more than half of its runs of four words are also on another area page.

**Results.** `POST /site/:site/visit` does two counts in one call: once in a visit, the kind of place the visitor came from (`site_visits`), and for each article or area page, that it was read (`content_visits`). Cookies remember for 30 days how the visitor arrived, the first page, and whether a search led there. Nothing about the visitor is stored until they write, order or book; then the new person keeps the source and the first piece (`leads_crm.first_piece_id`). A post is counted through its own tagged link. A person who was already a customer is not credited to a page.

**Photos from the client.** Only the client's head office can share one, because the permission is theirs. Each photo is drawn again as a new JPEG, which drops the location. Every Monday from 10 am the client is asked for up to four: two items, an outlet and an area that have waited longest. A photo taken back is erased; one in use must first be changed on its post or page.

**Codes and points.** A welcome code works once, for the number it was made for. Points are kept as a list of additions and uses, so the balance can always be explained. Club codes are sent only to the WhatsApp number itself.

**Where customers come from.** Each printed QR code or shared link has a code. The first source is remembered for 30 days on the website and kept with the customer, so reports can show which link brought sales.

**Pictures.** A shopping list, prescription or test slip waits for a person. The AI may suggest what it says, but a prescription order is packed only after a person approves it.

**Stock by batch.** The batch that expires first is used first, and expired stock stops being sold.

**Lab reports.** The patient opens the report with the last four digits of their number. The link lasts 90 days and locks for an hour after five wrong tries.

**Google.** The system can draft answers to reviews and posts, but a person presses the button that publishes them.

**Audit before sign-up.** For a business that is not yet a client, the agency writes down what it sees and what the owner says, and the program checks the website. The report shows today on one side and where the business can go on the other. It opens by a private link for 60 days. Anything nobody checked is left out of the score. When the business signs up, its figures become the "before" figures.

**Before and now.** The owner's figures from before the start stand beside each month since. Targets are shown as targets.

**Being found nearby.** A list shows what helps Google, maps and AI assistants find the business, what is missing, and who has to fix it. The program cannot see what Google or an AI assistant answers to other people, so a person looks and writes it down. Visits are counted by where they came from, without anything about the visitor.

**Companies.** The finder lists offices, schools, hospitals and others near the shop from OpenStreetMap, and looks for a general address such as info@ on their own websites. A named person's address is left alone.

**Letters to companies.** They leave from the client's own mailbox, best on a separate domain. A new mailbox is first warmed up for at least 14 days by a service of the client's choice; the program keeps the dates and holds real letters back until a person says it is finished. Then it sends up to 10 a day, five more each week, never above 30, on working days from 10 am to 6 pm. Letters stop on a reply, on the stop link and when one comes back, and everything pauses when more than three of the last fifty come back.

**Reports.** A weekly report is written on Monday and a monthly one after each month. Commission saved compares direct sales with what a delivery app would have charged, using the percentage set for the client.

**Timed work.** The blueprint names n8n for this. The program does the work itself, and on a live site any scheduler, n8n included, only has to call one address every minute.

**Practice mode.** Without accounts, WhatsApp messages are stored and marked "Test only, not sent", and a simple word-matcher stands in for the AI. Payments use a practice button and no money moves; the live site never offers that button. `npm run practice` starts a complete copy this way, and `npm run event` plays the customers' side and moves the clock. The clock can be moved only in a practice copy.
