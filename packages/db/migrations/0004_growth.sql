-- 0004 Growth: lead sources, campaigns, rewards, bookings, estimates and invoices, memberships, counted stock,
-- pictures and documents, Google profile, till sales, reports, outbound calls, staff hours and the agency's own tools
-- (Sprint 4, the later stories and the other business types).
-- Runs once, after 0003. Existing rows are kept; new columns are empty or have a safe default.

-- ---- What already existed and now carries more
alter table tenants add column growth jsonb not null default '{}';
alter table leads_crm
  add column medium text check (medium in ('maps','ads','qr','cold','referral','social','website','phone','walkin','other')),
  add column link_id uuid,
  add column guardian_phone text,
  add column email_consent_at timestamptz, add column email_basis text, add column email_opted_out boolean not null default false,
  add column call_consent_at timestamptz, add column dnd boolean not null default false,
  add column referral_code text, add column referred_by uuid, add column club_joined_at timestamptz,
  add foreign key (tenant_id, referred_by) references leads_crm(tenant_id, id) on delete set null (referred_by);
create unique index on leads_crm (tenant_id, referral_code) where referral_code is not null;
create unique index leads_crm_email on leads_crm (tenant_id, lower(email)) where email is not null and phone is null;

alter table conversations drop constraint conversations_channel_check, add constraint conversations_channel_check check (channel in ('whatsapp','web','instagram')),
  add column flow jsonb; -- a short question the system has asked, such as which of three times suits
alter table messages drop constraint messages_kind_check, add constraint messages_kind_check check (kind in ('text','audio','template','image','document','other'));
alter table catalog_items add constraint catalog_items_attributes check (jsonb_typeof(attributes) = 'object');

alter table reviews add column order_id uuid, add column node_id uuid, add column escalated_at timestamptz, add column coupon_id uuid,
  add foreign key (tenant_id, order_id) references orders(tenant_id, id) on delete set null (order_id),
  add foreign key (tenant_id, node_id) references nodes(tenant_id, id) on delete set null (node_id);

-- ---- Where customers come from (ACQ-04, ANA-04)
create table source_links (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9]{4,16}$'), label text not null,
  medium text not null check (medium in ('maps','ads','qr','cold','referral','social','website','other')),
  target text not null check (target in ('site','order','book','club','estimate','whatsapp')),
  message text not null default '', visits integer not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, id), unique (tenant_id, code)
);
alter table leads_crm add foreign key (tenant_id, link_id) references source_links(tenant_id, id) on delete set null (link_id);

-- ---- Rewards (CRM-04, FC-08)
create table coupons (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{4,16}$'), label text not null,
  kind text not null check (kind in ('percent','flat')), value integer not null check (value > 0 and (kind = 'flat' or value <= 100)),
  min_order_paise bigint not null default 0 check (min_order_paise >= 0), max_discount_paise bigint check (max_discount_paise > 0),
  lead_id uuid, -- set when only this person may use it
  reason text not null default 'manual' check (reason in ('manual','campaign','welcome','referral','points','apology','winback')),
  max_uses integer not null default 1 check (max_uses > 0), uses integer not null default 0 check (uses >= 0 and uses <= max_uses),
  expires_at timestamptz, is_active boolean not null default true, created_at timestamptz not null default now(),
  unique (tenant_id, id), unique (tenant_id, code),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on coupons (tenant_id, lead_id);
alter table reviews add foreign key (tenant_id, coupon_id) references coupons(tenant_id, id) on delete set null (coupon_id);

alter table orders add column coupon_id uuid, add column discount_paise bigint not null default 0 check (discount_paise >= 0),
  add column medium text, add column scheduled_for timestamptz, add column needs_rx boolean not null default false,
  add column stock_taken jsonb, -- which batches this order used, so a cancelled order puts them back
  add foreign key (tenant_id, coupon_id) references coupons(tenant_id, id) on delete set null (coupon_id);

-- Points are only ever added as new lines, positive or negative. `ref` stops the same event counting twice.
create table reward_ledger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null, points integer not null check (points <> 0), reason text not null, ref text not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, ref),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on reward_ledger (tenant_id, lead_id);

