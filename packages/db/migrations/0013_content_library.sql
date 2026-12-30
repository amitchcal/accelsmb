-- 0013 Photos that the client shares, each with the client's permission, and the weekly request for them (ORG-10). Runs once, after 0012.
alter table content_photos
  add column label_kind text check (label_kind in ('item','outlet','area','other')), -- empty for a photo that the agency put on one piece
  add column label text not null default '', add column has_people boolean not null default false,
  add column shared_by uuid references tenant_users(id) on delete set null, add column agreed_at timestamptz, add column removed_at timestamptz,
  add constraint content_photo_permission check (label_kind is null or agreed_at is not null);
create index on content_photos (tenant_id, created_at) where label_kind is not null and removed_at is null;
create table content_photo_asks (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade,
  week date not null, wanted jsonb not null, created_at timestamptz not null default now(), unique (tenant_id, week)
);
alter table content_photo_asks enable row level security;
create policy tenant_rows on content_photo_asks to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id));
grant select, insert, update on content_photo_asks to accelsmb_app;
