-- =====================================================================
-- Peten (פת"ן) – Supabase schema
-- Run once in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Users / profiles
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  personal_number text not null default '',
  role text not null default 'soldier' check (role in ('admin','commander','soldier')),
  status text not null default 'pending' check (status in ('pending','approved','blocked')),
  created_at timestamptz not null default now()
);

create table if not exists public.invites (
  token uuid primary key default gen_random_uuid(),
  role text not null default 'soldier' check (role in ('admin','commander','soldier')),
  note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz
);

-- Helper functions (security definer so RLS policies can call them without recursion)
create or replace function public.my_profile_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and status = 'approved'
$$;

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and status = 'approved')
$$;

create or replace function public.can_edit() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_profile_role() in ('admin','commander'), false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_profile_role() = 'admin', false)
$$;

-- New auth user -> profile.
-- First user ever becomes approved admin. Everyone else MUST sign up with a
-- valid, unused, unexpired invite token (passed in user metadata as "invite"),
-- otherwise the sign-up is rejected.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv public.invites%rowtype;
  tok uuid;
begin
  if not exists (select 1 from public.profiles) then
    insert into public.profiles(id, email, full_name, personal_number, role, status)
    values (new.id, new.email,
            coalesce(new.raw_user_meta_data->>'full_name',''),
            coalesce(new.raw_user_meta_data->>'personal_number',''),
            'admin', 'approved');
    return new;
  end if;

  begin
    tok := (new.raw_user_meta_data->>'invite')::uuid;
  exception when others then
    tok := null;
  end;

  select * into inv from public.invites
   where token = tok and used_by is null and expires_at > now()
   for update;

  if not found then
    raise exception 'INVALID_INVITE';
  end if;

  update public.invites set used_by = new.id, used_at = now() where token = inv.token;

  insert into public.profiles(id, email, full_name, personal_number, role, status)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name',''),
          coalesce(new.raw_user_meta_data->>'personal_number',''),
          inv.role, 'pending');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Public check used by the join page before sign-up (no data leak: returns bool only)
create or replace function public.invite_is_valid(p_token uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.invites
                 where token = p_token and used_by is null and expires_at > now())
$$;
grant execute on function public.invite_is_valid(uuid) to anon, authenticated;

-- Lets the login page show "create first admin" on a fresh install (returns bool only)
create or replace function public.has_any_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles)
$$;
grant execute on function public.has_any_user() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Domain tables
-- ---------------------------------------------------------------------
create table if not exists public.soldiers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  personal_number text not null unique,
  phone text not null default '',
  position text not null default '',      -- תפקיד במחלקה
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Vehicle templates (default roles per vehicle)
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plate text not null default '',
  slots text[] not null default array['מפקד','נהג','קשר','לוחם','לוחם'],
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- A saved שבצ"ק. "data" is a snapshot:
-- { "vehicles": [ { "id": "...", "name": "...", "plate": "...",
--                   "slots": [ { "role": "נהג", "soldierId": "uuid|null" } ] } ] }
create table if not exists public.shabtzaks (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  date date not null default current_date,
  notes text not null default '',
  data jsonb not null default '{"vehicles":[]}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Equipment catalog (personal equipment). is_basic = part of basic kit every soldier needs.
create table if not exists public.equipment_items (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null default 'כללי',
  is_basic boolean not null default true,
  required_qty int not null default 1,
  sort int not null default 0
);

-- What each soldier is signed on
create table if not exists public.signings (
  id uuid primary key default gen_random_uuid(),
  soldier_id uuid not null references public.soldiers(id) on delete cascade,
  item_id uuid not null references public.equipment_items(id) on delete cascade,
  quantity int not null default 1,
  serial text not null default '',
  notes text not null default '',
  signed_at timestamptz not null default now(),
  unique (soldier_id, item_id)
);

-- "צהוב בעיניים" – platoon-level equipment
create table if not exists public.platoon_equipment (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'כללי',
  serial text not null default '',
  quantity int not null default 1,
  status text not null default 'ok' check (status in ('ok','missing','faulty')),
  holder text not null default '',       -- אצל מי / איפה
  notes text not null default '',
  checked_at timestamptz,
  updated_at timestamptz not null default now(),
  sort int not null default 0
);

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.invites           enable row level security;
alter table public.soldiers          enable row level security;
alter table public.vehicles          enable row level security;
alter table public.shabtzaks         enable row level security;
alter table public.equipment_items   enable row level security;
alter table public.signings          enable row level security;
alter table public.platoon_equipment enable row level security;

-- profiles: see yourself always; approved users see everyone; only admin updates/deletes
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_approved());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles for delete
  using (public.is_admin() and id <> auth.uid());