-- ---- Campaigns (ACQ-02, DFY-03)
create table campaigns (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, template text not null, params jsonb not null default '[]',
  segment jsonb not null default '{}', coupon_id uuid,
  status text not null default 'draft' check (status in ('draft','waiting','approved','sending','sent','declined','cancelled')),
  send_at timestamptz not null default now(), note text not null default '',
  created_by uuid references tenant_users(id) on delete set null, approved_by uuid references tenant_users(id) on delete set null, approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  -- Nothing can be sent that a person did not approve.
  constraint campaign_needs_approval check (status not in ('approved','sending','sent') or approved_at is not null),
  foreign key (tenant_id, coupon_id) references coupons(tenant_id, id) on delete set null (coupon_id)
);
create index on campaigns (tenant_id, created_at desc);
create index on campaigns (send_at) where status in ('approved','sending');
create table campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  campaign_id uuid not null, lead_id uuid not null,
  status text not null default 'queued' check (status in ('queued','sent','skipped')),
  message_id uuid references messages(id) on delete set null,
  unique (campaign_id, lead_id),
  foreign key (tenant_id, campaign_id) references campaigns(tenant_id, id) on delete cascade,
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on campaign_recipients (tenant_id, campaign_id, status);

-- ---- Email and message series (ACQ-03). Only for people who gave permission.
create table sequences (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, steps jsonb not null check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) between 1 and 10),
  is_active boolean not null default true, created_at timestamptz not null default now(),
  unique (tenant_id, id)
);
create table sequence_enrolments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  sequence_id uuid not null, lead_id uuid not null,
  next_step integer not null default 0, next_at timestamptz not null, started_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active','done','stopped')), reason text,
  unique (sequence_id, lead_id),
  foreign key (tenant_id, sequence_id) references sequences(tenant_id, id) on delete cascade,
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on sequence_enrolments (next_at) where status = 'active';
create index on sequence_enrolments (tenant_id, lead_id);
create table emails (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid, to_address text not null, subject text not null, body text not null,
  token text not null unique, -- opens the unsubscribe page
  status text not null default 'queued' check (status in ('queued','sending','sent','failed','test','bounced','complained')),
  provider_id text, error text, created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete set null (lead_id)
);
create index on emails (tenant_id, created_at desc);
create index on emails (created_at) where status in ('queued','sending');
create index on emails (provider_id) where provider_id is not null;

