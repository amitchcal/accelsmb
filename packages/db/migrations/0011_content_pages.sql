-- 0011 Articles and area pages on the client's website (ORG-07, ORG-08). Runs once, after 0010. Existing pieces are kept.
alter table content_items drop constraint content_items_kind_check, drop constraint content_items_channel_check;
alter table content_items
  add constraint content_items_kind_check check (kind in ('post','story','article','area')),
  add constraint content_items_channel_check check (channel in ('instagram','facebook','google','whatsapp_status','website')),
  add constraint content_page_channel check ((channel = 'website') = (kind in ('article','area'))),
  add column slug text not null default '' check (slug = '' or slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column description text not null default '', add column author text not null default '',
  add column area jsonb, -- {name, lat, lng, facts}: the place an area page is about
  add column live jsonb, -- what visitors see: a copy of the version that was approved, kept while a newer one waits
  add column live_at timestamptz, add column first_live_at timestamptz,
  add constraint content_page_address check (channel <> 'website' or slug <> ''),
  add constraint content_live_page check (live is null or (channel = 'website' and live_at is not null));
create unique index content_address on content_items (tenant_id, kind, slug) where slug <> '' and status <> 'cancelled';
create index on content_items (tenant_id) where live is not null;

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
  if tg_op = 'INSERT' then return new; end if;
  -- The title of a page is read by visitors; the title of a social post is only our own name for it.
  if (new.kind, new.channel, new.day, new.body, new.photo_id, new.slug, new.description, new.author, new.area, case when new.channel = 'website' then new.title end)
     is distinct from (old.kind, old.channel, old.day, old.body, old.photo_id, old.slug, old.description, old.author, old.area, case when old.channel = 'website' then old.title end) then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  new.updated_at := now();
  return new;
end $$;
