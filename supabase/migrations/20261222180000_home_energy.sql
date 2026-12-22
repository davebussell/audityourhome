-- =============================================================================
-- My Home energy: bills, hourly summary, house map, and a spending record for
-- each upgrade (carried over from JobsiteAudit's room records, 2026-12-22).
-- Run after 20261012120000_accounts.sql. Safe to re-run.
--
-- Usage files are read in the browser and never uploaded: usage_profiles holds
-- monthly and hour-of-day sums only.
-- Admins do NOT read these tables, even for people who asked to be matched.
-- =============================================================================

alter table public.homes add column if not exists area_sqft integer check (area_sqft is null or area_sqft between 200 and 20000);
alter table public.homes add column if not exists occupants smallint check (occupants is null or occupants between 1 and 20);

create table if not exists public.bills (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  home_id     uuid not null,
  fuel        text not null check (fuel in ('electricity','gas','oil','propane')),
  start_on    date not null,
  end_on      date not null,
  usage       numeric(12,1) not null check (usage >= 0 and usage < 1000000),
  cost        numeric(10,2) check (cost is null or (cost >= 0 and cost < 100000)),
  source      text not null default 'typed' check (source in ('typed','file')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (end_on > start_on and end_on - start_on <= 100),
  unique (home_id, fuel, start_on),
  foreign key (home_id, user_id) references public.homes (id, user_id) on delete cascade
);
create index if not exists bills_user_idx on public.bills (user_id);

create table if not exists public.usage_profiles (
  home_id     uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data        jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 32768),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (home_id, user_id) references public.homes (id, user_id) on delete cascade
);
create index if not exists usage_profiles_user_idx on public.usage_profiles (user_id);

create table if not exists public.rooms (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  home_id     uuid not null,
  name        text not null check (char_length(name) between 1 and 60),
  kind        text not null default 'other' check (kind in ('living','kitchen','dining','bedroom','bathroom','office','hall','laundry','utility','garage','storage','other')),
  level       smallint not null default 0 check (level between -1 and 3),
  x           numeric(5,1) not null default 0 check (x between 0 and 200),
  y           numeric(5,1) not null default 0 check (y between 0 and 200),
  w           numeric(5,1) not null check (w between 2 and 100),
  d           numeric(5,1) not null check (d between 2 and 100),
  issues      text[] not null default '{}' check (issues <@ array['cold','hot','drafty','damp','mould','condensation','noisy','stuffy']::text[]),
  windows     smallint check (windows is null or windows between 0 and 40),
  notes       text check (char_length(notes) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (home_id, user_id) references public.homes (id, user_id) on delete cascade
);
create index if not exists rooms_user_idx on public.rooms (user_id);
create index if not exists rooms_home_idx on public.rooms (home_id);

-- What an upgrade really cost and what came back
alter table public.needs drop constraint if exists needs_id_user_key;
alter table public.needs add constraint needs_id_user_key unique (id, user_id);
create table if not exists public.need_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  need_id     uuid not null,
  kind        text not null check (kind in ('quote','cost','rebate','note')),
  amount      numeric(10,2) check (amount is null or (amount >= 0 and amount < 10000000)),
  company     text check (char_length(company) <= 120),
  on_date     date not null default current_date,
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (kind = 'note' or amount is not null),
  foreign key (need_id, user_id) references public.needs (id, user_id) on delete cascade
);
create index if not exists need_entries_user_idx on public.need_entries (user_id);
create index if not exists need_entries_need_idx on public.need_entries (need_id);

-- Room for real use, not for abuse: a cap on rows for each person
create or replace function private.cap_rows()
returns trigger language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into n using new.user_id;
  if n >= tg_argv[0]::bigint then
    raise exception 'That is the most this account can hold. Delete some first.' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke execute on function private.cap_rows() from public;

do $$
declare t text; cap int;
begin
  for t, cap in values ('bills', 1500), ('usage_profiles', 10), ('rooms', 200), ('need_entries', 1000) loop
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()', t);
    execute format('drop trigger if exists cap_rows on public.%I', t);
    execute format('create trigger cap_rows before insert on public.%I for each row execute function private.cap_rows(%L)', t, cap);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "%1$s: owner" on public.%1$I', t);
    execute format($p$create policy "%1$s: owner" on public.%1$I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
  end loop;
end
$$;
