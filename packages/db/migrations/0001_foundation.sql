-- 0001 Foundation: the blueprint's 12 tables plus sign-in, push and audit.
-- Runs once, on an empty database. Every client-owned table is protected by row-level security (RLS).
-- The app never works as the table owner: each request switches to accelsmb_app and states who it is.
create extension if not exists vector;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'accelsmb_app') then create role accelsmb_app nologin; end if;
end $$;
do $$ begin execute format('grant accelsmb_app to %I', current_user); end $$;

create function app_role() returns text language sql stable as $$ select coalesce(current_setting('app.role', true), '') $$;
create function app_tenant() returns uuid language sql stable as $$ select nullif(current_setting('app.tenant_id', true), '')::uuid $$;
create function app_can(target uuid) returns boolean language sql stable as $$ select app_role() = 'agency_admin' or (app_role() <> '' and target = app_tenant()) $$;

create table tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$'),
  name text not null,
  vertical text not null,
  status text not null default 'trial' check (status in ('trial','active','suspended')),
  custom_domain text unique check (custom_domain = lower(custom_domain)),
  default_locale text not null default 'en' check (default_locale in ('en','hi','bn','hinglish')),
  modules jsonb not null default '{}',
  profile jsonb not null default '{}',
  brand jsonb not null default '{}',
  whatsapp_phone_number_id text unique,
  whatsapp_status text not null default 'not_connected' check (whatsapp_status in ('not_connected','connected','error')),
  monthly_budget_paise bigint not null default 500000 check (monthly_budget_paise >= 0),
  retainer_paise bigint not null default 0 check (retainer_paise >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table nodes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  code text not null, name text not null,
  is_hq boolean not null default false,
  is_active boolean not null default true,
  address text not null default '', phone text,
  lat double precision, lng double precision,
  delivery_radius_km numeric(6,2), zone_geojson jsonb,
  base_delivery_fee_paise bigint not null default 0, per_km_fee_paise bigint not null default 0,
  created_at timestamptz not null default now(),
  unique (tenant_id, code), unique (tenant_id, id)
);

-- One person per phone number. Agency staff have no tenant; everyone else has exactly one.
create table tenant_users (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  node_id uuid,
  name text not null,
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  role text not null check (role in ('agency_admin','operator','delegated_manager')),
  toggles jsonb not null default '{}',
  locale text not null default 'en' check (locale in ('en','hi','bn','hinglish')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((role = 'agency_admin') = (tenant_id is null)),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id)
);
create index on tenant_users (tenant_id);

create table catalog_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, category text not null, description text not null default '',
  price_paise bigint not null check (price_paise >= 0),
  is_active boolean not null default true,
  attributes jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (tenant_id, id)
);
create index on catalog_items (tenant_id, category, name);

-- No row means "in stock". The composite keys stop a row pointing at another client's outlet or item.
create table node_inventory (
  tenant_id uuid not null references tenants(id) on delete cascade,
  node_id uuid not null, item_id uuid not null,
  in_stock boolean not null default true,
  quantity integer check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (node_id, item_id),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id) on delete cascade,
  foreign key (tenant_id, item_id) references catalog_items(tenant_id, id) on delete cascade
);
create index on node_inventory (tenant_id);

create table leads_crm (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null default '', phone text, email text,
  source text not null, source_tag text,
  stage text not null default 'new' check (stage in ('new','contacted','booked','won','lost')),
  opted_out boolean not null default false,
  created_at timestamptz not null default now(), last_interaction_at timestamptz not null default now()
);
create unique index on leads_crm (tenant_id, phone) where phone is not null;
create index on leads_crm (tenant_id, created_at);

create table knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  source text not null, content text not null, embedding vector(768),
  created_at timestamptz not null default now()
);
create index on knowledge_chunks (tenant_id);

create table orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  node_id uuid not null, order_number bigint generated always as identity,
  channel text not null check (channel in ('pwa','whatsapp','voice','pos')),
  status text not null default 'PLACED' check (status in ('PLACED','RX_VERIFICATION','COD_CONFIRM','ACKNOWLEDGED','ACCEPTED','PACKING','READY_FOR_DISPATCH','DISPATCHED','OUT_FOR_DELIVERY','DELIVERED','REJECTED','CANCELLED')),
  customer jsonb not null default '{}', items jsonb not null default '[]',
  total_paise bigint not null default 0 check (total_paise >= 0),
  payment_mode text not null check (payment_mode in ('prepaid','cod')),
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
  version integer not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id)
);
create index on orders (tenant_id, status, created_at);

