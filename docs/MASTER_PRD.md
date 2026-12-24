# AccelSMB — Master Product Requirements Document (PRD)

> **Source of truth**: Exported from `AccelSMB Master Build, Cost & AI Stack Tracker (for Antigravity)` (as of December 24, 2026).  
> **Operating Model**: Done-For-You (DFY) Multi-Tenant Managed SaaS — **1 monorepo codebase, 20+ clients** (NEVER fork/clone per client).  
> **Primary Vertical (First Launch)**: `food_chain` (multi-outlet Q-commerce preset).

---

## 1. Non-Negotiable Architecture Rules & Guardrails

1. **Single-Repo Multi-Tenant Rule**: One Next.js App Router codebase + Cloudflare for SaaS custom hostnames (`X-Forwarded-Host`) + strict `tenant_id` scoping in PostgreSQL (Firebase SQL Connect / Cloud SQL + `pgvector`) + data-driven master n8n workflows (ZERO cloning per client).
2. **Client Pass-Through Rule**: Agency pays shared infra + dev tools + maintenance. Clients attach their own card/wallet to Meta WhatsApp, Bolna AI / telephony, Razorpay, and 3PL delivery accounts.
3. **Critical Deadlines & Cost Traps (Dec 24, 2026)**:
   - **Meta WhatsApp INR Billing Migration — Deadline: 2026-12-31**. Meta stops delivering messages on 2027-01-01 for Indian accounts not migrated to INR billing. Utility templates must remain strictly transactional (promotional text triggers marketing rate: ₹0.8631 vs ₹0.1150, ~7.5x higher).
   - **Gemini Model Strings — Active**. `gemini-2.5-flash` deprecated Dec 1, 2026. Default runtime model is **`gemini-3.5-flash-lite`** ($0.30/1M in, $2.50/1M out) or **`gemini-3.1-flash-lite`** ($0.25/1M in, $1.50/1M out; earliest shutdown May 7, 2027). Do NOT default to `gemini-3.8-flash` / `3.6-flash` (price doubles Jan 1, 2027 to $1.50/$7.50).
   - **Phone OTP Cost Trap — Active**. NEVER use Firebase Phone Auth SMS in India ($0.07/SMS ≈ ₹6.51 after 300 free/mo). Use Meta WhatsApp Auth template (₹0.1150 + 18% GST) or MiniMoth DLT SMS (₹0.35/OTP) via `src/adapters/auth/otp.ts`.
   - **Bolna AI Voice Pricing — Active**. Default to **Value tier ($0.04/min all-in India w/ Plivo/Vobiz)**, 30s pulse billing, busy/no-answer free. Do NOT enable BYOK initially (breaks flat pricing and adds $0.02/min platform fee + usage-based rates).
   - **Cloud SQL Trial Exit Rules — Active**. Firebase SQL Connect Blaze 3-mo free trial (`db-f1-micro`: 1 vCPU, 10 GB disk, 628.74 MB RAM) exits immediately if you add RAM, private IP, or automated backups. Spark plan is NOT available in `asia-south1`.
   - **GCP $300 Trial Exclusion — Active**. Excludes AI Studio Gemini API (and Vertex AI Gemini for newer sign-ups). Budget LLM prompts separately.
   - **Longwave.run Integration — Active**. `src/adapters/llm/adapter.ts` supports `LLM_PROVIDER`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `GEMINI_API_KEY` (native Gemini SDK + OpenAI-compatible). Verify ToS before routing multi-tenant production traffic through consumer subscriptions.

---

## 2. Scope Summary (60 Consolidated Stories)

| Bucket | Count | Priority | Sprint | Notes |
|---|---:|---|---|---|
| Phase 1A — Core Foundation & Demo | 18 | All Must (`M`) | Sprint 1–2 | ADM-01/02, DFY-01/02, PLT-01/02, WEB-01..03, BOT-01..03, VOC-01/02, CRM-01..03, ANA-01 |
| Phase 1B — Acquisition, Payments & Scale | 18 | M/S/C | Sprint 3–4 + Backlog | ACQ-01..05, DFY-03/04, WEB-04, BOT-04/05, VOC-03/04, CRM-04, PAY-01, ANA-02..04, ADM-03 |
| Phase 2A — Food Chain Multi-Outlet | 12 | M/S/C | Sprint 3–4 + Backlog | FC-01..FC-12 |
| Phase 2B — Additional Vertical Packs | 8 | Should (`S`) | Future | Sweet Shop, Gym, Salon, Restaurant, Clinic, Edutech, Clinical Lab, Grocery/Pharmacy |
| Won't Have (Excluded) | 4 | `W` | N/A | W-01 Real Estate, W-02 ERP/Accounting, W-03 Native per-client apps, W-04 Client drag-and-drop web builder |

