-- =====================================================================
-- Migration 005: every approved user can manage THEIR OWN signings.
-- A user is linked to a soldier by personal number (profiles.personal_number
-- = soldiers.personal_number). Commanders/admins keep full edit rights.
-- Safe to re-run.
-- =====================================================================

create or replace function public.my_soldier_id() returns uuid
language sql stable security definer set search_path = public as $$
  select s.id
    from public.soldiers s
    join public.profiles p on trim(p.personal_number) = trim(s.personal_number)
   where p.id = auth.uid()
     and p.status = 'approved'
     and trim(p.personal_number) <> ''
   limit 1
$$;
grant execute on function public.my_soldier_id() to authenticated;

-- Permissive policy, OR-ed with signings_write (can_edit).
drop policy if exists signings_self on public.signings;
create policy signings_self on public.signings for all
  using (public.is_approved() and soldier_id = public.my_soldier_id())
  with check (public.is_approved() and soldier_id = public.my_soldier_id());
