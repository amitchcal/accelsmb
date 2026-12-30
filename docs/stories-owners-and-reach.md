# Stories: owners, features, discovery and company orders

Asked for by Amit on 27 December 2026. Being built on the branch `growth-and-roles`. A story is finished only when `docs/status.md` says so.
Priority: Must = part of this delivery. Should = part of this delivery, but the rest works without it.

## Owner, shop staff and features

**OWN-01 Owner's complete view (Must).** As an owner, I want to see the whole business on one screen after I sign in, so that I know today's sales, this month against last month, and what waits for me.
- Shows today, this month, last month and the figures from before the start; offers to approve, follow-ups due, unpaid bills, complaints, chats waiting, who is at work.
- An owner can open every tool that is switched on, and can add or stop managers and shop staff.
- A business always keeps at least one active owner.

**OWN-02 Shop view for doing the work (Must).** As a person in the shop, I want only the work in front of me, so that I am quick and see nothing that is not my business.
- Same sign-in page as the owner. Shows open orders, chats, bookings, stock and duty.
- Sales figures, reports, campaigns, company lists and staff rights are refused by the server and the database, not only hidden.

**OWN-03 Features switched on per business (Must).** As the agency, I want to switch each feature on or off for a business, so that a client gets the 50 features it needs and not all 100.
- Each kind of business starts with a usual set. Every switch has one line that explains it, and the changes are listed with name and time.
- A feature that is off is refused by the server too. A feature that needs another one follows it.
- The owner sees what is on and what else exists, and can ask for it.

## Being found nearby (GEO, AEO, SEO)

**GET-01 What helps people find us (Must).** As an owner, I want a list of what helps Google, maps and AI assistants find my business, so that I know what is missing and who has to fix it.
**GET-02 Checks on search and AI answers (Should).** As an owner or the agency, I want to write down whether we appear for a question a customer would ask, so that progress can be seen month by month. A person looks; the software does not search by itself.
**GET-03 Where visitors come from (Must).** As an owner, I want visits, enquiries, customers and sales by source, so that I see what brings business. No personal details of visitors are stored.
**GET-04 Before and after (Must).** As an owner, I want the months since I started beside the figures from before, so that I can judge what the software gives me. Targets are shown as targets, never as a promise.
**GET-05 Audit before sign-up (Must).** As the agency, I want an audit of a business that is not yet a client, so that its owner sees today's position and what can improve.
- Checks its website, records answers and today's figures, and gives a private report page that opens for 60 days.
- When the business signs up, the figures become the "before" of GET-04.

## Company and party orders

**COR-01 List of organisations (Must).** As an owner, I want one list of offices, schools and other organisations with notes, stage and next date, so that no follow-up is forgotten. Spreadsheet import included.
**COR-02 Company finder (Must).** As an owner, I want organisations near my shop found for me by kind and distance, so that I know whom to approach for lunches and parties. Uses OpenStreetMap and the organisation's own website; only general addresses such as info@ or hr@ are kept.
**COR-03 Mailbox and warm-up (Must).** As an owner, I want a separate mailbox that is warmed up before real letters go out, so that our mail is delivered and our normal email is not harmed.
- No real letter before 14 days of warm-up and a person's confirmation. The warming itself is done by a service of the client's choice.
**COR-04 Letters in small daily numbers (Must).** As an owner, I want up to three letters sent to the organisations I choose, a few each day, so that I reach companies without looking like spam.
- Starts only after the client's approval. Starts at 10 a day, never above 30, Monday to Saturday, 10 am to 6 pm.
- Never to private persons and never by WhatsApp.
**COR-05 Stop on reply or request (Must).** As someone who gets a letter, I want it to stop when I reply or press stop, so that I am not disturbed. Returned letters stop too, and too many returned letters pause everything.
**COR-06 Orders that came from it (Should).** As an owner, I want enquiries and sales from organisations counted, so that I know whether the letters are worth it.