-- invites: admin only
drop policy if exists invites_all on public.invites;
create policy invites_all on public.invites for all
  using (public.is_admin()) with check (public.is_admin());

-- domain tables: approved read, admin/commander write
do $$
declare t text;
begin
  foreach t in array array['soldiers','vehicles','shabtzaks','equipment_items','signings','platoon_equipment']
  loop
    execute format('drop policy if exists %I_select on public.%I', t, t);
    execute format('create policy %I_select on public.%I for select using (public.is_approved())', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('create policy %I_write on public.%I for all using (public.can_edit()) with check (public.can_edit())', t, t);
  end loop;
end $$;

-- Table privileges (RLS above still filters rows). Anonymous users get nothing.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------
-- Seed data (only inserted when tables are empty)
-- ---------------------------------------------------------------------
insert into public.equipment_items(name, category, is_basic, required_qty, sort)
select * from (values
  ('נשק אישי',            'נשק',   true, 1, 1),
  ('מחסניות',             'נשק',   true, 7, 2),
  ('רצועת נשק',           'נשק',   true, 1, 3),
  ('כוונת',               'נשק',   true, 1, 4),
  ('פנס נשק',             'נשק',   true, 1, 5),
  ('קסדה',                'מיגון', true, 1, 10),
  ('פלטות',               'מיגון', true, 2, 11),
  ('ווסט / מארג',         'מיגון', true, 1, 12),
  ('משקפי מגן',           'מיגון', true, 1, 13),
  ('אטמי אוזניים',        'מיגון', true, 1, 14),
  ('חוסם עורקים',         'רפואה', true, 1, 20),
  ('תחבושת אישית',        'רפואה', true, 2, 21),
  ('מדים טקטיים',         'אישי',  true, 1, 29),
  ('מימייה / קמלבק',      'אישי',  true, 1, 30),
  ('שק שינה',             'אישי',  true, 1, 31),
  ('מזרון שטח',           'אישי',  true, 1, 32),
  ('כפפות',               'אישי',  true, 1, 33),
  ('ברכיות',              'אישי',  true, 1, 34),
  ('דובון / מעיל',        'אישי',  true, 1, 35),
  ('פנס ראש',             'אישי',  true, 1, 36)
) as v(name, category, is_basic, required_qty, sort)
where not exists (select 1 from public.equipment_items);

insert into public.platoon_equipment(name, category, quantity, sort)
select * from (values
  ('אמרל"ם',          'אופטיקה', 1, 1),
  ('משקפת',           'אופטיקה', 1, 2),
  ('מכשיר קשר',       'קשר',     1, 10),
  ('סוללות לקשר',     'קשר',     1, 11),
  ('ערכת חובש',       'רפואה',   1, 20),
  ('אלונקה',          'רפואה',   1, 21),
  ('מטול',            'נשק',     1, 30)
) as v(name, category, quantity, sort)
where not exists (select 1 from public.platoon_equipment);

insert into public.vehicles(name, sort)
select * from (values ('רכב 1', 1), ('רכב 2', 2), ('רכב 3', 3)) as v(name, sort)
where not exists (select 1 from public.vehicles);
