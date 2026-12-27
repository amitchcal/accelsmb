# AccelSMB: working notes

Source of truth: `docs/blueprint.pdf`. Ignore Longwave wherever it appears; Google services connect through their own APIs. Status by story: `docs/status.md`.

## Layout
- `packages/core`: shared rules, validation, translations and the API client. Used by website, app and server.
- `packages/db`: numbered SQL migrations, the database client, sample data.
- `apps/web`: Next.js website, PWA and the API (`/api/v1`). Client websites are in `src/app/(storefront)`, our own screens in `src/app/(main)`. `apps/mobile`: one Expo app for Android and iPhone.
- `scripts/practice.mjs` starts a practice copy with samples (`npm run practice`); `scripts/event.mjs` plays WhatsApp, calls and the clock. Test cases for the owner are in `docs/testing`: change them when a screen changes.
- `archive/first-scaffold`: the earlier demo. Reference only; never import from it.

## Rules
- One codebase for all clients. Never branch on a client or a vertical's name; add to `VERTICAL_PRESETS` or module flags.
- Security lives in the database. Every client-owned table has `tenant_id`, row-level security, an entry in `VERIFY_SQL` and in `isolation.test.ts`. Use `db.as(who, ...)`; `db.system` is only for sign-in, own-account writes and jobs with no user.
- Every endpoint is one line in `ROUTES` (`apps/web/src/server/api.ts`) with its required permission.
- Never edit an applied migration; add a new numbered file.
- Money is whole paise. Days and months follow the Indian calendar (`Asia/Kolkata`).
- Text that owners see goes through `packages/core/src/i18n.ts` in all four languages.
- The website does everything the app does, on a phone too.
- Text that customers see goes through `packages/core/src/customer.ts`; WhatsApp template texts through `templates.ts`.
- Automatic work for a client runs as `db.as(bot(tenantId), ...)`. Slow work goes through `inBackground`; `jobs.ts` must be safe to run twice.
- Outside services (`llm.ts`, `whatsapp.ts`) must keep working without keys in local practice mode, and never pretend to have sent something.
- The Google review link is shown for every rating. Never gate it.
- Order steps live only in `order-machine.ts`; change a status only through `moveIn` in `order-moves.ts`. Never trust a price, fee or total from a browser.
- Outlet-owned tables also need the outlet policy (`app_node()`), so branch staff see only their outlet. Client payment keys are stored only through `secrets.ts`.
- `practice` payments must stay impossible on a live site.
- Bookings, bills, offers and the other extra tools are listed once in `toolsFor`; website and app both draw from it.
- Offers need the client's approval and the customer's recorded permission; never add a way around either. No first messages to private persons, and none by WhatsApp. The one exception is `outreach.ts`: emails to organisations from the client's own warmed-up mailbox, after the client's yes, with a daily limit and a stop link. Never through Resend.
- Roles: `owner` sees the whole business, `operator` is the person in the shop and sees no sales figures. New figures belong in tables or screens closed to `operator`.
- Features are switched per client: add one to `switches.ts`, give it texts in `i18n-switches.ts`, and list its addresses in `server/switches.ts`, which refuses them when it is off.
- Pages of other websites are opened only through `safe-fetch.ts`. Figures "before" and targets are shown as what they are, never as a promise.
- No secrets in the repository or in chat.
