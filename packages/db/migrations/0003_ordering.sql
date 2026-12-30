-- 0003 Ordering: outlets, orders, payments and riders (Sprint 3).
-- Runs once, after 0002. Existing rows are kept; new columns are empty or have a safe default.

-- Staff tied to one outlet see only that outlet's orders and stock. Empty means the whole business.
create function app_node() returns uuid language sql stable as $$ select nullif(current_setting('app.node_id', true), '')::uuid $$;
-- Agency staff belong to no outlet.
alter table tenant_users add constraint tenant_users_outlet_needs_tenant check (node_id is null or tenant_id is not null);

alter table tenants add column ordering jsonb not null default '{}';
alter table nodes add column accepting_orders boolean not null default true,
  add constraint nodes_place check ((lat is null) = (lng is null) and (lat is null or (lat between -90 and 90 and lng between -180 and 180))),
  add constraint nodes_fees check (base_delivery_fee_paise >= 0 and per_km_fee_paise >= 0 and (delivery_radius_km is null or delivery_radius_km > 0));

-- Order numbers count up separately for each client, so one client cannot guess another's sales.
alter table orders alter column order_number drop identity;
create table order_counters (tenant_id uuid primary key references tenants(id) on delete cascade, last_number bigint not null default 0);
insert into order_counters (tenant_id, last_number) select tenant_id, max(order_number) from orders group by 1;
alter table order_counters enable row level security; -- no access rule: only the function below touches it
create function next_order_number() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into order_counters as c (tenant_id, last_number) values (new.tenant_id, 1)
    on conflict (tenant_id) do update set last_number = c.last_number + 1 returning last_number into new.order_number;
  return new;
end $$;
create trigger order_number before insert on orders for each row execute function next_order_number();
create unique index on orders (tenant_id, order_number);

alter table orders
  add column lead_id uuid, add column token text unique, -- the customer's private tracking key
  add column confirm_code text unique,                    -- sent only to the customer's WhatsApp, so using it proves the number is theirs
  add column request_key text,                            -- the browser's own key, so a double tap makes one order
  add column fulfilment text not null default 'delivery' check (fulfilment in ('delivery','pickup')),
  add column subtotal_paise bigint not null default 0 check (subtotal_paise >= 0),
  add column delivery_fee_paise bigint not null default 0 check (delivery_fee_paise >= 0),
  add column note text not null default '', add column reason text,
  add column eta_at timestamptz, add column alerted_at timestamptz, add column confirmed_at timestamptz,
  add foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete set null (lead_id);
create unique index on orders (tenant_id, request_key) where request_key is not null;
create index on orders (tenant_id, lead_id);
create index on orders (status, created_at) where status in ('PLACED','COD_CONFIRM','ACKNOWLEDGED');

create table payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  order_id uuid not null,
  provider text not null check (provider in ('razorpay','practice')),
  provider_order_id text not null, provider_payment_id text,
  amount_paise bigint not null check (amount_paise > 0),
  status text not null default 'created' check (status in ('created','paid','refund_due','refunding','refunded','refund_failed')),
  refund_id text, error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (provider, provider_order_id), unique (provider, provider_payment_id),
  foreign key (tenant_id, order_id) references orders(tenant_id, id) on delete cascade
);
create index on payments (tenant_id, order_id);
create index on payments (updated_at) where status in ('refund_due','refunding');

create table riders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  node_id uuid, name text not null, phone text not null,
  is_active boolean not null default true, created_at timestamptz not null default now(),
  unique (tenant_id, id), unique (tenant_id, phone),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id)
);

alter table fulfillments
  add column rider_id uuid, add column token text unique, -- opens the rider's page; works only while the delivery is open
  add column code text, add column code_attempts integer not null default 0,
  add column photo bytea check (octet_length(photo) <= 1500000),
  add column lat double precision, add column lng double precision, add column located_at timestamptz,
  add column started_at timestamptz, add column finished_at timestamptz,
  add constraint fulfillments_status check (status in ('assigned','started','delivered','cancelled')),
  add foreign key (tenant_id, rider_id) references riders(tenant_id, id);
create unique index fulfillments_one_open on fulfillments (order_id) where status in ('assigned','started');

-- Each client's own payment keys, encrypted. Like sign-in secrets, the app role has no access at all.
create table tenant_secrets (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  razorpay_key_id text, razorpay_key_secret text, razorpay_webhook_secret text,
  updated_at timestamptz not null default now()
);
alter table tenant_secrets enable row level security;

do $$ declare t text; begin
  foreach t in array array['payments','riders'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_rows on %I to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id))', t);
    execute format('grant select, insert, update on %I to accelsmb_app', t);
  end loop;
end $$;

-- Outlet rules come on top of the client rules: both must allow a row.
create policy outlet_rows on orders as restrictive to accelsmb_app using (app_node() is null or node_id = app_node()) with check (app_node() is null or node_id = app_node());
create policy outlet_rows on node_inventory as restrictive to accelsmb_app using (app_node() is null or node_id = app_node()) with check (app_node() is null or node_id = app_node());
create policy outlet_rows on riders as restrictive to accelsmb_app using (app_node() is null or node_id is null or node_id = app_node()) with check (app_node() is null or node_id = app_node());
create policy outlet_change on nodes as restrictive for update to accelsmb_app using (app_node() is null or id = app_node());
create policy outlet_add on nodes as restrictive for insert to accelsmb_app with check (app_node() is null);
create policy outlet_people on tenant_users as restrictive for all to accelsmb_app using (app_node() is null or node_id = app_node()) with check (app_node() is null or node_id = app_node());
-- These follow their order: reading "orders" here already applies the outlet rule.
do $$ declare t text; begin
  foreach t in array array['payments','fulfillments','order_events'] loop
    execute format('create policy outlet_rows on %I as restrictive to accelsmb_app using (app_node() is null or exists (select 1 from orders o where o.id = order_id)) with check (app_node() is null or exists (select 1 from orders o where o.id = order_id))', t);
  end loop;
end $$;
-- An order's history may not be erased.
revoke delete on orders, order_events, fulfillments, nodes from accelsmb_app;