---

## 3. Core Database Tables (9 Primary Tables)

1. `tenants` — business config, custom domains, `feature_flags`, `brand_config`, `vertical`, `locales`, secret refs
2. `nodes` — outlets / branches (`HQ` + branch hierarchy)
3. `catalog_items` — polymorphic JSONB menu/services catalog (`veg_type`, `modifiers`, `weight_tiers`, etc.)
4. `node_inventory` — per-outlet real-time availability (`in_stock` toggle & `stock_qty` countdown)
5. `orders` — unified PWA, WhatsApp Catalog & AI Voice orders with state machine status & payment state
6. `fulfillments` — in-house rider & 3PL dispatch tracking, OTP/photo proof, live GPS
7. `leads_crm` — unified WA chats, web chats, voice transcripts, orders, pipeline stage, UTM source, consent
8. `order_events` — transactional outbox table feeding Cloud Pub/Sub -> Eventarc -> n8n Cloud v2.41.4
9. `usage_ledger` — tenant-level token, WA message, Bolna minute, and SMS metering vs retainer margin

Supporting tables for full operational fidelity: `conversations`, `messages`, `kb_documents` (`pgvector` embeddings), `reviews`, `campaigns`, `coupons`, `referrals`, `change_requests`, `audit_logs`.

---

## 4. 3-Tier RBAC Permission Matrix

| Role | Interface | Allowed Capabilities | Restricted From |
|---|---|---|---|
| `agency_admin` (Agency Super Admin) | `/admin/*` | Full tenant CRUD, domains, SEO/GEO/AEO, AI prompts/Bolna scripts, campaigns/cold outreach, RBAC toggles, API vault, unit economics | N/A |
| `operator` (Business Operator) | `/app/*` | Unified inbox + 1-tap takeover, CRM pipeline, accept/reject orders, 1-tap stock toggle, resolve 1–3★ alerts, Daily 9 PM brief, 1-tap Approve / Request Change | No campaign builder, prompts, domain, API, or n8n config |
| `delegated_manager` (Optional) | `/app/*` | Feature-flagged subset: `can_edit_catalog`, `can_send_broadcast`, `can_view_analytics`, `can_manage_staff` | No system/multi-tenant/API key/n8n settings |

---

## 5. App Router Surfaces

- `src/app/(agency)/admin/**` — Agency Command Center
- `src/app/(operator)/app/**` — Operator & Outlet Manager PWA
- `src/app/(storefront)/[tenant]/**` — Auto-generated Mobile-First Storefront + Swiggy-style Ordering
- `src/app/(rider)/dispatch/[token]/page.tsx` — Zero-install In-House Rider PWA (Leaflet/OSM + OTP/photo proof)
- `src/app/api/**` — REST APIs + idempotent webhooks (WA, Bolna, Razorpay, Leads, POS, Dispatch)

---

## 6. Top 20 Master n8n Workflows

See [`n8n/catalog.json`](../n8n/catalog.json) for the complete data-driven catalog (`WF-01` through `WF-20`) with zero cloning per client. All workflows accept `tenant_id` in the payload/query and read tenant config from PostgreSQL.

---

## 7. Security Audit Checklist (For Claude Code / Secondary Review)

- `src/middleware.ts` & `src/lib/rbac.ts`: verify Firebase ID token custom claims, tenant scoping, and no cross-tenant header spoofing.
- `src/core/order-machine.ts`: verify optimistic locking / atomic state transitions & transactional outbox writes.
- `src/adapters/payments/razorpay.ts`: verify HMAC-SHA256 webhook signature (`timingSafeEqual`) and idempotency keys.
- `src/adapters/channels/whatsapp.ts` & `src/adapters/voice/bolna.ts`: verify webhook signature/verify token & tenant lookup from phone number ID / agent ID.
- `src/core/geofence.ts`: verify server-side zone & fee recomputation (never trust client-submitted fees/totals).
