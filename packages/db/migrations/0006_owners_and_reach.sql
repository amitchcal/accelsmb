-- Stories OWN-01 to OWN-03, GET-01 to GET-05, COR-01 to COR-06.
-- Runs once. Existing clients keep every feature they had; one person of each client becomes its owner.

-- ---- The owner: the whole business. An operator is the person in the shop.
alter table tenant_users drop constraint tenant_users_role_check;
alter table tenant_users add constraint tenant_users_role_check check (role in ('agency_admin','owner','delegated_manager','operator'));
update tenant_users set role = 'owner' where id in (
  select distinct on (tenant_id) id from tenant_users
  where role = 'operator' and is_active and node_id is null and tenant_id is not null order by tenant_id, gets_brief desc, created_at, id);
alter table tenant_users add constraint owner_has_whole_business check (role <> 'owner' or node_id is null);
-- An owner adds managers and shop staff, a manager only shop staff, and shop staff nobody. Only the agency makes an owner.
create policy staff_insert on tenant_users as restrictive for insert to accelsmb_app
  with check (app_role() = 'agency_admin' or (app_role() = 'owner' and role in ('delegated_manager','operator')) or (app_role() = 'delegated_manager' and role = 'operator'));
create policy staff_update on tenant_users as restrictive for update to accelsmb_app
  using (app_role() = 'agency_admin' or (app_role() = 'owner' and role in ('delegated_manager','operator')) or (app_role() = 'delegated_manager' and role = 'operator'))
  with check (app_role() = 'agency_admin' or (app_role() = 'owner' and role in ('delegated_manager','operator')) or (app_role() = 'delegated_manager' and role = 'operator'));

-- ---- Switches. `modules` holds the general ones; `features` only what differs from the usual set of that kind of business.
alter table tenants add column features jsonb not null default '{}';
update tenants set modules = '{"coupons":true,"sequences":true,"links":true,"club":true,"google":true,"insights":true,"bills":true,"files":true,"staffday":true,"support":true,"discovery":true}'::jsonb
  || jsonb_build_object('corporate', vertical in ('food_chain','restaurant','sweet_shop')) || modules;

-- A request that a feature be switched on.
alter table change_requests add column switch_key text;

-- An owner may correct the business details and nothing else in this row.
create function save_details(target uuid, details jsonb) returns void language plpgsql security definer set search_path = public, pg_temp as $$ begin
  if not (app_role() = 'agency_admin' or (app_role() = 'owner' and target = app_tenant())) then raise insufficient_privilege using message = 'only the owner or the agency may change these details'; end if;
  update tenants set profile = details where id = target;
end $$;
revoke all on function save_details(uuid, jsonb) from public;
grant execute on function save_details(uuid, jsonb) to accelsmb_app;

-- ---- Where customers come from: searching, and AI assistants
alter table leads_crm drop constraint leads_crm_medium_check;
alter table leads_crm add constraint leads_crm_medium_check check (medium in ('maps','search','ai','ads','qr','cold','referral','social','website','phone','walkin','other'));
-- Counts only. Nothing about the visitor is kept.
create table site_visits (
  tenant_id uuid not null references tenants(id) on delete cascade, day date not null, medium text not null check (medium in ('maps','search','ai','ads','qr','cold','referral','social','website','other')),
  visits int not null default 0 check (visits >= 0), primary key (tenant_id, day, medium)
);
-- What a person saw when they looked the business up by hand.
create table search_checks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  place text not null check (place in ('google','maps','chatgpt','gemini','perplexity','other')), question text not null, found boolean not null, position int check (position between 1 and 100),
  note text not null default '', checked_on date not null, checked_by uuid references tenant_users(id) on delete set null, created_at timestamptz not null default now()
);
create index on search_checks (tenant_id, checked_on desc);

-- ---- Before and after: what the owner said about a usual month before starting, and what they want
create table baselines (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  figures jsonb not null default '{}', targets jsonb not null default '{}', updated_at timestamptz not null default now(), updated_by uuid references tenant_users(id) on delete set null
);

