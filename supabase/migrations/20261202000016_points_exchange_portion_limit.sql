-- =====================================================================
-- 1) Portion limit: portions from a purchased jar at most N times per H hours
--    per product (default 2 per 5h).
-- 2) Members can exchange points for a portion (default 100 points = 1 portion).
--    Points portions are kept as product_balances.bonus_portions and are NOT
--    time-limited; they earn no points themselves.
-- =====================================================================
alter table public.platform_settings
  add column if not exists points_per_portion int not null default 100 check (points_per_portion between 10 and 100000),
  add column if not exists portion_limit_count int not null default 2 check (portion_limit_count between 0 and 50),
  add column if not exists portion_limit_hours int not null default 5 check (portion_limit_hours between 1 and 168);

alter table public.product_balances
  add column if not exists bonus_portions int not null default 0 check (bonus_portions >= 0);
alter table public.portion_transactions
  add column if not exists from_points boolean not null default false;

alter table public.portion_transactions drop constraint if exists portion_transactions_kind_check;
alter table public.portion_transactions add constraint portion_transactions_kind_check
  check (kind in ('purchase', 'redeem', 'admin', 'refund', 'points'));

-- When may this member take this product again? null = right now.
create or replace function public.portion_next_at(p_user uuid, p_product uuid)
returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_times timestamptz[];
begin
  if s.portion_limit_count = 0 then return null; end if;
  select array_agg(created_at order by created_at desc) into v_times
    from (select created_at from public.portion_transactions
           where user_id = p_user and product_id = p_product and kind = 'redeem' and not from_points
             and created_at > now() - make_interval(hours => s.portion_limit_hours)
           order by created_at desc limit s.portion_limit_count) x;
  if coalesce(array_length(v_times, 1), 0) < s.portion_limit_count then return null; end if;
  -- The oldest of the last N portions leaves the window first.
  return v_times[s.portion_limit_count] + make_interval(hours => s.portion_limit_hours);
end $$;
revoke all on function public.portion_next_at(uuid, uuid) from public, anon, authenticated;

create or replace function public.staff_lookup_customer(p_token text, p_venue_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r record;
  prof public.profiles;
begin
  if v_uid is null or not public.is_venue_staff(p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if not public.check_rate_limit('staff_lookup', 60, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  select * into r from public.resolve_wallet_token(p_token);
  if not found then
    perform public.log_security_event('invalid_wallet_qr', 'low', p_venue_id,
      jsonb_build_object('code_prefix', left(coalesce(p_token, ''), 6)));
    return jsonb_build_object('ok', true, 'status', 'INVALID');
  end if;
  select * into prof from public.profiles where id = r.user_id;
  if r.expired then
    return jsonb_build_object('ok', true, 'status', 'QR_EXPIRED', 'customer_first_name', prof.first_name);
  end if;
  if prof.status <> 'active' then
    return jsonb_build_object('ok', true, 'status', 'SUSPENDED', 'customer_first_name', prof.first_name);
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', 'VALID',
    'token', (select token from public.wallet_tokens where user_id = r.user_id),
    'customer_first_name', prof.first_name,
    'customer_last_initial', left(prof.last_name, 1),
    'avatar_url', prof.avatar_url,
    'credits_balance', prof.credits_balance,
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_id', p.id, 'name', p.name, 'image_url', p.image_url,
        'portions', coalesce(b.portions, 0),
        'available_here', public.product_available_at(p.id, p_venue_id),
        'bonus_portions', least(coalesce(b.bonus_portions, 0), coalesce(b.portions, 0)),
        'next_at', public.portion_next_at(r.user_id, p.id)
      ) order by public.product_available_at(p.id, p_venue_id) desc, p.sort_order, p.name)
      from public.products p
      left join public.product_balances b on b.product_id = p.id and b.user_id = r.user_id
      where p.is_active and coalesce(b.portions, 0) > 0
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'price_credits', i.price_credits)
                       order by i.sort_order, i.name)
      from public.venue_items i where i.venue_id = p_venue_id and i.is_active
    ), '[]'::jsonb)
  );