-- ---- One list for every timed message to a customer: win-back, renewal, refill, visit reminder, invoice and so on.
create table nudges (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null, kind text not null, ref text not null, -- the same event is never planned twice
  template text not null, params jsonb not null default '[]', due_at timestamptz not null, to_guardian boolean not null default false,
  status text not null default 'scheduled' check (status in ('scheduled','sent','cancelled')), reason text,
  created_at timestamptz not null default now(), sent_at timestamptz,
  unique (tenant_id, ref),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on nudges (due_at) where status = 'scheduled';
create index on nudges (tenant_id, lead_id);

-- ---- Requests from a client to the agency (DFY-04)
create table change_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  body text not null default '', audio bytea check (octet_length(audio) <= 6000000), audio_type text,
  status text not null default 'open' check (status in ('open','working','done')), answer text not null default '',
  created_by uuid references tenant_users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on change_requests (tenant_id, created_at desc);

-- ---- Bookings: a stylist's hour, a doctor's token, a table, a home visit, a trial class (BOT-04 and the business types)
create table resources (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  node_id uuid not null, name text not null,
  kind text not null check (kind in ('appointment','queue','table','home_visit','trial')),
  minutes integer not null default 30 check (minutes between 5 and 480), seats integer not null default 1 check (seats between 1 and 100),
  hours jsonb, -- empty means the business's own hours
  advance_paise bigint not null default 0 check (advance_paise >= 0),
  is_active boolean not null default true, created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id)
);
create table appointments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  node_id uuid not null, resource_id uuid not null, lead_id uuid,
  service text not null default '', item_id uuid, day date not null,
  starts_at timestamptz, ends_at timestamptz, -- empty for a queue number or a place on the waiting list
  queue_number integer, party integer not null default 1 check (party between 1 and 100),
  name text not null, phone text not null, address text not null default '', note text not null default '',
  status text not null default 'booked' check (status in ('awaiting_payment','waitlist','booked','arrived','serving','done','no_show','cancelled')),
  token text not null unique, channel text not null default 'web', google_event_id text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  check ((starts_at is null) = (ends_at is null)),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id),
  foreign key (tenant_id, resource_id) references resources(tenant_id, id),
  foreign key (tenant_id, item_id) references catalog_items(tenant_id, id) on delete set null (item_id),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete set null (lead_id)
);
create index on appointments (tenant_id, day, starts_at);
create index on appointments (tenant_id, lead_id);
-- Two people can never hold the same start time with the same person or table, nor the same queue number.
create unique index appointments_slot on appointments (resource_id, starts_at) where starts_at is not null and status not in ('cancelled','no_show','waitlist');
create unique index appointments_queue on appointments (resource_id, day, queue_number) where queue_number is not null;

-- ---- Memberships, visits and progress (gyms, coaching)
create table memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null, plan text not null, price_paise bigint not null check (price_paise >= 0), months integer not null check (months between 1 and 60),
  starts_on date not null, expires_on date not null check (expires_on >= starts_on),
  status text not null default 'active' check (status in ('active','cancelled')), created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on memberships (tenant_id, expires_on);
create index on memberships (tenant_id, lead_id);
create table checkins (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null, day date not null, created_at timestamptz not null default now(),
  unique (lead_id, day),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on checkins (tenant_id, day);
create table progress_notes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null, title text not null, score numeric(7,2), out_of numeric(7,2), note text not null default '',
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on progress_notes (tenant_id, lead_id);

-- ---- Estimates and invoices (FC-09, bridal and gifting quotes, booking advances, renewals, late payment)
create table bill_counters (tenant_id uuid primary key references tenants(id) on delete cascade, last_number bigint not null default 0);
alter table bill_counters enable row level security; -- no access rule: only the function below touches it
create table bills (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  kind text not null check (kind in ('estimate','invoice')), bill_number bigint not null,
  purpose text not null default 'general' check (purpose in ('general','catering','gifting','bridal','tests','advance','renewal')),
  lead_id uuid, title text not null, lines jsonb not null default '[]', discount_paise bigint not null default 0 check (discount_paise >= 0),
  total_paise bigint not null check (total_paise >= 0),
  status text not null default 'sent' check (status in ('draft','sent','accepted','declined','paid','cancelled')),
  details jsonb not null default '{}', note text not null default '', due_on date, valid_until date,
  appointment_id uuid, membership_id uuid, estimate_id uuid, token text not null unique,
  paid_at timestamptz, paid_how text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (tenant_id, id), unique (tenant_id, bill_number),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete set null (lead_id),
  foreign key (tenant_id, appointment_id) references appointments(tenant_id, id) on delete set null (appointment_id),
  foreign key (tenant_id, membership_id) references memberships(tenant_id, id) on delete set null (membership_id),
  foreign key (tenant_id, estimate_id) references bills(tenant_id, id) on delete set null (estimate_id)
);
create index on bills (tenant_id, created_at desc);
create index on bills (tenant_id, lead_id);
create function next_bill_number() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into bill_counters as c (tenant_id, last_number) values (new.tenant_id, 1)
    on conflict (tenant_id) do update set last_number = c.last_number + 1 returning last_number into new.bill_number;
  return new;
end $$;
create trigger bill_number before insert on bills for each row execute function next_bill_number();
-- A payment now belongs to an order or to an invoice, never both.
alter table payments alter column order_id drop not null, add column bill_id uuid,
  add constraint payments_one_owner check ((order_id is null) <> (bill_id is null)),
  add foreign key (tenant_id, bill_id) references bills(tenant_id, id) on delete cascade;
create index on payments (tenant_id, bill_id);
drop policy outlet_rows on payments;
create policy outlet_rows on payments as restrictive to accelsmb_app using (app_node() is null or exists (select 1 from orders o where o.id = order_id)) with check (app_node() is null or exists (select 1 from orders o where o.id = order_id));

-- ---- Counted stock with batches and expiry (grocery, pharmacy)
create table stock_batches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  node_id uuid not null, item_id uuid not null, batch text not null default '', expires_on date,
  quantity integer not null check (quantity >= 0), created_at timestamptz not null default now(),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id),
  foreign key (tenant_id, item_id) references catalog_items(tenant_id, id) on delete cascade
);
create index on stock_batches (node_id, item_id, expires_on);
create index on stock_batches (tenant_id, expires_on);

