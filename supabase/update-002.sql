-- =====================================================================
-- GYMFUEL CLUB — UPDATE 002 for projects that already ran setup.sql
-- (before 2026-11-29). Adds: protein shop, wallet & credits, venue
-- redemption, trainers, reviews & ratings, plus a demo protein catalog.
-- Paste into Supabase → SQL Editor → New query → Run. Run it only once.
-- =====================================================================

-- >>>>>>>>>> supabase/migrations/20261128000006_commerce.sql
-- =====================================================================
-- GYMFUEL CLUB — commerce: protein portions, credits wallet, venue redemption
-- Members buy protein packages (portions per product) and credits; venue staff
-- scan the member's personal QR to hand out a portion or charge credits.
-- Balances are cached from append-only ledgers; every change is server-side.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------
alter table public.platform_settings
  add column if not exists test_payments_enabled boolean not null default true,
  add column if not exists wallet_qr_ttl_minutes int not null default 10
    check (wallet_qr_ttl_minutes between 1 and 120);

alter table public.profiles
  add column if not exists credits_balance int not null default 0 check (credits_balance >= 0);

-- ---------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  image_url text,
  available_all_venues boolean not null default true,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_products_updated before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_packages (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  portions int not null check (portions between 1 and 1000),
  price_azn numeric(10,2) not null check (price_azn >= 0),
  label text not null default '' check (char_length(label) <= 60),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index product_packages_product_idx on public.product_packages (product_id);
create trigger trg_product_packages_updated before update on public.product_packages
  for each row execute function public.set_updated_at();

-- Where a product can be redeemed when available_all_venues = false.
create table public.product_venues (
  product_id uuid not null references public.products (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (product_id, venue_id)
);
create index product_venues_venue_idx on public.product_venues (venue_id);

create table public.credit_packages (
  id uuid primary key default gen_random_uuid(),
  credits int not null check (credits between 1 and 100000),
  bonus_credits int not null default 0 check (bonus_credits >= 0),
  price_azn numeric(10,2) not null check (price_azn >= 0),
  label text not null default '' check (char_length(label) <= 60),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_credit_packages_updated before update on public.credit_packages
  for each row execute function public.set_updated_at();

-- Other goods a venue sells for credits (bars, water, drinks…).
create table public.venue_items (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  price_credits int not null check (price_credits between 1 and 100000),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index venue_items_venue_idx on public.venue_items (venue_id);
create trigger trg_venue_items_updated before update on public.venue_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Orders, balances, ledgers
-- ---------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('product', 'credits')),
  product_id uuid references public.products (id) on delete set null,
  package_id uuid references public.product_packages (id) on delete set null,
  credit_package_id uuid references public.credit_packages (id) on delete set null,
  portions int not null default 0 check (portions >= 0),
  credits int not null default 0 check (credits >= 0),
  amount_azn numeric(10,2) not null check (amount_azn >= 0),
  currency text not null default 'AZN',
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  provider text not null default 'test',
  provider_ref text,
  request_id uuid unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_created_idx on public.orders (created_at);

create table public.product_balances (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  portions int not null default 0 check (portions >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table public.portion_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  amount int not null check (amount <> 0),
  kind text not null check (kind in ('purchase', 'redeem', 'admin', 'refund')),
  order_id uuid references public.orders (id) on delete set null,
  venue_id uuid references public.venues (id) on delete set null,
  staff_id uuid references public.profiles (id) on delete set null,
  request_id uuid unique,
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index portion_tx_user_idx on public.portion_transactions (user_id, created_at desc);
create index portion_tx_venue_idx on public.portion_transactions (venue_id, created_at desc);

create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount int not null check (amount <> 0),
  kind text not null check (kind in ('purchase', 'spend', 'admin', 'refund')),
  order_id uuid references public.orders (id) on delete set null,
  venue_id uuid references public.venues (id) on delete set null,
  staff_id uuid references public.profiles (id) on delete set null,
  request_id uuid unique,
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index credit_tx_user_idx on public.credit_transactions (user_id, created_at desc);
create index credit_tx_venue_idx on public.credit_transactions (venue_id, created_at desc);

-- Personal, rotating wallet QR (one per user). Never exposed through the Data API.
create table public.wallet_tokens (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  token text not null unique,
  code text not null unique,
  expires_at timestamptz not null
);

-- Ledger → cached balances (append-only ledgers).
create or replace function public.apply_portion_transaction()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.amount > 0 then
    insert into public.product_balances (user_id, product_id, portions)
    values (new.user_id, new.product_id, new.amount)
    on conflict (user_id, product_id) do update
      set portions = public.product_balances.portions + new.amount, updated_at = now();
  else
    -- The CHECK (portions >= 0) constraint rejects overdrafts.
    update public.product_balances set portions = portions + new.amount, updated_at = now()
     where user_id = new.user_id and product_id = new.product_id;
    if not found then
      raise exception 'NEGATIVE_BALANCE';
    end if;
  end if;
  return new;
end $$;
create trigger trg_portion_apply after insert on public.portion_transactions
  for each row execute function public.apply_portion_transaction();
create trigger trg_portion_no_update before update on public.portion_transactions
  for each row execute function public.forbid_ledger_mutation();

create or replace function public.apply_credit_transaction()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set credits_balance = credits_balance + new.amount where id = new.user_id;
  return new;
end $$;
create trigger trg_credit_apply after insert on public.credit_transactions
  for each row execute function public.apply_credit_transaction();
create trigger trg_credit_no_update before update on public.credit_transactions
  for each row execute function public.forbid_ledger_mutation();

-- Is a product redeemable at a venue?
create or replace function public.product_available_at(p_product uuid, p_venue uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.products p
    where p.id = p_product and p.is_active
      and (p.available_all_venues
           or exists (select 1 from public.product_venues pv where pv.product_id = p.id and pv.venue_id = p_venue))
  ) and exists (select 1 from public.venues v where v.id = p_venue and v.status = 'active');
$$;

-- ---------------------------------------------------------------------
-- Purchases (test payments until a real gateway is connected)
-- ---------------------------------------------------------------------
create or replace function public.purchase_package(p_package_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.platform_settings := public.gf_settings();
  pk public.product_packages;
  pr public.products;
  v_order public.orders;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if (select status from public.profiles where id = v_uid) <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED');
  end if;
  select * into v_order from public.orders where request_id = p_request_id and user_id = v_uid;
  if found then
    return jsonb_build_object('ok', true, 'order_id', v_order.id, 'duplicate', true);
  end if;
  if not s.test_payments_enabled then
    return jsonb_build_object('ok', false, 'code', 'PAYMENTS_UNAVAILABLE');
  end if;
  if not public.check_rate_limit('purchase', 10, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  select * into pk from public.product_packages where id = p_package_id and is_active;
  if not found then return jsonb_build_object('ok', false, 'code', 'PACKAGE_UNAVAILABLE'); end if;
  select * into pr from public.products where id = pk.product_id and is_active;
  if not found then return jsonb_build_object('ok', false, 'code', 'PACKAGE_UNAVAILABLE'); end if;

  insert into public.orders (user_id, kind, product_id, package_id, portions, amount_azn, status, provider, request_id, paid_at)
  values (v_uid, 'product', pr.id, pk.id, pk.portions, pk.price_azn, 'paid', 'test', p_request_id, now())
  returning * into v_order;
  insert into public.portion_transactions (user_id, product_id, amount, kind, order_id, note)
  values (v_uid, pr.id, pk.portions, 'purchase', v_order.id, pr.name);
  perform public.notify(v_uid, 'purchase', 'Purchase: ' || pk.portions || ' x ' || pr.name,
    'Show your QR code at a partner gym to get a portion.', '/wallet', v_order.id);
  return jsonb_build_object('ok', true, 'order_id', v_order.id, 'portions', pk.portions, 'product', pr.name);
end $$;

create or replace function public.purchase_credits(p_package_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.platform_settings := public.gf_settings();
  cp public.credit_packages;
  v_order public.orders;
  v_total int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if (select status from public.profiles where id = v_uid) <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED');
  end if;
  select * into v_order from public.orders where request_id = p_request_id and user_id = v_uid;
  if found then
    return jsonb_build_object('ok', true, 'order_id', v_order.id, 'duplicate', true);
  end if;
  if not s.test_payments_enabled then
    return jsonb_build_object('ok', false, 'code', 'PAYMENTS_UNAVAILABLE');
  end if;
  if not public.check_rate_limit('purchase', 10, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  select * into cp from public.credit_packages where id = p_package_id and is_active;
  if not found then return jsonb_build_object('ok', false, 'code', 'PACKAGE_UNAVAILABLE'); end if;
  v_total := cp.credits + cp.bonus_credits;

  insert into public.orders (user_id, kind, credit_package_id, credits, amount_azn, status, provider, request_id, paid_at)
  values (v_uid, 'credits', cp.id, v_total, cp.price_azn, 'paid', 'test', p_request_id, now())
  returning * into v_order;
  insert into public.credit_transactions (user_id, amount, kind, order_id, note)
  values (v_uid, v_total, 'purchase', v_order.id, 'Credits top-up');
  perform public.notify(v_uid, 'credits_purchase', 'Credits added: +' || v_total,
    'Pay for drinks and snacks at partner venues with your QR code.', '/wallet', v_order.id);
  return jsonb_build_object('ok', true, 'order_id', v_order.id, 'credits', v_total);
end $$;

-- ---------------------------------------------------------------------
-- Member: personal rotating QR
-- ---------------------------------------------------------------------
create or replace function public.issue_wallet_qr()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.platform_settings := public.gf_settings();
  w public.wallet_tokens;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if (select status from public.profiles where id = v_uid) <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED');
  end if;
  select * into w from public.wallet_tokens where user_id = v_uid;
  if found and w.expires_at > now() + interval '60 seconds' then
    return jsonb_build_object('ok', true, 'token', w.token, 'code', w.code, 'expires_at', w.expires_at);
  end if;
  if not public.check_rate_limit('issue_wallet_qr', 40, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  insert into public.wallet_tokens (user_id, token, code, expires_at)
  values (v_uid, public.gf_random_token(24), public.gf_short_code(8), now() + make_interval(mins => s.wallet_qr_ttl_minutes))
  on conflict (user_id) do update
    set token = excluded.token, code = excluded.code, expires_at = excluded.expires_at
  returning * into w;
  return jsonb_build_object('ok', true, 'token', w.token, 'code', w.code, 'expires_at', w.expires_at);
end $$;

-- Resolves a scanned wallet token / backup code to a user (staff only, internal).
create or replace function public.resolve_wallet_token(p_token text)
returns table (user_id uuid, expired boolean)
language sql stable security definer set search_path = '' as $$
  select w.user_id, w.expires_at <= now()
  from public.wallet_tokens w
  where w.token = p_token or w.code = upper(trim(p_token));
$$;
revoke all on function public.resolve_wallet_token(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Staff: look up a member by QR
-- ---------------------------------------------------------------------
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
        'available_here', public.product_available_at(p.id, p_venue_id)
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

-- Staff: hand out one portion (idempotent per request, concurrency safe).
create or replace function public.staff_redeem_portion(
  p_token text, p_venue_id uuid, p_product_id uuid, p_request_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r record;
  v_balance int;
  v_name text;
  v_venue text;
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

  -- Row lock: a second device redeeming at the same moment waits here.
  select portions into v_balance from public.product_balances
   where user_id = r.user_id and product_id = p_product_id for update;
  if coalesce(v_balance, 0) < 1 then
    return jsonb_build_object('ok', false, 'code', 'NO_PORTIONS');
  end if;

  insert into public.portion_transactions (user_id, product_id, amount, kind, venue_id, staff_id, request_id)
  values (r.user_id, p_product_id, -1, 'redeem', p_venue_id, v_uid, p_request_id);

  select name into v_name from public.products where id = p_product_id;
  select name into v_venue from public.venues where id = p_venue_id;
  perform public.notify(r.user_id, 'portion_redeemed', 'Portion redeemed: ' || v_name,
    'Enjoy! ' || (v_balance - 1) || ' portions left. Redeemed at ' || v_venue || '.', '/wallet', p_product_id);
  return jsonb_build_object('ok', true, 'product', v_name, 'portions_left', v_balance - 1);
end $$;

-- Staff: charge credits for other goods (idempotent per request, concurrency safe).
create or replace function public.staff_charge_credits(
  p_token text, p_venue_id uuid, p_amount int, p_note text, p_request_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r record;
  v_balance int;
  v_venue text;
begin
  if v_uid is null or not public.is_venue_staff(p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if exists (select 1 from public.credit_transactions where request_id = p_request_id) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 100000 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_AMOUNT');
  end if;
  if not public.check_rate_limit('staff_redeem', 30, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  select * into r from public.resolve_wallet_token(p_token);
  if not found then return jsonb_build_object('ok', false, 'code', 'INVALID'); end if;
  if r.expired then return jsonb_build_object('ok', false, 'code', 'QR_EXPIRED'); end if;
  if (select status from public.venues where id = p_venue_id) <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'VENUE_INACTIVE');
  end if;

  select credits_balance into v_balance from public.profiles where id = r.user_id and status = 'active' for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED'); end if;
  if v_balance < p_amount then
    return jsonb_build_object('ok', false, 'code', 'INSUFFICIENT_CREDITS', 'credits_balance', v_balance);
  end if;

  insert into public.credit_transactions (user_id, amount, kind, venue_id, staff_id, request_id, note)
  values (r.user_id, -p_amount, 'spend', p_venue_id, v_uid, p_request_id, left(coalesce(p_note, ''), 200));

  select name into v_venue from public.venues where id = p_venue_id;
  perform public.notify(r.user_id, 'credits_spent', 'Credits spent: -' || p_amount,
    coalesce(nullif(p_note, ''), 'Purchase') || ' at ' || v_venue || '. Balance: ' || (v_balance - p_amount) || '.', '/wallet');
  return jsonb_build_object('ok', true, 'credits_left', v_balance - p_amount);
end $$;

-- ---------------------------------------------------------------------
-- Staff: venue wallet stats & activity
-- ---------------------------------------------------------------------
create or replace function public.staff_wallet_stats(p_venue_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_day_start timestamptz := (((now() at time zone s.timezone)::date)::timestamp at time zone s.timezone);
begin
  if not public.is_venue_staff(p_venue_id) then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  return jsonb_build_object(
    'ok', true,
    'today_portions', (select coalesce(-sum(amount), 0) from public.portion_transactions
                        where venue_id = p_venue_id and kind = 'redeem' and created_at >= v_day_start),
    'today_credits', (select coalesce(-sum(amount), 0) from public.credit_transactions
                       where venue_id = p_venue_id and kind = 'spend' and created_at >= v_day_start),
    'week', (
      select jsonb_agg(jsonb_build_object(
        'day', d::date,
        'portions', (select coalesce(-sum(t.amount), 0) from public.portion_transactions t where t.venue_id = p_venue_id
                      and t.kind = 'redeem' and t.created_at >= (d at time zone s.timezone)
                      and t.created_at < ((d + interval '1 day') at time zone s.timezone)),
        'credits', (select coalesce(-sum(t.amount), 0) from public.credit_transactions t where t.venue_id = p_venue_id
                      and t.kind = 'spend' and t.created_at >= (d at time zone s.timezone)
                      and t.created_at < ((d + interval '1 day') at time zone s.timezone))
      ) order by d)
      from generate_series((now() at time zone s.timezone)::date - 6, (now() at time zone s.timezone)::date, interval '1 day') d
    )
  );
end $$;

create or replace function public.staff_wallet_activity(p_venue_id uuid, p_limit int default 60)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_venue_staff(p_venue_id) then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(x order by x.at desc) from (
      select * from (
        select 'portion' as kind, t.created_at as at,
               p.first_name || ' ' || left(p.last_name, 1) || '.' as customer,
               pr.name as label, -t.amount as amount, sp.first_name as staff
        from public.portion_transactions t
        join public.profiles p on p.id = t.user_id
        join public.products pr on pr.id = t.product_id
        left join public.profiles sp on sp.id = t.staff_id
        where t.venue_id = p_venue_id and t.kind = 'redeem'
        order by t.created_at desc limit least(p_limit, 200)
      ) a
      union all
      select * from (
        select 'credits', t.created_at,
               p.first_name || ' ' || left(p.last_name, 1) || '.',
               t.note, -t.amount, sp.first_name
        from public.credit_transactions t
        join public.profiles p on p.id = t.user_id
        left join public.profiles sp on sp.id = t.staff_id
        where t.venue_id = p_venue_id and t.kind = 'spend'
        order by t.created_at desc limit least(p_limit, 200)
      ) b
    ) x
  ), '[]'::jsonb));
end $$;

-- Managers maintain their venue's credit menu.
create or replace function public.staff_save_venue_item(
  p_venue_id uuid, p_item_id uuid, p_name text, p_price int, p_active boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.is_venue_manager(p_venue_id) then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if coalesce(trim(p_name), '') = '' or p_price is null or p_price < 1 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_AMOUNT');
  end if;
  if p_item_id is null then
    insert into public.venue_items (venue_id, name, price_credits, is_active)
    values (p_venue_id, left(trim(p_name), 80), p_price, coalesce(p_active, true)) returning id into v_id;
  else
    update public.venue_items set name = left(trim(p_name), 80), price_credits = p_price, is_active = coalesce(p_active, true)
     where id = p_item_id and venue_id = p_venue_id returning id into v_id;
  end if;
  return jsonb_build_object('ok', v_id is not null, 'id', v_id);
end $$;

create or replace function public.staff_delete_venue_item(p_venue_id uuid, p_item_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_venue_manager(p_venue_id) then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  delete from public.venue_items where id = p_item_id and venue_id = p_venue_id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Super admin: manual grants, sales overview, venue settlement
-- ---------------------------------------------------------------------
create or replace function public.admin_grant_portions(p_user uuid, p_product uuid, p_amount int, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_balance int;
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if p_amount is null or p_amount = 0 then return jsonb_build_object('ok', false, 'code', 'INVALID_AMOUNT'); end if;
  select portions into v_balance from public.product_balances where user_id = p_user and product_id = p_product for update;
  if coalesce(v_balance, 0) + p_amount < 0 then return jsonb_build_object('ok', false, 'code', 'NO_PORTIONS'); end if;
  insert into public.portion_transactions (user_id, product_id, amount, kind, staff_id, note)
  values (p_user, p_product, p_amount, 'admin', auth.uid(), left(coalesce(p_note, ''), 200));
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'grant_portions', 'profiles', p_user::text,
          jsonb_build_object('product_id', p_product, 'amount', p_amount, 'note', p_note));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_grant_credits(p_user uuid, p_amount int, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_balance int;
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if p_amount is null or p_amount = 0 then return jsonb_build_object('ok', false, 'code', 'INVALID_AMOUNT'); end if;
  select credits_balance into v_balance from public.profiles where id = p_user for update;
  if v_balance + p_amount < 0 then return jsonb_build_object('ok', false, 'code', 'INSUFFICIENT_CREDITS'); end if;
  insert into public.credit_transactions (user_id, amount, kind, staff_id, note)
  values (p_user, p_amount, 'admin', auth.uid(), left(coalesce(p_note, ''), 200));
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'grant_credits', 'profiles', p_user::text, jsonb_build_object('amount', p_amount, 'note', p_note));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_sales_overview(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_days int := greatest(1, least(p_days, 365));
  v_from timestamptz := now() - make_interval(days => v_days);
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  return jsonb_build_object(
    'ok', true,
    'revenue', (select coalesce(sum(amount_azn), 0) from public.orders where status = 'paid' and paid_at >= v_from),
    'orders', (select count(*) from public.orders where status = 'paid' and paid_at >= v_from),
    'buyers', (select count(distinct user_id) from public.orders where status = 'paid' and paid_at >= v_from),
    'portions_sold', (select coalesce(sum(portions), 0) from public.orders where status = 'paid' and kind = 'product' and paid_at >= v_from),
    'portions_redeemed', (select coalesce(-sum(amount), 0) from public.portion_transactions where kind = 'redeem' and created_at >= v_from),
    'portions_outstanding', (select coalesce(sum(portions), 0) from public.product_balances),
    'credits_sold', (select coalesce(sum(credits), 0) from public.orders where status = 'paid' and kind = 'credits' and paid_at >= v_from),
    'credits_spent', (select coalesce(-sum(amount), 0) from public.credit_transactions where kind = 'spend' and created_at >= v_from),
    'credits_outstanding', (select coalesce(sum(credits_balance), 0) from public.profiles),
    'series', (
      select jsonb_agg(jsonb_build_object(
        'day', d::date,
        'revenue', (select coalesce(sum(o.amount_azn), 0) from public.orders o where o.status = 'paid'
                     and o.paid_at >= (d at time zone s.timezone) and o.paid_at < ((d + interval '1 day') at time zone s.timezone)),
        'portions', (select coalesce(-sum(t.amount), 0) from public.portion_transactions t where t.kind = 'redeem'
                     and t.created_at >= (d at time zone s.timezone) and t.created_at < ((d + interval '1 day') at time zone s.timezone))
      ) order by d)
      from generate_series((now() at time zone s.timezone)::date - (v_days - 1), (now() at time zone s.timezone)::date, interval '1 day') d
    ),
    'top_products', coalesce((
      select jsonb_agg(t order by t.sold desc) from (
        select p.id, p.name,
               (select coalesce(sum(o.portions), 0) from public.orders o where o.product_id = p.id and o.status = 'paid' and o.paid_at >= v_from) as sold,
               (select coalesce(-sum(pt.amount), 0) from public.portion_transactions pt where pt.product_id = p.id and pt.kind = 'redeem' and pt.created_at >= v_from) as redeemed,
               (select coalesce(sum(o.amount_azn), 0) from public.orders o where o.product_id = p.id and o.status = 'paid' and o.paid_at >= v_from) as revenue
        from public.products p
      ) t), '[]'::jsonb)
  );
end $$;

-- Per-venue settlement: what each venue handed out in a period (Baku dates, inclusive).
create or replace function public.admin_settlement(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_from timestamptz := (p_from::timestamp at time zone s.timezone);
  v_to timestamptz := ((p_to + 1)::timestamp at time zone s.timezone);
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'venues', coalesce((
    select jsonb_agg(v order by v.portions desc, v.credits desc) from (
      select ve.id, ve.name,
        (select coalesce(-sum(t.amount), 0) from public.portion_transactions t
          where t.venue_id = ve.id and t.kind = 'redeem' and t.created_at >= v_from and t.created_at < v_to) as portions,
        (select coalesce(-sum(t.amount), 0) from public.credit_transactions t
          where t.venue_id = ve.id and t.kind = 'spend' and t.created_at >= v_from and t.created_at < v_to) as credits,
        (select count(*) from public.credit_transactions t
          where t.venue_id = ve.id and t.kind = 'spend' and t.created_at >= v_from and t.created_at < v_to) as credit_ops,
        coalesce((
          select jsonb_agg(jsonb_build_object('product', x.name, 'portions', x.cnt) order by x.cnt desc) from (
            select pr.name, -sum(t.amount) as cnt
            from public.portion_transactions t join public.products pr on pr.id = t.product_id
            where t.venue_id = ve.id and t.kind = 'redeem' and t.created_at >= v_from and t.created_at < v_to
            group by pr.name
          ) x), '[]'::jsonb) as by_product
      from public.venues ve
    ) v
  ), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------
-- RLS & privileges
-- ---------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.product_packages enable row level security;
alter table public.product_venues enable row level security;
alter table public.credit_packages enable row level security;
alter table public.venue_items enable row level security;
alter table public.orders enable row level security;
alter table public.product_balances enable row level security;
alter table public.portion_transactions enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.wallet_tokens enable row level security;

create policy products_read on public.products for select using (is_active or public.is_super_admin());
create policy products_admin on public.products for all using (public.is_super_admin()) with check (public.is_super_admin());
create policy product_packages_read on public.product_packages for select using (is_active or public.is_super_admin());
create policy product_packages_admin on public.product_packages for all using (public.is_super_admin()) with check (public.is_super_admin());
create policy product_venues_read on public.product_venues for select using (true);
create policy product_venues_admin on public.product_venues for all using (public.is_super_admin()) with check (public.is_super_admin());
create policy credit_packages_read on public.credit_packages for select using (is_active or public.is_super_admin());
create policy credit_packages_admin on public.credit_packages for all using (public.is_super_admin()) with check (public.is_super_admin());
create policy venue_items_read on public.venue_items for select
  using (is_active or public.is_super_admin() or public.is_venue_staff(venue_id));
create policy venue_items_admin on public.venue_items for all using (public.is_super_admin()) with check (public.is_super_admin());
create policy orders_read on public.orders for select using (user_id = auth.uid() or public.is_super_admin());
create policy balances_read on public.product_balances for select using (user_id = auth.uid() or public.is_super_admin());
create policy portion_tx_read on public.portion_transactions for select
  using (user_id = auth.uid() or public.is_super_admin() or (venue_id is not null and public.is_venue_staff(venue_id)));
create policy credit_tx_read on public.credit_transactions for select
  using (user_id = auth.uid() or public.is_super_admin() or (venue_id is not null and public.is_venue_staff(venue_id)));
-- wallet_tokens: no policies — reachable only through SECURITY DEFINER functions.

revoke all on public.wallet_tokens from anon, authenticated;
grant all on public.products, public.product_packages, public.product_venues, public.credit_packages, public.venue_items,
  public.orders, public.product_balances, public.portion_transactions, public.credit_transactions, public.wallet_tokens
  to service_role;
grant select on public.products, public.product_packages, public.product_venues, public.credit_packages, public.venue_items
  to anon, authenticated;
grant insert, update, delete on public.products, public.product_packages, public.product_venues, public.credit_packages,
  public.venue_items to authenticated;
grant select on public.orders, public.product_balances, public.portion_transactions, public.credit_transactions to authenticated;

revoke execute on function public.apply_portion_transaction() from public, anon, authenticated;
revoke execute on function public.apply_credit_transaction() from public, anon, authenticated;
grant execute on function public.product_available_at(uuid, uuid) to anon, authenticated;
grant execute on function public.purchase_package(uuid, uuid) to authenticated;
grant execute on function public.purchase_credits(uuid, uuid) to authenticated;
grant execute on function public.issue_wallet_qr() to authenticated;
grant execute on function public.staff_lookup_customer(text, uuid) to authenticated;
grant execute on function public.staff_redeem_portion(text, uuid, uuid, uuid) to authenticated;
grant execute on function public.staff_charge_credits(text, uuid, int, text, uuid) to authenticated;
grant execute on function public.staff_wallet_stats(uuid) to authenticated;
grant execute on function public.staff_wallet_activity(uuid, int) to authenticated;
grant execute on function public.staff_save_venue_item(uuid, uuid, text, int, boolean) to authenticated;
grant execute on function public.staff_delete_venue_item(uuid, uuid) to authenticated;
grant execute on function public.admin_grant_portions(uuid, uuid, int, text) to authenticated;
grant execute on function public.admin_grant_credits(uuid, int, text) to authenticated;
grant execute on function public.admin_sales_overview(int) to authenticated;
grant execute on function public.admin_settlement(date, date) to authenticated;
grant execute on all functions in schema public to service_role;

-- Audit admin catalog changes.
create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.audit_row_change();
create trigger audit_product_packages after insert or update or delete on public.product_packages
  for each row execute function public.audit_row_change();
create trigger audit_credit_packages after insert or update or delete on public.credit_packages
  for each row execute function public.audit_row_change();

-- >>>>>>>>>> supabase/migrations/20261128000007_trainers_reviews.sql
-- =====================================================================
-- GYMFUEL CLUB — trainers, venue & trainer reviews, ratings
-- Only members who actually visited a venue (check-in, portion or credits
-- used there) can review it or its trainers. One review per member per
-- venue / trainer; re-submitting edits it. Admins can hide reviews.
-- =====================================================================

alter table public.venues
  add column if not exists rating_avg numeric(3,2) not null default 0,
  add column if not exists rating_count int not null default 0;

create table public.trainers (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  specialty text not null default '' check (char_length(specialty) <= 120),
  bio text not null default '' check (char_length(bio) <= 1500),
  photo_url text,
  instagram text check (instagram is null or char_length(instagram) <= 60),
  is_active boolean not null default true,
  sort_order int not null default 0,
  rating_avg numeric(3,2) not null default 0,
  rating_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index trainers_venue_idx on public.trainers (venue_id, sort_order);
create trigger trg_trainers_updated before update on public.trainers
  for each row execute function public.set_updated_at();

create table public.venue_reviews (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (venue_id, user_id)
);
create index venue_reviews_venue_idx on public.venue_reviews (venue_id, created_at desc);
create trigger trg_venue_reviews_updated before update on public.venue_reviews
  for each row execute function public.set_updated_at();

create table public.trainer_reviews (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trainer_id, user_id)
);
create index trainer_reviews_trainer_idx on public.trainer_reviews (trainer_id, created_at desc);
create trigger trg_trainer_reviews_updated before update on public.trainer_reviews
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Cached ratings (hidden reviews excluded)
-- ---------------------------------------------------------------------
create or replace function public.refresh_venue_rating()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := coalesce(new.venue_id, old.venue_id);
begin
  update public.venues v set
    rating_avg = coalesce((select round(avg(rating)::numeric, 2) from public.venue_reviews where venue_id = v_id and not is_hidden), 0),
    rating_count = (select count(*) from public.venue_reviews where venue_id = v_id and not is_hidden)
  where v.id = v_id;
  return coalesce(new, old);
end $$;
create trigger trg_venue_rating after insert or update or delete on public.venue_reviews
  for each row execute function public.refresh_venue_rating();

create or replace function public.refresh_trainer_rating()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := coalesce(new.trainer_id, old.trainer_id);
begin
  update public.trainers t set
    rating_avg = coalesce((select round(avg(rating)::numeric, 2) from public.trainer_reviews where trainer_id = v_id and not is_hidden), 0),
    rating_count = (select count(*) from public.trainer_reviews where trainer_id = v_id and not is_hidden)
  where t.id = v_id;
  return coalesce(new, old);
end $$;
create trigger trg_trainer_rating after insert or update or delete on public.trainer_reviews
  for each row execute function public.refresh_trainer_rating();

-- Rating refreshes are not administrative changes: keep them out of the audit log.
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_id text;
  v_ignore text[] := array['updated_at', 'claimed_count', 'rating_avg', 'rating_count'];
begin
  if auth.uid() is null then return coalesce(new, old); end if; -- system/migration writes
  if tg_op = 'UPDATE' and (to_jsonb(new) - v_ignore) = (to_jsonb(old) - v_ignore) then
    return new;
  end if;
  v_id := coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id', to_jsonb(new) ->> 'code', to_jsonb(old) ->> 'code');
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, v_id,
          case tg_op
            when 'INSERT' then jsonb_build_object('new', to_jsonb(new))
            when 'DELETE' then jsonb_build_object('old', to_jsonb(old))
            else jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new)) end);
  return coalesce(new, old);
end $$;
revoke execute on function public.audit_row_change() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Eligibility: has the member actually been at this venue?
-- ---------------------------------------------------------------------
create or replace function public.has_visited_venue(p_user uuid, p_venue uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.check_ins where user_id = p_user and venue_id = p_venue)
      or exists (select 1 from public.portion_transactions where user_id = p_user and venue_id = p_venue and kind = 'redeem')
      or exists (select 1 from public.credit_transactions where user_id = p_user and venue_id = p_venue and kind = 'spend')
      or exists (select 1 from public.reward_redemptions where user_id = p_user and venue_id = p_venue);
$$;
revoke all on function public.has_visited_venue(uuid, uuid) from public, anon, authenticated;

create or replace function public.can_review_venue(p_venue uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.has_visited_venue(auth.uid(), p_venue);
$$;

-- ---------------------------------------------------------------------
-- Submit / edit reviews
-- ---------------------------------------------------------------------
create or replace function public.submit_venue_review(p_venue_id uuid, p_rating int, p_comment text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if (select status from public.profiles where id = v_uid) <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED');
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_RATING');
  end if;
  if not public.has_visited_venue(v_uid, p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'VISIT_REQUIRED');
  end if;
  if not public.check_rate_limit('review', 10, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  insert into public.venue_reviews (venue_id, user_id, rating, comment)
  values (p_venue_id, v_uid, p_rating, left(trim(coalesce(p_comment, '')), 1000))
  on conflict (venue_id, user_id) do update
    set rating = excluded.rating, comment = excluded.comment;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.submit_trainer_review(p_trainer_id uuid, p_rating int, p_comment text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_venue uuid;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if (select status from public.profiles where id = v_uid) <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED');
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_RATING');
  end if;
  select venue_id into v_venue from public.trainers where id = p_trainer_id and is_active;
  if v_venue is null then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  if not public.has_visited_venue(v_uid, v_venue) then
    return jsonb_build_object('ok', false, 'code', 'VISIT_REQUIRED');
  end if;
  if not public.check_rate_limit('review', 10, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  insert into public.trainer_reviews (trainer_id, user_id, rating, comment)
  values (p_trainer_id, v_uid, p_rating, left(trim(coalesce(p_comment, '')), 1000))
  on conflict (trainer_id, user_id) do update
    set rating = excluded.rating, comment = excluded.comment;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.delete_my_review(p_kind text, p_target uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if p_kind = 'venue' then
    delete from public.venue_reviews where venue_id = p_target and user_id = auth.uid();
  elsif p_kind = 'trainer' then
    delete from public.trainer_reviews where trainer_id = p_target and user_id = auth.uid();
  else
    return jsonb_build_object('ok', false, 'code', 'INVALID');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Public review lists (reviewer shown as first name + initial only)
-- ---------------------------------------------------------------------
create or replace function public.get_venue_reviews(p_venue_id uuid, p_limit int default 30)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.is_mine desc, x.created_at desc), '[]'::jsonb) from (
    select r.id, r.rating, r.comment, r.created_at, r.updated_at,
           p.first_name || coalesce(' ' || nullif(left(p.last_name, 1), '') || '.', '') as author,
           p.avatar_url, (r.user_id = auth.uid()) as is_mine
    from public.venue_reviews r join public.profiles p on p.id = r.user_id
    where r.venue_id = p_venue_id and (not r.is_hidden or r.user_id = auth.uid())
    order by r.created_at desc
    limit least(greatest(p_limit, 1), 100)
  ) x;
$$;

create or replace function public.get_trainer_reviews(p_trainer_id uuid, p_limit int default 30)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.is_mine desc, x.created_at desc), '[]'::jsonb) from (
    select r.id, r.rating, r.comment, r.created_at, r.updated_at,
           p.first_name || coalesce(' ' || nullif(left(p.last_name, 1), '') || '.', '') as author,
           p.avatar_url, (r.user_id = auth.uid()) as is_mine
    from public.trainer_reviews r join public.profiles p on p.id = r.user_id
    where r.trainer_id = p_trainer_id and (not r.is_hidden or r.user_id = auth.uid())
    order by r.created_at desc
    limit least(greatest(p_limit, 1), 100)
  ) x;
$$;

-- ---------------------------------------------------------------------
-- Moderation (super admin)
-- ---------------------------------------------------------------------
create or replace function public.admin_set_review_hidden(p_kind text, p_review_id uuid, p_hidden boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if p_kind = 'venue' then
    update public.venue_reviews set is_hidden = p_hidden where id = p_review_id;
  elsif p_kind = 'trainer' then
    update public.trainer_reviews set is_hidden = p_hidden where id = p_review_id;
  else
    return jsonb_build_object('ok', false, 'code', 'INVALID');
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), case when p_hidden then 'hide_review' else 'show_review' end, p_kind || '_reviews', p_review_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- RLS & privileges
-- ---------------------------------------------------------------------
alter table public.trainers enable row level security;
alter table public.venue_reviews enable row level security;
alter table public.trainer_reviews enable row level security;

create policy trainers_read on public.trainers for select
  using (is_active or public.is_super_admin() or public.is_venue_manager(venue_id));
create policy trainers_write on public.trainers for all
  using (public.is_super_admin() or public.is_venue_manager(venue_id))
  with check (public.is_super_admin() or public.is_venue_manager(venue_id));

-- Review rows are read through get_*_reviews(); direct reads only for own rows / admins.
create policy venue_reviews_read on public.venue_reviews for select using (user_id = auth.uid() or public.is_super_admin());
create policy trainer_reviews_read on public.trainer_reviews for select using (user_id = auth.uid() or public.is_super_admin());

grant all on public.trainers, public.venue_reviews, public.trainer_reviews to service_role;
grant select on public.trainers to anon, authenticated;
grant insert, update, delete on public.trainers to authenticated;
grant select on public.venue_reviews, public.trainer_reviews to authenticated;

revoke execute on function public.refresh_venue_rating() from public, anon, authenticated;
revoke execute on function public.refresh_trainer_rating() from public, anon, authenticated;
grant execute on function public.can_review_venue(uuid) to authenticated;
grant execute on function public.submit_venue_review(uuid, int, text) to authenticated;
grant execute on function public.submit_trainer_review(uuid, int, text) to authenticated;
grant execute on function public.delete_my_review(text, uuid) to authenticated;
grant execute on function public.get_venue_reviews(uuid, int) to anon, authenticated;
grant execute on function public.get_trainer_reviews(uuid, int) to anon, authenticated;
grant execute on function public.admin_set_review_hidden(text, uuid, boolean) to authenticated;
grant execute on all functions in schema public to service_role;

create trigger audit_trainers after insert or update or delete on public.trainers
  for each row execute function public.audit_row_change();

-- >>>>>>>>>> supabase/migrations/20261128000008_storage_trainers.sql
-- Venue managers may upload trainer photos into media/trainers/...
create policy "media trainers manager write" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media' and (storage.foldername(name))[1] = 'trainers'
    and exists (select 1 from public.venue_staff s where s.user_id = auth.uid() and s.staff_role = 'manager')
  );

-- >>>>>>>>>> demo catalog (from supabase/seed.sql)
-- =====================================================================
-- Commerce demo catalog: protein products, packages, credits, venue menus
-- =====================================================================
insert into public.products (id, name, description, available_all_venues, sort_order) values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'Whey Chocolate', '30 g whey isolate shaken with milk or water. 24 g protein.', true, 1),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'Whey Vanilla', '30 g whey isolate, vanilla. 24 g protein.', true, 2),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', 'Vegan Berry', 'Pea & rice protein with berries. 21 g protein.', false, 3)
on conflict (id) do nothing;
insert into public.product_venues (product_id, venue_id) values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', '11111111-1111-4111-8111-111111111111'),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', '33333333-3333-4333-8333-333333333333')
on conflict do nothing;
insert into public.product_packages (product_id, portions, price_azn, label, sort_order)
select p.id, x.portions, x.price, x.label, x.sort
from public.products p
cross join (values (1, 6.00, '', 1), (5, 27.00, '-10%', 2), (10, 50.00, '-17%', 3)) as x(portions, price, label, sort)
where p.id in ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3')
  and not exists (select 1 from public.product_packages pp where pp.product_id = p.id);

insert into public.credit_packages (credits, bonus_credits, price_azn, label, sort_order)
select * from (values (10, 0, 10.00, '', 1), (50, 5, 50.00, '+5', 2), (100, 15, 100.00, '+15', 3)) as x
where not exists (select 1 from public.credit_packages);

insert into public.venue_items (venue_id, name, price_credits, sort_order)
select v, n, c, s from (values
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Protein bar', 4, 1),
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Water 0.5 L', 1, 2),
  ('11111111-1111-4111-8111-111111111111'::uuid, 'Electrolyte drink', 3, 3),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Pre-workout shot', 5, 1),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Towel rental', 2, 2)
) as x(v, n, c, s)
where not exists (select 1 from public.venue_items);

insert into public.trainers (venue_id, name, specialty, bio, sort_order)
select v, n, sp, b, s from (values
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Rauf Mammadov', 'Powerlifting · Strength', 'National-level powerlifter. 8 years coaching squat, bench and deadlift technique.', 1),
  ('22222222-2222-4222-8222-222222222222'::uuid, 'Leyla Hasanova', 'Functional training', 'Functional and mobility coach. Small-group sessions every morning.', 2),
  ('33333333-3333-4333-8333-333333333333'::uuid, 'Elvin Aliyev', 'Bodybuilding · Nutrition', 'IFBB competitor. Hypertrophy programs and nutrition plans.', 1),
  ('33333333-3333-4333-8333-333333333333'::uuid, 'Nigar Guliyeva', 'Yoga · Pilates', 'Certified yoga and pilates instructor.', 2)
) as x(v, n, sp, b, s)
where not exists (select 1 from public.trainers);
