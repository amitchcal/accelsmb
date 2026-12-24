# How it works

**Three kinds of people.** The agency runs everything. An owner or staff member runs one business day to day. A manager is an owner's helper whose extra powers the agency switches on one at a time.

**One system, many clients.** All clients share the same program and database. Each record carries its client's id, and the database itself refuses to show or change another client's records, even if a screen has a mistake.

**Signing in.** A person enters a mobile number and receives a 6-digit code. A code lasts 5 minutes, works once, and locks after 5 wrong tries. Suspending a client or pausing a person takes effect on their next click.

**Business types.** Choosing "Food chain" or "Clinic" sets which modules start switched on. It is a setting, not separate software.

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

**9 PM summary.** The day's figures are saved, shown on the Home screen, and sent by phone alert and WhatsApp.

**Ordering.** A customer chooses items, places a pin on the map, and the system finds the nearest outlet that is open, delivers there and has the items. The price, fee and total are always worked out again by the server, so a changed page cannot change a price. Orders from WhatsApp and phone calls join the same board.

**One path for every order.** New, accepted, being prepared, ready, with the rider, handed over. A step cannot be skipped, and if two people press at the same time only the first counts. A new order rings on every open staff screen until someone accepts it. If nobody has accepted after three minutes, the staff are alerted again.

**Paying online.** The money goes straight to the client's own Razorpay account and never passes through the agency. An order becomes real only when Razorpay's signed message, or a direct question to Razorpay, confirms the payment. If the outlet refuses or cancels, the full amount is returned automatically. An unpaid order ends after 30 minutes.

**Paying cash.** The customer confirms the order from their own WhatsApp first, which stops most fake orders. The agency can switch this off or set the largest cash order.

**Riders.** A rider needs no app or login, only the link for that one order. The page shows the address, the cash to collect and a button to start. Until delivery the customer sees the rider on a map. The rider finishes with the customer's 4-digit code, or a photo. Afterwards the link no longer shows the customer's details.

**Outlets.** Head office sees everything. A person tied to one outlet sees only that outlet's orders, riders and stock, and the database enforces it.

**Timed work.** The blueprint names n8n for this. The program does the work itself, and on a live site any scheduler, n8n included, only has to call one address every minute.

**Practice mode.** Without accounts, WhatsApp messages are stored and marked "Test only, not sent", and a simple word-matcher stands in for the AI. Payments use a practice button and no money moves; the live site never offers that button.
