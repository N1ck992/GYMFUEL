-- =====================================================================
-- Share portions with a friend: a member gives part of a purchased jar to
-- another registered member, found by phone number.
-- Points portions (product_balances.bonus_portions) are not transferable.
-- =====================================================================
alter table public.portion_transactions
  add column if not exists counterparty_id uuid references public.profiles (id) on delete set null;
alter table public.portion_transactions drop constraint if exists portion_transactions_kind_check;
alter table public.portion_transactions add constraint portion_transactions_kind_check
  check (kind in ('purchase', 'redeem', 'admin', 'refund', 'points', 'gift_out', 'gift_in'));

-- Preview who will receive the gift (first name + initial only), rate limited against phone enumeration.
create or replace function public.share_find_recipient(p_phone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.profiles;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if not public.check_rate_limit('share_lookup', 15, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  select * into r from public.profiles where phone = p_phone;
  if not found or r.role <> 'customer' or r.status <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'RECIPIENT_NOT_FOUND');
  end if;
  if r.id = v_uid then return jsonb_build_object('ok', false, 'code', 'SHARE_SELF'); end if;
  return jsonb_build_object('ok', true, 'first_name', r.first_name, 'last_initial', left(r.last_name, 1), 'avatar_url', r.avatar_url);
end $$;

create or replace function public.share_portions(p_product_id uuid, p_phone text, p_amount int, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.profiles;
  v_balance int;
  v_bonus int;
  v_name text;
  v_from text;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if exists (select 1 from public.portion_transactions where request_id = p_request_id) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_AMOUNT');
  end if;
  if not public.check_rate_limit('share_portions', 10, interval '1 hour') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  if (select status from public.profiles where id = v_uid) <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED');
  end if;
  select * into r from public.profiles where phone = p_phone;
  if not found or r.role <> 'customer' or r.status <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'RECIPIENT_NOT_FOUND');
  end if;
  if r.id = v_uid then return jsonb_build_object('ok', false, 'code', 'SHARE_SELF'); end if;

  select portions, least(bonus_portions, portions) into v_balance, v_bonus
    from public.product_balances where user_id = v_uid and product_id = p_product_id for update;
  if coalesce(v_balance, 0) - coalesce(v_bonus, 0) < p_amount then
    return jsonb_build_object('ok', false, 'code', 'NOT_ENOUGH_PORTIONS', 'available', greatest(coalesce(v_balance, 0) - coalesce(v_bonus, 0), 0));
  end if;

  select name into v_name from public.products where id = p_product_id;
  select trim(first_name || ' ' || left(last_name, 1)) into v_from from public.profiles where id = v_uid;

  insert into public.portion_transactions (user_id, product_id, amount, kind, request_id, counterparty_id, note)
  values (v_uid, p_product_id, -p_amount, 'gift_out', p_request_id, r.id, 'To ' || r.first_name);
  insert into public.portion_transactions (user_id, product_id, amount, kind, counterparty_id, note)
  values (r.id, p_product_id, p_amount, 'gift_in', v_uid, 'From ' || v_from);

  perform public.notify(r.id, 'portions_gift', 'Gift: ' || p_amount || ' x ' || v_name,
    v_from || ' shared ' || p_amount || ' portions with you.', '/wallet', p_product_id);
  return jsonb_build_object('ok', true, 'product', v_name, 'amount', p_amount, 'to', r.first_name,
    'portions_left', v_balance - p_amount);
end $$;

revoke all on function public.share_find_recipient(text), public.share_portions(uuid, text, int, uuid) from public, anon;
grant execute on function public.share_find_recipient(text), public.share_portions(uuid, text, int, uuid) to authenticated;

notify pgrst, 'reload schema';