end $$;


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
  v_next timestamptz;
  v_bonus int;
  v_from_points boolean := false;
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

  select portions, least(bonus_portions, portions) into v_balance, v_bonus from public.product_balances
   where user_id = r.user_id and product_id = p_product_id for update;
  if coalesce(v_balance, 0) < 1 then
    return jsonb_build_object('ok', false, 'code', 'NO_PORTIONS');
  end if;
  -- Jar portions first (time-limited); points portions when the jar is empty or the limit is hit.
  v_next := public.portion_next_at(r.user_id, p_product_id);
  if v_balance - v_bonus < 1 or v_next is not null then
    if v_bonus < 1 then
      return jsonb_build_object('ok', false, 'code', 'PORTION_LIMIT', 'next_at', v_next);
    end if;
    v_from_points := true;
  end if;

  insert into public.portion_transactions (user_id, product_id, amount, kind, venue_id, staff_id, request_id, from_points)
  values (r.user_id, p_product_id, -1, 'redeem', p_venue_id, v_uid, p_request_id, v_from_points);
  if v_from_points then
    update public.product_balances set bonus_portions = least(bonus_portions, portions + 1) - 1
     where user_id = r.user_id and product_id = p_product_id;
  end if;

  select coalesce(sum(amount), 0) into v_pts from public.points_transactions
   where user_id = r.user_id and tx_type = 'checkin' and venue_id = p_venue_id and created_at = now();

  select name into v_name from public.products where id = p_product_id;
  select name into v_venue from public.venues where id = p_venue_id;
  perform public.notify(r.user_id, 'portion_redeemed', 'Portion redeemed: ' || v_name,
    'Enjoy! ' || (v_balance - 1) || ' portions left. Redeemed at ' || v_venue || '.'
      || case when v_pts > 0 then ' +' || v_pts || ' points.' else '' end, '/wallet', p_product_id);
  return jsonb_build_object('ok', true, 'product', v_name, 'portions_left', v_balance - 1, 'points', v_pts,
    'from_points', v_from_points, 'next_at', public.portion_next_at(r.user_id, p_product_id));
end $$;


-- Points portions are free for the member, so they earn no points back.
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
  v_pts := case when new.from_points then 0 else coalesce(v_pts, 1) * abs(new.amount) end;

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

-- Member: spend points on +1 portion of a product.
create or replace function public.exchange_points_for_portion(p_product_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_uid uuid := auth.uid();
  v_balance int;
  v_name text;
  v_portions int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if exists (select 1 from public.portion_transactions where request_id = p_request_id) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if not public.check_rate_limit('points_exchange', 10, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  if (select status from public.profiles where id = v_uid) <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED');
  end if;
  select name into v_name from public.products where id = p_product_id and is_active;
  if v_name is null then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;

  select points_balance into v_balance from public.profiles where id = v_uid for update;
  if v_balance < s.points_per_portion then
    return jsonb_build_object('ok', false, 'code', 'NOT_ENOUGH_POINTS', 'need', s.points_per_portion - v_balance);
  end if;

  insert into public.points_transactions (user_id, amount, tx_type, description, created_by)
  values (v_uid, -s.points_per_portion, 'reward_claim', 'Exchanged for 1 portion: ' || v_name, v_uid);
  insert into public.portion_transactions (user_id, product_id, amount, kind, request_id, note, from_points)
  values (v_uid, p_product_id, 1, 'points', p_request_id, s.points_per_portion || ' points', true);
  update public.product_balances set bonus_portions = bonus_portions + 1 where user_id = v_uid and product_id = p_product_id;

  select portions into v_portions from public.product_balances where user_id = v_uid and product_id = p_product_id;
  return jsonb_build_object('ok', true, 'product', v_name, 'portions', v_portions,
    'points_balance', v_balance - s.points_per_portion, 'price', s.points_per_portion);
end $$;
revoke all on function public.exchange_points_for_portion(uuid, uuid) from public, anon;
grant execute on function public.exchange_points_for_portion(uuid, uuid) to authenticated;
revoke all on function public.staff_lookup_customer(text, uuid) from public, anon;
grant execute on function public.staff_lookup_customer(text, uuid) to authenticated;
revoke all on function public.staff_redeem_portion(text, uuid, uuid, uuid) from public, anon;
grant execute on function public.staff_redeem_portion(text, uuid, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
