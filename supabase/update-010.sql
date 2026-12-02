-- =====================================================================
-- GYMFUEL CLUB — one currency: bonus points ("баллы"). Credits are retired.
--
-- Earning
--   * Every portion handed out by scanning the member's QR earns points by
--     level: Bronze +1, Silver +2, Gold +3, Elite +4 (membership_levels.points_per_scan).
--   * Referral: inviter and friend both get points, but only after the friend
--     has PAID for an order and taken their first portion (so fake accounts
--     earn nothing).
--   * No more points per visit / first-visit bonus. Visits are still recorded
--     (history "where I've been"), at most once per venue per cooldown window.
--
-- Spending (next step, not in this migration): points buy a portion or extend
-- products. Economics are documented in README ("Points economics").
-- =====================================================================

-- Levels: points per portion -----------------------------------------------
alter table public.membership_levels
  add column if not exists points_per_scan int not null default 1 check (points_per_scan between 0 and 100);
grant select (points_per_scan) on public.membership_levels to anon, authenticated;
grant insert (points_per_scan), update (points_per_scan) on public.membership_levels to authenticated;

update public.membership_levels set points_per_scan = case code
  when 'bronze' then 1 when 'silver' then 2 when 'gold' then 3 when 'elite' then 4 else points_per_scan end;

update public.membership_levels l set perks = v.ru, perks_az = v.az, perks_en = v.en
from (values
  ('bronze', array['+1 балл за каждую порцию'],
             array['Hər porsiyaya +1 xal'],
             array['+1 point for every portion']),
  ('silver', array['+2 балла за каждую порцию', 'Предложения только для Silver'],
             array['Hər porsiyaya +2 xal', 'Yalnız Silver üçün təkliflər'],
             array['+2 points for every portion', 'Silver-only offers']),
  ('gold',   array['+3 балла за каждую порцию', 'Эксклюзивные награды', 'Ранний доступ к акциям'],
             array['Hər porsiyaya +3 xal', 'Eksklüziv mükafatlar', 'Aksiyalara erkən giriş'],
             array['+3 points for every portion', 'Exclusive rewards', 'Early access to campaigns']),
  ('elite',  array['+4 балла за каждую порцию', 'Награды только для Elite', 'Первый доступ ко всем новинкам'],
             array['Hər porsiyaya +4 xal', 'Yalnız Elite üçün mükafatlar', 'Bütün yeniliklərə ilk giriş'],
             array['+4 points for every portion', 'Elite-only rewards', 'First access to every drop'])
) as v(code, ru, az, en)
where l.code = v.code and l.perks[1] in (
  'Баллы за каждый визит в заведение-партнёр', '+10% баллов за каждый визит',
  '+25% баллов за каждый визит', '+50% баллов за каждый визит');

-- Referral: 50 points each (half a portion each at the planned 100-point price).
alter table public.platform_settings alter column referral_invitee_points set default 50;
update public.platform_settings set referral_inviter_points = 50, referral_invitee_points = 50
 where referral_inviter_points = 50 and referral_invitee_points = 25;

