# How it works

**Three kinds of people.** The agency runs everything. An owner or staff member runs one business day to day. A manager is an owner's helper whose extra powers the agency switches on one at a time.

**One system, many clients.** All clients share the same program and database. Each record carries its client's id, and the database itself refuses to show or change another client's records, even if a screen has a mistake.

**Signing in.** A person enters a mobile number and receives a 6-digit code. A code lasts 5 minutes, works once, and locks after 5 wrong tries. Suspending a client or pausing a person takes effect on their next click.

**Business types.** Choosing "Food chain" or "Clinic" sets which modules start switched on. It is a setting, not separate software.

**Usage budget.** Each client has a monthly budget. The dashboard warns at 80% and turns red at 100%.

**Website and app.** Both talk to the same server, so a stock change in one appears in the other the next time that screen loads.

**Local and live.** On your computer the system uses a small built-in PostgreSQL and prints codes in the terminal. Live use needs a hosted PostgreSQL and WhatsApp sign-in; without them the live server refuses to work instead of falling back to the local shortcuts.
