# AccelSMB: working notes

Source of truth: `docs/blueprint.pdf`. Ignore Longwave wherever it appears; Google services connect through their own APIs. Status by story: `docs/status.md`.

## Layout
- `packages/core`: shared rules, validation, translations and the API client. Used by website, app and server.
- `packages/db`: numbered SQL migrations, the database client, sample data.
- `apps/web`: Next.js website, PWA and the API (`/api/v1`). `apps/mobile`: one Expo app for Android and iPhone.
- `archive/first-scaffold`: the earlier demo. Reference only; never import from it.

## Rules
- One codebase for all clients. Never branch on a client or a vertical's name; add to `VERTICAL_PRESETS` or module flags.
- Security lives in the database. Every client-owned table has `tenant_id`, row-level security, an entry in `VERIFY_SQL` and in `isolation.test.ts`. Use `db.as(who, ...)`; `db.system` is only for sign-in, own-account writes and jobs with no user.
- Every endpoint is one line in `ROUTES` (`apps/web/src/server/api.ts`) with its required permission.
- Never edit an applied migration; add a new numbered file.
- Money is whole paise. Days and months follow the Indian calendar (`Asia/Kolkata`).
- Text that owners see goes through `packages/core/src/i18n.ts` in all four languages.
- The website does everything the app does, on a phone too.
- No secrets in the repository or in chat.
