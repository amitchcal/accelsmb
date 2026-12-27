-- 0012 What each article, area page and post brought (ORG-09). Runs once, after 0011. Existing people keep the source they have.
alter table leads_crm drop constraint leads_crm_medium_check;
alter table leads_crm add constraint leads_crm_medium_check check (medium in ('maps','ads','qr','cold','referral','social','website','search','phone','walkin','other')),
  add column first_piece_id uuid, -- the page or post that brought this person first; never rewritten
  add foreign key (tenant_id, first_piece_id) references content_items(tenant_id, id);
create index on leads_crm (tenant_id, first_piece_id) where first_piece_id is not null;
alter table source_links add column content_id uuid, add foreign key (tenant_id, content_id) references content_items(tenant_id, id);
create unique index source_links_content on source_links (content_id) where content_id is not null;

-- How often a page was read or a post's link was opened, by day in India. No visitor is recorded.
create table content_visits (
  tenant_id uuid not null references tenants(id) on delete cascade, content_id uuid not null, day date not null,
  visits integer not null default 0 check (visits >= 0),
  primary key (tenant_id, content_id, day),
  foreign key (tenant_id, content_id) references content_items(tenant_id, id) on delete cascade
);
alter table content_visits enable row level security;
create policy tenant_rows on content_visits to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id));
grant select, insert, update on content_visits to accelsmb_app;
