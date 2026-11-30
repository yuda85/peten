-- =====================================================================
-- Migration 002: admin is defined by email (app_settings.admin_email),
-- not by "first user to register". Safe to re-run.
-- After running, set the admin email (NOT committed to git):
--   insert into public.app_settings(key, value) values ('admin_email', 'you@example.com')
--   on conflict (key) do update set value = excluded.value;
-- =====================================================================

create table if not exists public.app_settings (
  key text primary key,
  value text not null
);
alter table public.app_settings enable row level security;
-- no policies: only security-definer functions / SQL editor can read it
revoke all on public.app_settings from anon, authenticated;

create or replace function public.admin_email() returns text
language sql stable security definer set search_path = public as $$
  select lower(value) from public.app_settings where key = 'admin_email'
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv public.invites%rowtype;
  tok uuid;
begin
  -- Configured admin email signs up without an invite and is approved as admin.
  if public.admin_email() is not null and lower(new.email) = public.admin_email() then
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

-- Login page: show "register admin" form until the configured admin exists.
create or replace function public.admin_registered() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles p
                 where p.role = 'admin' and p.status = 'approved'
                   and lower(p.email) = public.admin_email())
$$;
grant execute on function public.admin_registered() to anon, authenticated;

drop function if exists public.has_any_user();

-- Table privileges (in case 001 ran before grants were added)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.profiles, public.invites, public.soldiers, public.vehicles, public.shabtzaks,
  public.equipment_items, public.signings, public.platoon_equipment
  to authenticated;
revoke all on all tables in schema public from anon;
