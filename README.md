# AccelSMB

One system for many small-business clients: an agency command center, an owner's website and web app, and one Android and iPhone app.

## Try it (PowerShell, in this folder)

1. `npm install` (first time only; it can take several minutes)
2. `npm run practice`

This starts the finished website and the browser copy of the phone app with eleven made-up businesses. Nothing is sent to anyone and no money moves. Keep the window open: sign-in codes appear in it.

| What | Address |
|---|---|
| Staff sign-in | http://localhost:3000/login |
| A client's website | http://localhost:3000/demo-biryani |
| Phone app in the browser | http://localhost:3200 |

| Command | What it does |
|---|---|
| `npm run practice -- two` | A fresh start under another name. Nothing is deleted |
| `npm run practice -- one --wifi` | Lets a phone on the same Wi-Fi open the website |
| `npm run practice -- one --build` | Builds again first, needed after the program changes |
| `npm run event` | In a second window: plays a WhatsApp message, a call, or a later time. Shows its own examples |

Sign in with a sample number:

| Number | Who |
|---|---|
| 60000 00001 | Agency |
| 60000 00011 | Owner, Demo Biryani House |
| 60000 00012 | Manager, Demo Biryani House |
| 60000 00013 | Branch staff, Salt Lake outlet only |
| 60000 00111 | Owner, Demo Money Desk (investments, insurance and loans) |
| 60000 00015 | Shop staff, Demo Biryani House. Every other sample has one too: the owner's number with 5 as the last digit |
| 60000 00021 | Owner, Demo Glow Salon |
| 60000 00031 | Owner, Demo Mishti Bhandar |
| 60000 00041 | Owner, Demo Courtyard Kitchen |
| 60000 00051 | Owner, Demo Para Grocer |
| 60000 00061 | Owner, Demo Health Chemist |
| 60000 00071 | Owner, Demo Family Clinic |
| 60000 00081 | Owner, Demo Strong Gym |
| 60000 00091 | Owner, Demo Bright Coaching |
| 60000 00101 | Owner, Demo Care Lab |

The test cases, test data and expected results are in `docs/testing`.

## Work on the program

`npm run dev` starts the website for programming, with its own database in `.data`. If that database is older than the eleven samples, stop `npm run dev` and run `npm run db:seed` to add the missing ones.

For the phone app, keep `npm run dev` running and run `npm run mobile` in a second window. Phone and computer must share the same Wi-Fi.

## Checks

| Command | What it checks |
|---|---|
| `npm test` | Rules, database isolation, sign-in and permissions |
| `npm run typecheck` | Types in every package |
| `npm run test:e2e` | Website and phone app in a browser (add `$env:PW_CHANNEL="msedge"` first to use the installed Edge) |
| `npm run db:verify` | Every table is protected. Stop `npm run dev` first when using the local database |

The local database lives in `.data`. Only one program may use it at a time.

## Going live

Every setting is explained in `apps/web/.env.example`. The message texts to submit to Meta for approval are in `packages/core/src/templates.ts`.

## Status

See `docs/status.md` for each story, and `docs/how-it-works.md` for a plain explanation.
