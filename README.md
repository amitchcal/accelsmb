# AccelSMB

One system for many small-business clients: an agency command center, an owner's website and web app, and one Android and iPhone app.

## Run it on this computer (PowerShell, in this folder)

1. `npm install` (first time only; it can take several minutes)
2. `npm run dev`
3. Open http://localhost:3000. The first start takes a little longer while it creates a local database with made-up sample clients.

Sign in with a sample number. The 6-digit code is printed in the PowerShell window, not sent to a phone.

| Number | Who |
|---|---|
| 60000 00001 | Agency admin |
| 60000 00011 | Owner, Demo Biryani House |
| 60000 00012 | Manager, Demo Biryani House |
| 60000 00013 | Branch manager, Salt Lake outlet only |
| 60000 00021 | Owner, Demo Glow Salon |
| 60000 00031 | Owner, Demo Mishti Bhandar |

**Try the new parts:** open http://localhost:3000/demo-biryani, press **Chat with us** and ask for a price. Then sign in as 60000 00011 and open **Inbox**.

**Try an order:** on the same website press **Order online**, choose items, move the map pin to Park Street in Kolkata, and pay with the practice button. No money moves. The owner's screens ring until someone presses **Accept**. Outside the sample opening hours the page says the shop is closed.

**Sample data from before Sprint 3** has no second outlet, branch manager, rider or map positions, so ordering cannot be tried with it. To start again with the full samples, stop `npm run dev` and run `Remove-Item -Recurse -Force .data`. This deletes only the local practice database, including anything you typed into it.

**Phone app:** keep `npm run dev` running, then run `npm run mobile` in a second window. Phone and computer must share the same Wi-Fi.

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
