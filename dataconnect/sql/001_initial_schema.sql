-- =============================================================================
-- AccelSMB PostgreSQL Initial Migration (Cloud SQL / Firebase SQL Connect)
-- Includes 9 core tables + pgvector RAG store + supporting operational tables
-- + strict tenant_id indexes + transactional outbox + Row-Level Security prep.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 1. Tenants
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  vertical TEXT NOT NULL DEFAULT 'food_chain',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'trial')),
  custom_domain TEXT UNIQUE,
  default_locale TEXT NOT NULL DEFAULT 'en',
  supported_locales TEXT[] NOT NULL DEFAULT ARRAY['en', 'hi', 'bn', 'hinglish'],
  profile_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  brand_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  feature_flags JSONB NOT NULL DEFAULT '{}'::jsonb,
  secret_refs JSONB NOT NULL DEFAULT '{}'::jsonb,
  whatsapp_phone_number_id TEXT,
  bolna_agent_id TEXT,
  quota_config JSONB NOT NULL DEFAULT '{"soft_pct":80,"hard_pct":100,"monthly_budget_inr":5000}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Nodes (Outlets / Branches)
CREATE TABLE IF NOT EXISTS nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  is_hq BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'closed')),
  address TEXT NOT NULL,
  phone TEXT,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  delivery_radius_km DOUBLE PRECISION NOT NULL DEFAULT 5.0,
  geofence_geojson JSONB,
  base_delivery_fee_inr NUMERIC(10, 2) NOT NULL DEFAULT 30.00,
  per_km_fee_inr NUMERIC(10, 2) NOT NULL DEFAULT 10.00,
  hours_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, code)
);
CREATE INDEX IF NOT EXISTS idx_nodes_tenant ON nodes (tenant_id);

-- 3. Catalog Items (Polymorphic across verticals)
CREATE TABLE IF NOT EXISTS catalog_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  price_inr NUMERIC(10, 2) NOT NULL CHECK (price_inr >= 0),
  veg_type TEXT CHECK (veg_type IN ('veg', 'non_veg', 'egg', 'na')),
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, sku)
);
CREATE INDEX IF NOT EXISTS idx_catalog_tenant ON catalog_items (tenant_id, category);

-- 4. Node Inventory (Toggle OR Counted modes)
CREATE TABLE IF NOT EXISTS node_inventory (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  node_id UUID NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'toggle' CHECK (mode IN ('toggle', 'counted')),
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  stock_qty INTEGER,
  override_price_inr NUMERIC(10, 2),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (node_id, catalog_item_id)
);
CREATE INDEX IF NOT EXISTS idx_inventory_tenant ON node_inventory (tenant_id, node_id);

-- 5. Orders (Unified PWA / WhatsApp / Voice / POS)
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  node_id UUID NOT NULL REFERENCES nodes(id),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('pwa', 'whatsapp', 'voice', 'pos')),
  source_tag TEXT,
  status TEXT NOT NULL DEFAULT 'PLACED' CHECK (
    status IN (
      'PLACED', 'ACKNOWLEDGED', 'ACCEPTED', 'PACKING',
      'READY', 'OUT', 'DELIVERED', 'CANCELLED', 'REJECTED'
    )
  ),
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('prepaid', 'cod')),
  payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    payment_status IN ('PENDING', 'PAID', 'FAILED', 'REFUNDED', 'COD_AWAITING_CONFIRM', 'COD_CONFIRMED')
  ),
  cod_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  items_json JSONB NOT NULL,
  subtotal_inr NUMERIC(10, 2) NOT NULL CHECK (subtotal_inr >= 0),
  delivery_fee_inr NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  discount_inr NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  total_inr NUMERIC(10, 2) NOT NULL CHECK (total_inr >= 0),
  coupon_code TEXT,
  delivery_address TEXT,
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  eta_minutes INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  attachments_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_status ON orders (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_node ON orders (tenant_id, node_id, created_at DESC);

-- 6. Fulfillments (In-house Rider PWA + 3PL fallback)
CREATE TABLE IF NOT EXISTS fulfillments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'inhouse' CHECK (
    provider IN ('inhouse', 'porter', 'shadowfax', 'shiprocket_quick', 'borzo', 'pidge', 'ondc')
  ),
  external_tracking_id TEXT,
  rider_token TEXT NOT NULL UNIQUE,
  rider_name TEXT,
  rider_phone TEXT,
  status TEXT NOT NULL DEFAULT 'ASSIGNED' CHECK (
    status IN ('ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED')
  ),
  otp_code TEXT,
  proof_photo_url TEXT,
  last_lat DOUBLE PRECISION,
  last_lng DOUBLE PRECISION,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_fulfillments_tenant ON fulfillments (tenant_id, order_id);

-- 7. Leads & Customer CRM
CREATE TABLE IF NOT EXISTS leads_crm (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  node_id UUID REFERENCES nodes(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  source TEXT NOT NULL,
  source_tag TEXT,
  stage TEXT NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'contacted', 'booked', 'won', 'lost')),
  ai_summary TEXT,
  handoff_mode TEXT NOT NULL DEFAULT 'ai' CHECK (handoff_mode IN ('ai', 'human')),
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  estimated_value_inr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  drip_touch_count INTEGER NOT NULL DEFAULT 0,
  drip_paused BOOLEAN NOT NULL DEFAULT FALSE,
  opted_out BOOLEAN NOT NULL DEFAULT FALSE,
  last_interaction_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_leads_tenant_stage ON leads_crm (tenant_id, stage, last_interaction_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_phone ON leads_crm (tenant_id, phone);

-- 8. Order Events (Transactional Outbox -> Cloud Pub/Sub -> n8n)
CREATE TABLE IF NOT EXISTS order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_id TEXT,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  published_to_bus BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_outbox_unpublished ON order_events (published_to_bus, created_at ASC)
  WHERE published_to_bus = FALSE;

-- 9. Usage Ledger (Unit Economics & Soft/Hard Quotas)
CREATE TABLE IF NOT EXISTS usage_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  metric_type TEXT NOT NULL,
  quantity NUMERIC(14, 4) NOT NULL,
  unit_cost_inr NUMERIC(12, 4) NOT NULL,
  total_cost_inr NUMERIC(12, 4) NOT NULL,
  paid_by TEXT NOT NULL DEFAULT 'client' CHECK (paid_by IN ('client', 'agency')),
  reference_id TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_usage_tenant_time ON usage_ledger (tenant_id, recorded_at DESC);

-- Supporting Tables: RAG KB (pgvector), Messages, Reviews, Campaigns, Webhook Idempotency, Change Requests
CREATE TABLE IF NOT EXISTS kb_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'faq',
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kb_tenant ON kb_documents (tenant_id);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads_crm(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  sender_type TEXT NOT NULL CHECK (sender_type IN ('customer', 'ai', 'operator', 'system')),
  body TEXT NOT NULL,
  media_url TEXT,
  detected_language TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_lead ON messages (tenant_id, lead_id, created_at ASC);

CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  node_id UUID REFERENCES nodes(id),
  order_id UUID REFERENCES orders(id),
  customer_phone TEXT,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'gbp_prompted', 'resolved', 'replied')),
  ai_reply_draft TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhook_idempotency (
  idempotency_key TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'urgent')),
  message TEXT NOT NULL,
  audio_url TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'done')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
