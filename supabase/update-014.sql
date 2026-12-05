-- =====================================================================
-- Venue accounts are scan-only: venue info, trainers, menu items and
-- promotions are changed by the club administrator only.
-- =====================================================================
-- Venue accounts are scan-only at every venue. Venue info, supplements, trainers,
-- menu items and promotions are managed by the club administrator only.

-- 1. No "manager" privileges any more: one function closes every manager path
--    (trainers_write, staff_update_venue, staff_save/delete_venue_item).
create or replace function public.is_venue_manager(p_venue_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_super_admin();
$$;

-- 2. Promotions on/off: administrator only.
create or replace function public.staff_set_reward_active(p_reward_id uuid, p_active boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  update public.rewards set is_active = p_active where id = p_reward_id;
  return jsonb_build_object('ok', true);
end $$;

-- 3. Trainer photos: administrator only (covered by "media admin write").
drop policy if exists "media trainers manager write" on storage.objects;

-- 4. Every venue account is a plain staff account.
update public.venue_staff set staff_role = 'staff', can_edit_promotions = false
 where staff_role <> 'staff' or can_edit_promotions;
alter table public.venue_staff drop constraint if exists venue_staff_scan_only;
alter table public.venue_staff add constraint venue_staff_scan_only
  check (staff_role = 'staff' and not can_edit_promotions);
