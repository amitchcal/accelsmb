-- 0002 Engagement: website, chatbot, inbox, CRM, voice, follow-ups, reviews and the daily brief (Sprint 2).
-- Runs once, after 0001. Existing rows are kept; new columns are empty or have a safe default.
alter table tenants add column voice_agent_id text unique, add column voice_number text unique;
alter table tenant_users add column gets_brief boolean not null default false;
update tenant_users u set gets_brief = true where role = 'operator'
  and id = (select id from tenant_users o where o.tenant_id = u.tenant_id and o.role = 'operator' order by created_at, id limit 1);

alter table leads_crm add column notes text not null default '',
  add column locale text check (locale in ('en','hi','bn','hinglish')),
  -- When the person agreed to WhatsApp messages: by writing to the business there, or by ticking the box on the website.
  add column whatsapp_consent_at timestamptz,
  add constraint leads_crm_tenant_row unique (tenant_id, id);
create index on leads_crm (tenant_id, last_interaction_at desc);

-- Which engine produced the vector. Vectors from different engines cannot be compared.
alter table knowledge_chunks add column model text not null default '';

create table faqs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  question text not null, answer text not null, position integer not null default 0,
  created_at timestamptz not null default now()
);
create index on faqs (tenant_id, position);

-- Pictures, already converted to WebP.
create table media (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  kind text not null check (kind in ('hero','gallery')), alt text not null default '',
  width integer not null, height integer not null, bytes bytea not null check (octet_length(bytes) <= 1500000),
  created_at timestamptz not null default now()
);
create index on media (tenant_id, kind, created_at);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid,
  channel text not null check (channel in ('whatsapp','web')),
  external_id text not null, -- WhatsApp: the customer's phone. Web: a hash of the visitor's secret token.
  mode text not null default 'ai' check (mode in ('ai','human')),
  needs_human boolean not null default false, summary text not null default '',
  assigned_to uuid references tenant_users(id) on delete set null,
  unread integer not null default 0,
  reply_due_at timestamptz, -- set while a customer message still waits for the AI
  last_customer_at timestamptz, last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (tenant_id, id), unique (tenant_id, channel, external_id),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete set null (lead_id)
);
create index on conversations (tenant_id, last_message_at desc);
create index on conversations (tenant_id, lead_id);
create index on conversations (reply_due_at) where reply_due_at is not null;

create table messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  conversation_id uuid not null,
  author text not null check (author in ('customer','ai','staff','system')),
  kind text not null default 'text' check (kind in ('text','audio','template','other')),
  body text not null default '', template jsonb, media_id text, provider_id text,
  -- 'test' means recorded here but never sent, because WhatsApp is not connected.
  status text not null check (status in ('received','queued','sending','sent','delivered','read','failed','test')),
  error text, created_at timestamptz not null default clock_timestamp(),
  foreign key (tenant_id, conversation_id) references conversations(tenant_id, id) on delete cascade
);
create index on messages (tenant_id, conversation_id, created_at);
create unique index on messages (tenant_id, provider_id) where provider_id is not null;
create index on messages (created_at) where status in ('queued','sending');

create table calls (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid, provider text not null, provider_call_id text not null,
  direction text not null check (direction in ('inbound','outbound')),
  phone text, outcome text not null check (outcome in ('answered','missed')),
  summary text not null default '', transcript text not null default '', duration_seconds integer not null default 0,
  recovered boolean not null default false, -- a WhatsApp message was queued for a missed call
  created_at timestamptz not null default now(),
  unique (provider, provider_call_id),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete set null (lead_id)
);
create index on calls (tenant_id, created_at desc);

create table followups (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid not null, step integer not null check (step in (1,2,3)),
  due_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','sent','cancelled')),
  reason text, created_at timestamptz not null default now(),
  unique (lead_id, step), -- a person gets each of the three messages at most once
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on followups (due_at) where status = 'scheduled';
create index on followups (tenant_id);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  lead_id uuid, token text not null unique,
  status text not null default 'scheduled' check (status in ('scheduled','requested','rated','cancelled')),
  due_at timestamptz not null default now(),
  rating integer check (rating between 1 and 5), comment text not null default '',
  ticket text check (ticket in ('open','closed')), -- 1 to 3 stars opens a private ticket
  rated_at timestamptz, created_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete set null (lead_id)
);
create index on reviews (tenant_id, created_at desc);
create index on reviews (due_at) where status = 'scheduled';

create table daily_briefs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  day date not null, data jsonb not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, day)
);

create table site_audits (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  result jsonb not null, created_at timestamptz not null default now()
);
create index on site_audits (tenant_id, created_at desc);

-- A client sees and changes only its own rows; the agency sees all.
do $$ declare t text; begin
  foreach t in array array['faqs','media','conversations','messages','calls','followups','reviews','daily_briefs','site_audits'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_rows on %I to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id))', t);
    execute format('grant select, insert, update, delete on %I to accelsmb_app', t);
  end loop;
end $$;
-- What was said, and what was reported, may not be erased or rewritten through the app.
revoke delete on messages, calls, reviews, daily_briefs from accelsmb_app;
revoke update on daily_briefs, site_audits from accelsmb_app;