-- Visit history (no points of its own) + referral on first paid visit -------
create or replace function public.record_visit(p_user uuid, p_venue uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_last timestamptz;
  v_checkin_id uuid;
begin
  if not exists (select 1 from public.venues where id = p_venue) then return null; end if;

  perform pg_advisory_xact_lock(hashtextextended('visit:' || p_user::text || ':' || p_venue::text, 0));
  select max(created_at) into v_last from public.check_ins where user_id = p_user and venue_id = p_venue;
  if v_last is not null then
    if s.checkin_rule = 'calendar_day' then
      if (v_last at time zone s.timezone)::date = (now() at time zone s.timezone)::date then return null; end if;
    elsif v_last > now() - make_interval(hours => s.checkin_cooldown_hours) then
      return null;
    end if;
  end if;

  insert into public.check_ins (user_id, venue_id, points_earned)
  values (p_user, p_venue, 0) returning id into v_checkin_id;

  return v_checkin_id;
end $$;
revoke all on function public.record_visit(uuid, uuid) from public, anon, authenticated;


-- Referral bonus: completes on the friend's first portion taken after a PAID order.
create or replace function public.complete_referral(p_user uuid, p_checkin uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_ref public.referrals;
begin
  select * into v_ref from public.referrals where invitee_id = p_user and status = 'pending' for update;
  if not found then return; end if;
  if not exists (select 1 from public.orders where user_id = p_user and status = 'paid') then return; end if;
  update public.referrals
     set status = 'completed', completed_at = now(),
         inviter_points = s.referral_inviter_points, invitee_points = s.referral_invitee_points
   where id = v_ref.id;
  if s.referral_inviter_points > 0 then
    insert into public.points_transactions (user_id, amount, tx_type, description)
    values (v_ref.inviter_id, s.referral_inviter_points, 'referral', 'Referral bonus: friend completed first check-in');
    perform public.notify(v_ref.inviter_id, 'referral_bonus', 'Referral bonus activated',
      'Your friend completed their first check-in. +' || s.referral_inviter_points || ' points.', '/bonus');
  end if;
  if s.referral_invitee_points > 0 then
    insert into public.points_transactions (user_id, amount, tx_type, description, check_in_id)
    values (p_user, s.referral_invitee_points, 'referral', 'Welcome referral bonus', p_checkin);
    update public.check_ins set points_earned = points_earned + s.referral_invitee_points where id = p_checkin;
  end if;
end $$;
revoke all on function public.complete_referral(uuid, uuid) from public, anon, authenticated;

-- Points for every portion handed out -----------------------------------------
create or replace function public.visit_from_portion()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_pts int;
  v_checkin uuid;
  v_venue text;
begin
  if new.kind <> 'redeem' or new.venue_id is null then return new; end if;

  select coalesce(l.points_per_scan, 1) into v_pts
    from public.profiles p left join public.membership_levels l on l.code = p.level_code
   where p.id = new.user_id;
  v_pts := coalesce(v_pts, 1) * abs(new.amount);

  v_checkin := public.record_visit(new.user_id, new.venue_id);
  if v_checkin is null then
    select id into v_checkin from public.check_ins
     where user_id = new.user_id and venue_id = new.venue_id order by created_at desc limit 1;
  end if;

  if v_pts > 0 then
    select name into v_venue from public.venues where id = new.venue_id;
    insert into public.points_transactions (user_id, amount, tx_type, description, venue_id, check_in_id)
    values (new.user_id, v_pts, 'checkin', 'Portion at ' || coalesce(v_venue, 'venue'), new.venue_id, v_checkin);
    update public.check_ins set points_earned = points_earned + v_pts where id = v_checkin;
  end if;
  perform public.complete_referral(new.user_id, v_checkin);
  return new;
end $$;
revoke all on function public.visit_from_portion() from public, anon, authenticated;

drop trigger if exists trg_credit_visit on public.credit_transactions;
drop function if exists public.visit_from_credits();

-- Staff redemption: tell member and staff how many points the portion earned.
create or replace function public.staff_redeem_portion(
  p_token text, p_venue_id uuid, p_product_id uuid, p_request_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r record;
  v_balance int;
  v_name text;
  v_venue text;
  v_pts int;
begin
  if v_uid is null or not public.is_venue_staff(p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if exists (select 1 from public.portion_transactions where request_id = p_request_id) then
    return jsonb_build_object('ok', true, 'duplicate', true,
      'portions_left', (select b.portions from public.portion_transactions t
                        join public.product_balances b on b.user_id = t.user_id and b.product_id = t.product_id
                        where t.request_id = p_request_id));
  end if;
  if not public.check_rate_limit('staff_redeem', 30, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  select * into r from public.resolve_wallet_token(p_token);
  if not found then return jsonb_build_object('ok', false, 'code', 'INVALID'); end if;
  if r.expired then return jsonb_build_object('ok', false, 'code', 'QR_EXPIRED'); end if;
  if (select status from public.profiles where id = r.user_id) <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED');
  end if;
  if not public.product_available_at(p_product_id, p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'NOT_AVAILABLE_HERE');
  end if;

  select portions into v_balance from public.product_balances
   where user_id = r.user_id and product_id = p_product_id for update;
  if coalesce(v_balance, 0) < 1 then
    return jsonb_build_object('ok', false, 'code', 'NO_PORTIONS');
  end if;

  insert into public.portion_transactions (user_id, product_id, amount, kind, venue_id, staff_id, request_id)
  values (r.user_id, p_product_id, -1, 'redeem', p_venue_id, v_uid, p_request_id);

  select coalesce(sum(amount), 0) into v_pts from public.points_transactions
   where user_id = r.user_id and tx_type = 'checkin' and venue_id = p_venue_id and created_at = now();

  select name into v_name from public.products where id = p_product_id;
  select name into v_venue from public.venues where id = p_venue_id;
  perform public.notify(r.user_id, 'portion_redeemed', 'Portion redeemed: ' || v_name,
    'Enjoy! ' || (v_balance - 1) || ' portions left. Redeemed at ' || v_venue || '.'
      || case when v_pts > 0 then ' +' || v_pts || ' points.' else '' end, '/wallet', p_product_id);
  return jsonb_build_object('ok', true, 'product', v_name, 'portions_left', v_balance - 1, 'points', v_pts);
end $$;

-- Credits are retired ----------------------------------------------------------
create or replace function public.purchase_credits(p_package_id uuid, p_request_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object('ok', false, 'code', 'CREDITS_DISABLED');
$$;
create or replace function public.staff_charge_credits(
  p_token text, p_venue_id uuid, p_amount int, p_note text, p_request_id uuid
) returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object('ok', false, 'code', 'CREDITS_DISABLED');
$$;
create or replace function public.admin_grant_credits(p_user uuid, p_amount int, p_note text)
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object('ok', false, 'code', 'CREDITS_DISABLED');
$$;
update public.credit_packages set is_active = false where is_active;
update public.venue_items set is_active = false where is_active;