-- ---- Pictures and documents of customers: prescriptions, lists, lab slips, reports (BOT-05 and the business types). Always private.
create table customer_files (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid, order_id uuid, conversation_id uuid,
  kind text not null check (kind in ('photo','list','prescription','lab_slip','doubt','report')),
  mime text not null, bytes bytea not null check (octet_length(bytes) <= 8000000), provider_id text,
  reading text not null default '', -- what the AI read; a person checks it
  status text not null default 'new' check (status in ('new','approved','refused')),
  reviewed_by uuid references tenant_users(id) on delete set null,
  token text unique, consent_at timestamptz, -- a report opens only after the customer agrees on its page
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete set null (lead_id),
  foreign key (tenant_id, order_id) references orders(tenant_id, id) on delete set null (order_id),
  foreign key (tenant_id, conversation_id) references conversations(tenant_id, id) on delete set null (conversation_id)
);
create index on customer_files (tenant_id, created_at desc);
create unique index on customer_files (tenant_id, provider_id) where provider_id is not null;

-- ---- Accounts at other companies. The keys themselves are in tenant_secrets, encrypted.
create table connections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  provider text not null check (provider in ('google','meta_page','instagram','borzo','petpooja','posist')),
  external_id text, details jsonb not null default '{}',
  status text not null default 'connected' check (status in ('connected','practice','error')), error text, last_sync_at timestamptz,
  created_at timestamptz not null default now(), unique (tenant_id, provider)
);
create unique index on connections (provider, external_id) where external_id is not null and provider in ('meta_page','instagram');
alter table tenant_secrets add column google_refresh_token text, add column meta_token text, add column borzo_token text, add column borzo_callback_secret text;

-- ---- Google Business Profile (WEB-04)
create table google_reviews (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  google_id text not null, author text not null default '', rating integer not null check (rating between 1 and 5), comment text not null default '',
  reviewed_at timestamptz not null, reply text not null default '',
  status text not null default 'new' check (status in ('new','drafted','queued','posted','test','failed')), error text,
  created_at timestamptz not null default now(), unique (tenant_id, google_id)
);
create index on google_reviews (tenant_id, reviewed_at desc);
create table google_posts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  summary text not null check (length(summary) <= 1500), link_target text not null default 'site' check (link_target in ('site','order','book')),
  status text not null default 'draft' check (status in ('draft','queued','posted','test','failed','cancelled')), error text, google_id text,
  week date, created_at timestamptz not null default now(), unique (tenant_id, week)
);
create index on google_posts (tenant_id, created_at desc);

