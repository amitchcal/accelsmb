# AccelSMB — External Dependencies, Credentials & Action Items

Everything that can be built offline in the monorepo is implemented with clean interfaces and a working demo data layer (`ACCELSMB_DEMO_MODE=true`). Below are the exact external dependencies needed to move from local/demo to live staging and production.

## Urgent Deadline (7 Days Remaining)
- [ ] **Meta WhatsApp INR Billing Migration (Deadline: `2026-12-31`)**: Ensure every Indian WABA (`Sold-To country = India`) is migrated to INR billing before Jan 1, 2027, or Meta stops delivering messages. Also ensure utility templates contain zero promotional language.

## External Repo & Local CLI Tools
- [ ] **`github.com/amitchcal/seo-geo-aeo` repo**: Not present locally in `c:\Amit\Projects` and sandbox has no outbound network. Clone it into `src/modules/seo-geo-aeo/` (or provide access) to replace the built-in audit engine in `src/modules/seo-geo-aeo/audit.ts` with your exact repo code.
- [ ] **Firebase CLI & Google Cloud CLI**: `firebase` and `gcloud` are not installed on this machine (`node v26.13.1`, `npm 11.20.0`, `git 2.55.0` are installed; `pnpm` is not installed, so this repo uses `npm`).
- [ ] **Firebase MCP / Cloud SQL MCP / Context7 / GitHub MCP**: Optional Antigravity MCP connections from Day 0 checklist.

## Required Credentials & Accounts for Live Integration
| Service | Env Vars Needed | Story IDs Blocked for Live E2E | Action / Check |
|---|---|---|---|
| Firebase / Cloud SQL (`asia-south1`) | `GOOGLE_CLOUD_PROJECT`, `DATABASE_URL`, `FIREBASE_*`, `FCM_VAPID_KEY`, `GCS_BUCKET_NAME` | ADM-01/02, DFY-01/02, PLT-01, BOT-01 (pgvector) | Stay on default `db-f1-micro` trial config (no extra RAM, private IP, or auto backups) to preserve 3-mo free trial. |
| Cloudflare for SaaS | `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_API_TOKEN` | ADM-01, WEB-01 | Free for first 100 custom hostnames. |
| Gemini API (AI Studio) | `GEMINI_API_KEY` (or `LLM_BASE_URL` + `LLM_API_KEY` for Longwave) | BOT-01/02/05, PLT-02, WEB-04 | Use `gemini-3.5-flash-lite` or `gemini-3.1-flash-lite`. Confirm Longwave ToS before routing multi-tenant prod traffic. |
| Meta WhatsApp Cloud API | `META_WA_PHONE_NUMBER_ID`, `META_WA_WABA_ID`, `META_WA_ACCESS_TOKEN`, `META_WA_VERIFY_TOKEN`, `META_WA_APP_SECRET` | BOT-01..03, VOC-02, CRM-02/03, ACQ-01/02, OTP | Migrate to INR billing by Dec 31, 2026. Submit `auth_otp_code` (Auth) + utility templates. |
| MiniMoth DLT SMS (Fallback OTP) | `MINIMOTH_API_KEY` | OTP fallback | ₹0.35/OTP vs ₹6.51 Firebase SMS trap. |
| Bolna AI Voice | `BOLNA_API_KEY`, `BOLNA_AGENT_ID`, `BOLNA_WEBHOOK_SECRET` | VOC-01..04, FC-12 | Check exact credit balance at `platform.bolna.ai` (Symphony summit $100 note). Complete Vobiz (PAN+Aadhaar/GST) or Plivo (CIN+GST) KYC for India DID. Keep Value tier (no BYOK). |
| Razorpay India | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | PAY-01, FC-05 | Start with Test Mode keys, then 1–5 live ₹1 tests. |
| Dodo Payments / Global MoR | `DODO_API_KEY`, `DODO_WEBHOOK_SECRET` (or `PADDLE_API_KEY`, `CREEM_API_KEY`) | PAY-01 (Global) | Existing Dodo account. |
| n8n Cloud v2.41.4 | `N8N_WEBHOOK_BASE_URL`, `N8N_API_KEY`, `PUBSUB_TOPIC_ORDER_EVENTS` | WF-01..WF-20 | Import JSON templates from `n8n/workflows/` and configure shared Postgres + WA credentials. |
| Google Maps Platform | `GOOGLE_MAPS_API_KEY` | FC-03, ACQ-05 | Restrict key + apply strict Field Masks + billing alert (70K/mo free India). |
| Google OAuth (GBP & Calendar) | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | WEB-04, BOT-04 | Verify GBP API access approval from Google. |
| Resend Email | `RESEND_API_KEY`, `EMAIL_FROM_DOMAIN` | ACQ-03, ANA-02 | Verify sending domain (3K/mo free). |
| 3PL Hyperlocal Dispatch | `PORTER_API_KEY` / `SHIPROCKET_TOKEN` / `BORZO_API_TOKEN` | FC-07 (fallback) | In-house Rider PWA works with zero 3PL keys. |
| POS Integration | `POS_WEBHOOK_SECRET` | FC-10 | Optional webhook/CSV import for Petpooja/Posist/Marg. |

## Minor Formula Error Noted in Tracker Spreadsheet
- In `04_Dev_Test_Maint_Costs` cell **J53** (Ringg AI Notes), the spreadsheet shows `#ERROR!`. No impact on architecture since Bolna AI Value tier is selected.
