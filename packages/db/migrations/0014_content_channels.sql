-- 0014 Publishing to connected pages, languages, search results and the reviewer (ORG-11 to ORG-15). Runs once, after 0013.
alter table content_items
  add column locale text not null default 'en' check (locale in ('en','hi','bn','hinglish')), -- the language of the words; fixed when the piece is planned
  add column idea_id uuid, -- pieces that came from one idea share it: other places, and other languages of one page
  add column checked jsonb, -- {name, by, at, key}: who read the words in their language; the key belongs to exactly those words
  add column link_target text not null default 'site' check (link_target in ('site','order','book')),
  add column week date, -- set on the weekly Google draft that the app prepares
  add column more_photos uuid[] not null default '{}' check (cardinality(more_photos) <= 9), -- the photos after the first, in order
  add column send_state text check (send_state in ('sending','sent','test','failed')), -- 'test' means tried here with nothing connected; nothing left this server
  add column send_error text not null default '', add column send_at timestamptz, add column remote_id text;
update content_items c set locale = t.default_locale, idea_id = c.id from tenants t where t.id = c.tenant_id;
alter table content_items alter column idea_id set default gen_random_uuid(), alter column idea_id set not null;
create unique index content_one_of_each on content_items (tenant_id, idea_id, channel, kind, locale) where status <> 'cancelled';
create unique index content_week on content_items (tenant_id, week) where week is not null;
create index on content_items (day) where status = 'approved' and send_state is null;

create or replace function content_guard() returns trigger language plpgsql as $$
begin
  -- The yes belongs to the client. The agency's own sign-in can never record one.
  if new.approved_at is not null and app_role() = 'agency_admin' and (tg_op = 'INSERT' or new.approved_at is distinct from old.approved_at) then
    raise exception 'the agency cannot approve content for a client' using errcode = '42501';
  end if;
  -- Nothing reaches the website without the approval that a published piece must have.
  if new.live is not null and new.status <> 'published' and (tg_op = 'INSERT' or new.live is distinct from old.live) then
    raise exception 'only an approved piece can go on the website' using errcode = '23514';
  end if;
  -- Nor does anything start on its way to a connected page without it.
  if new.send_state = 'sending' and (new.status <> 'approved' or new.approved_version is distinct from new.version) then
    raise exception 'only an approved piece can be sent' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then return new; end if;
  if (new.locale, new.idea_id) is distinct from (old.locale, old.idea_id) then raise exception 'the language of a piece is fixed' using errcode = '23514'; end if;
  -- The title of a page is read by visitors; the title of a social post is only our own name for it.
  if (new.kind, new.channel, new.day, new.body, new.photo_id, new.more_photos, new.link_target, new.slug, new.description, new.author, new.area, case when new.channel = 'website' then new.title end)
     is distinct from (old.kind, old.channel, old.day, old.body, old.photo_id, old.more_photos, old.link_target, old.slug, old.description, old.author, old.area, case when old.channel = 'website' then old.title end) then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- What is chosen once for a client's content.
create table content_settings (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  locales text[] not null default '{}' check (locales <@ array['en','hi','bn','hinglish']),
  auto_post boolean not null default false, -- approved posts go out by themselves on their day
  reviewer_id uuid references tenant_users(id) on delete set null, reviewer_title text not null default '', -- who answers for health content, and in what capacity
  search_read_on date, search_tried_at timestamptz, search_error text not null default '', -- the daily reading of Google Search
  updated_at timestamptz not null default now()
);
-- What Google Search showed, one row for each page and day. An empty word means the page's own total.
create table search_results (
  tenant_id uuid not null references tenants(id) on delete cascade, day date not null, page text not null, word text not null default '',
  clicks integer not null check (clicks >= 0), views integer not null check (views >= 0), position numeric(6,2) not null,
  practice boolean not null default false, -- made up to try the screen; never shown once Google is connected
  primary key (tenant_id, practice, day, page, word)
);
do $$ declare t text; begin
  foreach t in array array['content_settings','search_results'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_rows on %I to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id))', t);
    execute format('grant select, insert, update on %I to accelsmb_app', t);
  end loop;
end $$;
