-- =====================================================================
-- Migration 004: basic kit fixes. Safe to re-run.
--  * "אפוד קרמי + לוחות" -> "פלטות" (no ceramic vest, plates only).
--    Renamed in place so existing signings are kept.
--  * add "מדים טקטיים" as basic kit.
-- =====================================================================

update public.equipment_items
   set name = 'פלטות', required_qty = 2
 where name = 'אפוד קרמי + לוחות'
   and not exists (select 1 from public.equipment_items where name = 'פלטות');

insert into public.equipment_items(name, category, is_basic, required_qty, sort)
select 'מדים טקטיים', 'אישי', true, 1, 29
where not exists (select 1 from public.equipment_items where name = 'מדים טקטיים');