-- ---- Companies and other organisations the business wants as customers
create table organisations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, kind text not null default 'office' check (kind in ('office','school','hospital','housing','events','government','club','other')),
  contact text not null default '', phone text, email text, website text, area text not null default '', headcount int check (headcount > 0), distance_km real,
  stage text not null default 'new' check (stage in ('new','contacted','replied','quoted','won','lost')), next_on date, do_not_contact boolean not null default false,
  notes text not null default '', source text not null default 'manual' check (source in ('manual','csv','osm','website')), reminded_on date,
  -- Where the address was found, so that anyone who asks can be told.
  email_from text, outside_id text,
  created_at timestamptz not null default now(), unique (tenant_id, id)
);
create unique index organisations_name on organisations (tenant_id, lower(name));
create unique index organisations_outside on organisations (tenant_id, outside_id) where outside_id is not null;
create index on organisations (tenant_id, next_on) where next_on is not null;
create table organisation_touches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade, organisation_id uuid not null,
  kind text not null check (kind in ('call','email','visit','message','reply')), note text not null default '', by_user uuid references tenant_users(id) on delete set null, created_at timestamptz not null default now(),
  foreign key (tenant_id, organisation_id) references organisations(tenant_id, id) on delete cascade
);
create index on organisation_touches (organisation_id, created_at desc);
-- ---- Emails to organisations. They leave from the client's own mailbox, never through the company that sends customer emails.
create table outreach_settings (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  from_name text not null default '', from_email text not null default '', smtp_host text not null default '', smtp_port int not null default 465, imap_host text not null default '', username text not null default '',
  per_day int not null default 20 check (per_day between 1 and 30),
  -- A new mailbox is warmed up first, by an outside service or by hand. Real letters wait for a person to say it is finished.
  warm_from date, warm_done_at timestamptz, first_sent_on date, domain_ok jsonb not null default '{}', checked_at timestamptz, problem text, updated_at timestamptz not null default now()
);
alter table tenant_secrets add column mail_password text;
create table outreach_campaigns (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, criteria jsonb not null default '{}', steps jsonb not null, status text not null default 'draft' check (status in ('draft','running','paused','done')), paused_why text,
  approved_by uuid references tenant_users(id) on delete set null, approved_at timestamptz, created_by uuid references tenant_users(id) on delete set null, created_at timestamptz not null default now(),
  -- Nothing runs without a name against the approval.
  check (status in ('draft') or approved_at is not null), unique (tenant_id, id)
);
create table outreach_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade, campaign_id uuid not null, organisation_id uuid not null,
  next_step int not null default 0, next_at timestamptz not null default now(), status text not null default 'active' check (status in ('active','replied','stopped','bounced','done')), created_at timestamptz not null default now(),
  unique (campaign_id, organisation_id),
  foreign key (tenant_id, campaign_id) references outreach_campaigns(tenant_id, id) on delete cascade, foreign key (tenant_id, organisation_id) references organisations(tenant_id, id) on delete cascade
);
create index on outreach_members (tenant_id, next_at) where status = 'active';
create table outreach_mails (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade, campaign_id uuid not null, organisation_id uuid not null, step int not null,
  to_address text not null, subject text not null, body text not null, token text not null unique, message_id text not null unique,
  status text not null default 'sending' check (status in ('sending','sent','test','failed','bounced')), error text, created_at timestamptz not null default now(),
  unique (campaign_id, organisation_id, step),
  foreign key (tenant_id, campaign_id) references outreach_campaigns(tenant_id, id) on delete cascade, foreign key (tenant_id, organisation_id) references organisations(tenant_id, id) on delete cascade
);
create index on outreach_mails (tenant_id, created_at desc);

alter table leads_crm add column organisation_id uuid;
alter table leads_crm add constraint leads_crm_organisation_fk foreign key (tenant_id, organisation_id) references organisations(tenant_id, id);
create index on leads_crm (organisation_id) where organisation_id is not null;

-- ---- An audit of a business before it signs up. The agency's own record; the report opens by its private link.
alter table prospects add column website text, add column tenant_id uuid references tenants(id) on delete set null;
create table prospect_audits (
  id uuid primary key default gen_random_uuid(), prospect_id uuid not null references prospects(id) on delete cascade,
  token text not null unique, answers jsonb not null, site jsonb, created_at timestamptz not null default now(), expires_at timestamptz not null default now() + interval '60 days'
);
create index on prospect_audits (prospect_id, created_at desc);
alter table prospect_audits enable row level security;
create policy agency_rows on prospect_audits to accelsmb_app using (app_role() = 'agency_admin') with check (app_role() = 'agency_admin');
grant select, insert, update on prospect_audits to accelsmb_app;

do $$ declare t text; begin
  foreach t in array array['site_visits','search_checks','baselines','organisations','organisation_touches','outreach_settings','outreach_campaigns','outreach_members','outreach_mails'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_rows on %I to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id))', t);
    execute format('grant select, insert, update on %I to accelsmb_app', t);
  end loop;
  -- How the business is doing is not for the person in the shop.
  foreach t in array array['site_visits','search_checks','baselines','organisations','organisation_touches','outreach_settings','outreach_campaigns','outreach_members','outreach_mails','reports','daily_briefs'] loop
    execute format('create policy not_for_shop_staff on %I as restrictive to accelsmb_app using (app_role() <> ''operator'') with check (app_role() <> ''operator'')', t);
  end loop;
end $$;
revoke update on search_checks, organisation_touches from accelsmb_app;
