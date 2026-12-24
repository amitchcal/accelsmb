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
| 60000 00021 | Owner, Demo Glow Salon |
| 60000 00031 | Owner, Demo Mishti Bhandar |

**Phone app:** keep `npm run dev` running, then run `npm run mobile` in a second window. Phone and computer must share the same Wi-Fi.

## Checks

| Command | What it checks |
|---|---|
| `npm test` | Rules, database isolation, sign-in and permissions |
| `npm run typecheck` | Types in every package |
| `npm run test:e2e` | Website and phone app in a browser (add `$env:PW_CHANNEL="msedge"` first to use the installed Edge) |
| `npm run db:verify` | Every table is protected. Stop `npm run dev` first when using the local database |

The local database lives in `.data`. Only one program may use it at a time.

## Status

See `docs/status.md` for each story, and `docs/how-it-works.md` for a plain explanation.
