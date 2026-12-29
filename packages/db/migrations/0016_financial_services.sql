-- 0016 Financial services (FIN-01 to FIN-05): what customers and their families hold, the dates that matter, and applications in progress. Runs once.
-- Values, returns and full account numbers are not kept: only the last characters of a number, to tell two policies apart.
create table holdings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade, lead_id uuid not null,
  member text not null default '', category text not null check (category in ('investments','insurance','loans')), product text not null, provider text not null default '',
  number_ending text not null default '' check (length(number_ending) <= 4), amount_paise bigint not null default 0 check (amount_paise >= 0),
  -- first_due_on stays, so that a date on the 31st does not slide to the 28th.
  due_kind text check (due_kind in ('renewal','sip','maturity','emi')), first_due_on date, due_on date, every_months int not null default 0 check (every_months in (0,1,3,6,12)),
  status text not null default 'active' check (status in ('active','closed')), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (due_on is null or (due_kind is not null and first_due_on is not null)),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on holdings (tenant_id, due_on) where status = 'active' and due_on is not null;
create index on holdings (lead_id);
create table applications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade, lead_id uuid not null,
  member text not null default '', category text not null check (category in ('investments','insurance','loans')), product text not null, provider text not null default '',
  stage text not null default 'papers' check (stage in ('papers','submitted','review','approved','completed','declined')), papers jsonb not null default '[]', note text not null default '',
  created_at timestamptz not null default now(), moved_at timestamptz not null default now(),
  foreign key (tenant_id, lead_id) references leads_crm(tenant_id, id) on delete cascade
);
create index on applications (tenant_id, moved_at desc);
do $$ declare t text; begin
  foreach t in array array['holdings','applications'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_rows on %I to accelsmb_app using (app_can(tenant_id)) with check (app_can(tenant_id))', t);
    execute format('grant select, insert, update on %I to accelsmb_app', t);
  end loop;
end $$;
-- What a family owns or owes is not for the person at the front desk. Applications are: that person collects the papers.
create policy not_for_shop_staff on holdings as restrictive to accelsmb_app using (app_role() <> 'operator') with check (app_role() <> 'operator');
