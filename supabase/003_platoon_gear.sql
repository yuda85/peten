-- =====================================================================
-- Migration 003: ציוד מחלקתי – gear that a commander signs for on behalf
-- of the whole platoon. Safe to re-run.
-- =====================================================================

create table if not exists public.platoon_gear (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'כללי',
  quantity int not null default 1 check (quantity >= 0),
  serial text not null default '',
  signer_id uuid references public.soldiers(id) on delete set null,
  notes text not null default '',
  signed_at timestamptz not null default now(),
  sort int not null default 0
);

alter table public.platoon_gear enable row level security;

drop policy if exists platoon_gear_select on public.platoon_gear;
create policy platoon_gear_select on public.platoon_gear for select using (public.is_approved());
drop policy if exists platoon_gear_write on public.platoon_gear;
create policy platoon_gear_write on public.platoon_gear for all
  using (public.can_edit()) with check (public.can_edit());

grant select, insert, update, delete on public.platoon_gear to authenticated;
revoke all on public.platoon_gear from anon;