-- ---- Sales made elsewhere, from the till (FC-10, FC-11)
create table pos_sales (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  node_id uuid not null, provider text not null, external_id text not null,
  channel text not null check (channel in ('dine_in','takeaway','swiggy','zomato','other')),
  total_paise bigint not null check (total_paise >= 0), sold_at timestamptz not null, created_at timestamptz not null default now(),
  unique (tenant_id, provider, external_id),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id)
);
create index on pos_sales (tenant_id, sold_at);

-- ---- Weekly and monthly reports (ANA-02)
create table reports (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  kind text not null check (kind in ('weekly','monthly')), starts_on date not null, data jsonb not null,
  created_at timestamptz not null default now(), unique (tenant_id, kind, starts_on)
);

-- ---- Outbound AI calls (VOC-04). Only with consent, never to a do-not-disturb number, only from 9 am to 9 pm.
create table call_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null, purpose text not null, due_at timestamptz not null default now(),
  status text not null default 'scheduled' check (status in ('scheduled','calling','done','blocked','failed','test')), reason text, provider_id text,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on call_requests (tenant_id, created_at desc);
create index on call_requests (due_at) where status = 'scheduled';

-- ---- Staff hours and the day's cash
create table shifts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  node_id uuid not null, user_id uuid not null references tenant_users(id) on delete cascade,
  started_at timestamptz not null default now(), ended_at timestamptz check (ended_at >= started_at),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id)
);
create index on shifts (tenant_id, started_at desc);
create unique index shifts_one_open on shifts (user_id) where ended_at is null;
create table cash_closes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  node_id uuid not null, day date not null, expected_paise bigint not null, counted_paise bigint not null check (counted_paise >= 0),
  note text not null default '', closed_by uuid references tenant_users(id) on delete set null, created_at timestamptz not null default now(),
  unique (node_id, day),
  foreign key (tenant_id, node_id) references nodes(tenant_id, id)
);

-- ---- The agency's own records. No client can see them.
create table quota_alerts (
  tenant_id uuid not null references tenants(id) on delete cascade, month date not null, level text not null check (level in ('soft','hard')),
  created_at timestamptz not null default now(), primary key (tenant_id, month, level)
);
create table prospects (
  id uuid primary key default gen_random_uuid(),
  name text not null, phone text, email text, city text not null default '', category text not null default '', place_id text unique,
  source text not null check (source in ('manual','csv','google')), stage text not null default 'new' check (stage in ('new','contacted','interested','client','lost')),
  notes text not null default '', created_at timestamptz not null default now()
);
create table agency_settings (only_row boolean primary key default true check (only_row), data jsonb not null default '{}', updated_at timestamptz not null default now());
do $$ declare t text; begin
  foreach t in array array['quota_alerts','prospects','agency_settings'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy agency_rows on %I to accelsmb_app using (app_role() = ''agency_admin'') with check (app_role() = ''agency_admin'')', t);
    execute format('grant select, insert, update, delete on %I to accelsmb_app', t);
  end loop;
end $$;

-- ---- A client sees and changes only its own rows; the agency sees all.
do $$ declare t text; begin
  foreach t in array array['source_links','coupons','reward_ledger','campaigns','campaign_recipients','sequences','sequence_enrolments','emails','nudges','change_requests','resources','appointments','memberships','checkins','progress_notes','bills','stock_batches','customer_files','connections','google_reviews','google_posts','pos_sales','reports','call_requests','shifts','cash_closes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_rows on %I to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id))', t);
    execute format('grant select, insert, update on %I to accelsmb_app', t);
  end loop;
  -- Outlet staff see only their own outlet's bookings, batches, sales, hours and cash.
  foreach t in array array['appointments','resources','stock_batches','pos_sales','shifts','cash_closes'] loop
    execute format('create policy outlet_rows on %I as restrictive to accelsmb_app using (app_node() is null or node_id = app_node()) with check (app_node() is null or node_id = app_node())', t);
  end loop;
end $$;
-- Points, reports and a closed day may not be rewritten through the app.
revoke update on reward_ledger, reports, pos_sales, cash_closes, checkins, progress_notes from accelsmb_app;
