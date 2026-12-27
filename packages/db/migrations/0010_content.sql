-- 0010 Organic content: the calendar, drafts, the client's approval and what was posted (ORG-03 to ORG-06).
-- Runs once, after 0009 or whichever earlier number was last. It only adds tables; nothing that exists is changed.

-- A picture is never changed in place. A new one gets a new row, so an approval always belongs to the picture that was seen.
create table content_photos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  alt text not null default '', width integer not null, height integer not null,
  bytes bytea not null check (octet_length(bytes) <= 2000000), -- JPEG, the kind every social app takes
  created_at timestamptz not null default now(),
  unique (tenant_id, id)
);
create table content_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  title text not null, kind text not null check (kind in ('post','story')),
  channel text not null check (channel in ('instagram','facebook','google','whatsapp_status')),
  day date not null, -- the day in India on which it should go out
  notes text not null default '', body text not null default '', photo_id uuid,
  status text not null default 'idea' check (status in ('idea','draft','waiting','approved','published','failed','declined','cancelled')),
  version integer not null default 1, -- goes up by itself whenever something the client sees changes
  opened jsonb not null default '{}', -- which version each person has opened, by user id
  decision_note text not null default '', approved_version integer, approved_at timestamptz,
  approved_by uuid references tenant_users(id) on delete set null,
  posted_at timestamptz, posted_url text not null default '',
  created_by uuid references tenant_users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, photo_id) references content_photos(tenant_id, id),
  -- Nothing counts as approved or published unless a person approved exactly this version of it.
  constraint content_needs_approval check (status not in ('approved','published') or (approved_at is not null and approved_version is not null and approved_version = version)),
  constraint content_posted_when check (status <> 'published' or posted_at is not null)
);
create index on content_items (tenant_id, day);
create index on content_items (day) where status in ('idea','draft','waiting','approved','failed');

create function content_guard() returns trigger language plpgsql as $$
begin
  -- The yes belongs to the client. The agency's own sign-in can never record one.
  if new.approved_at is not null and app_role() = 'agency_admin' and (tg_op = 'INSERT' or new.approved_at is distinct from old.approved_at) then
    raise exception 'the agency cannot approve content for a client' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then return new; end if;
  if (new.kind, new.channel, new.day, new.body, new.photo_id) is distinct from (old.kind, old.channel, old.day, old.body, old.photo_id) then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger content_guard before insert or update on content_items for each row execute function content_guard();

do $$ declare t text; begin
  foreach t in array array['content_items','content_photos'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_rows on %I to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id))', t);
    execute format('grant select, insert, update on %I to accelsmb_app', t);
  end loop;
end $$;