create table fulfillments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  order_id uuid not null, provider text not null default 'inhouse',
  status text not null default 'assigned', details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (tenant_id, order_id) references orders(tenant_id, id) on delete cascade
);
create index on fulfillments (tenant_id, order_id);

create table order_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  order_id uuid not null, event_type text not null, payload jsonb not null default '{}',
  published_at timestamptz, created_at timestamptz not null default now(),
  foreign key (tenant_id, order_id) references orders(tenant_id, id) on delete cascade
);
create index on order_events (created_at) where published_at is null;
create index on order_events (tenant_id, order_id);

create table processed_webhooks (
  provider text not null, event_id text not null,
  tenant_id uuid references tenants(id) on delete cascade,
  ok boolean not null default true, error text,
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);
create index on processed_webhooks (tenant_id, received_at);

create table usage_ledger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  metric text not null, quantity numeric(16,4) not null check (quantity >= 0),
  cost_paise numeric(14,4) not null check (cost_paise >= 0),
  paid_by text not null check (paid_by in ('client','agency')),
  recorded_at timestamptz not null default now()
);
create index on usage_ledger (tenant_id, recorded_at);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  user_id uuid not null references tenant_users(id) on delete cascade,
  endpoint text not null unique, keys jsonb not null,
  created_at timestamptz not null default now()
);
create index on push_subscriptions (user_id);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete set null,
  actor_id uuid, action text not null, detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on audit_log (tenant_id, created_at);

-- Sign-in secrets. The app role has no access at all; only the sign-in code, before a user is known, reads these.
create table otp_challenges (
  id uuid primary key default gen_random_uuid(),
  phone text not null, code_hash text not null,
  attempts integer not null default 0, expires_at timestamptz not null,
  consumed_at timestamptz, requester text not null default '',
  created_at timestamptz not null default now()
);
create index on otp_challenges (phone, created_at);
create index on otp_challenges (requester, created_at);
create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references tenant_users(id) on delete cascade,
  token_hash text not null unique,
  client text not null check (client in ('web','mobile')),
  expires_at timestamptz not null, created_at timestamptz not null default now()
);
create index on sessions (user_id);

grant usage on schema public to accelsmb_app;

-- Client-owned tables: a client sees and changes only its own rows; the agency sees all.
do $$ declare t text; begin
  foreach t in array array['nodes','catalog_items','node_inventory','leads_crm','knowledge_chunks','orders','fulfillments','order_events','push_subscriptions'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_rows on %I to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id))', t);
    execute format('grant select, insert, update, delete on %I to accelsmb_app', t);
  end loop;
end $$;

-- Tenants: a client may read its own row. Only the agency creates or changes clients.
alter table tenants enable row level security;
create policy tenant_read on tenants for select to accelsmb_app using (app_can(id));
create policy tenant_agency on tenants to accelsmb_app using (app_role() = 'agency_admin') with check (app_role() = 'agency_admin');
grant select, insert, update on tenants to accelsmb_app;

-- Users: visible inside the client. A client can never create, become or edit an agency admin.
alter table tenant_users enable row level security;
create policy users_rows on tenant_users to accelsmb_app using (app_can(tenant_id))
  with check (app_can(tenant_id) and (app_role() = 'agency_admin' or role <> 'agency_admin'));
grant select, insert, update on tenant_users to accelsmb_app;

-- Records that nobody may rewrite through the app.
alter table usage_ledger enable row level security;
create policy usage_agency on usage_ledger to accelsmb_app using (app_role() = 'agency_admin') with check (app_role() = 'agency_admin');
grant select, insert on usage_ledger to accelsmb_app;
alter table processed_webhooks enable row level security;
create policy webhooks_agency on processed_webhooks to accelsmb_app using (app_role() = 'agency_admin') with check (app_role() = 'agency_admin');
grant select, insert on processed_webhooks to accelsmb_app;
alter table audit_log enable row level security;
create policy audit_read on audit_log for select to accelsmb_app using (app_role() = 'agency_admin');
create policy audit_write on audit_log for insert to accelsmb_app with check (app_can(tenant_id));
grant select, insert on audit_log to accelsmb_app;

alter table otp_challenges enable row level security;
alter table sessions enable row level security;
