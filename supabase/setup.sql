-- =====================================================================
-- GYMFUEL CLUB — one-shot setup for a NEW Supabase project
-- Paste into Supabase → SQL Editor → New query → Run. Run it only once.
-- Contents: all migrations from supabase/migrations + demo data (seed.sql).
-- Generated from the migration files; edit those, not this file.
-- =====================================================================

-- Hourly reward expiry & "expires soon" notifications (pg_cron is available on all Supabase plans).
do $$
begin
  create extension if not exists pg_cron;
exception when others then
  raise notice 'pg_cron not available: %', sqlerrm;
end $$;



-- >>>>>>>>>> supabase/migrations/20261128000001_schema.sql
-- =====================================================================
-- GYMFUEL CLUB — core schema
-- Tables, enums, indexes, timestamps and ledger triggers.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.user_role as enum ('customer', 'staff', 'super_admin');
create type public.account_status as enum ('active', 'suspended');
create type public.venue_category as enum (
  'fitness_club', 'gym', 'fitness_bar', 'supplement_store',
  'sports_recovery', 'wellness', 'other'
);
create type public.venue_status as enum ('active', 'disabled');
create type public.reward_type as enum (
  'free_product', 'discount', 'bonus_points', 'special_offer', 'sample'
);
create type public.unlock_method as enum ('checkin', 'points', 'manual');
create type public.user_reward_status as enum ('available', 'redeemed', 'expired', 'revoked');
create type public.points_tx_type as enum (
  'checkin', 'new_venue_bonus', 'referral', 'campaign', 'challenge',
  'reward_claim', 'reward_bonus', 'admin_adjustment'
);
create type public.staff_role as enum ('manager', 'staff');
create type public.referral_status as enum ('pending', 'completed', 'rejected');
create type public.checkin_rule as enum ('rolling_window', 'calendar_day');

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- URL-safe cryptographically random token (n random bytes).
create or replace function public.gf_random_token(n int default 24)
returns text language sql volatile set search_path = '' as $$
  select translate(encode(extensions.gen_random_bytes(n), 'base64'), '+/=', '-_');
$$;

-- Short human-enterable code from an unambiguous alphabet (no 0/O/1/I).
create or replace function public.gf_short_code(len int default 8)
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(len);
  result text := '';
begin
  for i in 0 .. len - 1 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end $$;

-- ---------------------------------------------------------------------
-- Platform settings (single row)
-- ---------------------------------------------------------------------
create table public.platform_settings (
  id boolean primary key default true check (id),
  checkin_points int not null default 10 check (checkin_points >= 0),
  new_venue_bonus_points int not null default 5 check (new_venue_bonus_points >= 0),
  checkin_rule public.checkin_rule not null default 'rolling_window',
  checkin_cooldown_hours int not null default 24 check (checkin_cooldown_hours between 0 and 720),
  daily_checkin_limit int not null default 5 check (daily_checkin_limit >= 1),
  weekly_checkin_limit int not null default 25 check (weekly_checkin_limit >= 1),
  gps_enabled boolean not null default false,
  gps_radius_m int not null default 300 check (gps_radius_m between 25 and 50000),
  referral_inviter_points int not null default 50 check (referral_inviter_points >= 0),
  referral_invitee_points int not null default 25 check (referral_invitee_points >= 0),
  reward_qr_ttl_minutes int not null default 15 check (reward_qr_ttl_minutes between 1 and 1440),
  timezone text not null default 'Asia/Baku',
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create trigger trg_settings_updated before update on public.platform_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Membership levels
-- ---------------------------------------------------------------------
create table public.membership_levels (
  code text primary key check (code ~ '^[a-z_]{2,24}$'),
  name text not null,
  min_points int not null unique check (min_points >= 0),
  points_multiplier numeric(4,2) not null default 1.00 check (points_multiplier between 0.5 and 5),
  color text not null default '#C6FF45',
  perks text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_levels_updated before update on public.membership_levels
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  first_name text not null default '' check (char_length(first_name) <= 60),
  last_name text not null default '' check (char_length(last_name) <= 60),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 1024),
  role public.user_role not null default 'customer',
  status public.account_status not null default 'active',
  points_balance int not null default 0 check (points_balance >= 0),
  lifetime_points int not null default 0 check (lifetime_points >= 0),
  level_code text references public.membership_levels (code) on update cascade on delete set null,
  referral_code text not null unique,
  referred_by uuid references public.profiles (id) on delete set null,
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_phone_key on public.profiles (phone) where phone is not null;
create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_role_idx on public.profiles (role);
create index profiles_created_idx on public.profiles (created_at);
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Venues
-- ---------------------------------------------------------------------
create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  category public.venue_category not null default 'gym',
  description text not null default '' check (char_length(description) <= 2000),
  address text not null default '' check (char_length(address) <= 200),
  city text not null default 'Baku',
  phone text check (phone is null or char_length(phone) <= 30),
  opening_hours text not null default '' check (char_length(opening_hours) <= 200),
  logo_url text,
  cover_url text,
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  status public.venue_status not null default 'active',
  checkin_enabled boolean not null default true,
  checkin_points_override int check (checkin_points_override is null or checkin_points_override >= 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index venues_status_idx on public.venues (status);
create index venues_category_idx on public.venues (category);
create trigger trg_venues_updated before update on public.venues
  for each row execute function public.set_updated_at();

create table public.venue_qr_codes (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  token text not null unique default public.gf_random_token(24),
  short_code text not null unique default public.gf_short_code(8),
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index venue_qr_one_active on public.venue_qr_codes (venue_id) where is_active;

create table public.venue_staff (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  staff_role public.staff_role not null default 'staff',
  can_edit_promotions boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (venue_id, user_id)
);
create index venue_staff_user_idx on public.venue_staff (user_id);
create trigger trg_venue_staff_updated before update on public.venue_staff
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Campaigns & rewards
-- ---------------------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  description text not null default '' check (char_length(description) <= 2000),
  cover_url text,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  max_participants int check (max_participants is null or max_participants > 0),
  per_user_limit int not null default 1 check (per_user_limit >= 1),
  first_platform_checkin_only boolean not null default false,
  first_venue_visit_only boolean not null default false,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create trigger trg_campaigns_updated before update on public.campaigns
  for each row execute function public.set_updated_at();

create table public.campaign_venues (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (campaign_id, venue_id)
);
create index campaign_venues_venue_idx on public.campaign_venues (venue_id);

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  image_url text,
  reward_type public.reward_type not null default 'free_product',
  unlock_method public.unlock_method not null default 'checkin',
  points_cost int not null default 0 check (points_cost >= 0),
  bonus_points int not null default 0 check (bonus_points >= 0),
  campaign_id uuid references public.campaigns (id) on delete set null,
  venue_id uuid references public.venues (id) on delete cascade,
  min_level text references public.membership_levels (code) on update cascade on delete set null,
  eligibility_note text not null default '' check (char_length(eligibility_note) <= 300),
  valid_days int not null default 7 check (valid_days between 1 and 365),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  total_quantity int check (total_quantity is null or total_quantity >= 0),
  claimed_count int not null default 0 check (claimed_count >= 0),
  per_user_limit int not null default 1 check (per_user_limit >= 1),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (unlock_method <> 'points' or points_cost > 0),
  check (reward_type <> 'bonus_points' or bonus_points > 0)
);
create index rewards_campaign_idx on public.rewards (campaign_id);
create index rewards_venue_idx on public.rewards (venue_id);
create index rewards_active_idx on public.rewards (is_active, unlock_method);
create trigger trg_rewards_updated before update on public.rewards
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Activity
-- ---------------------------------------------------------------------
create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  qr_code_id uuid references public.venue_qr_codes (id) on delete set null,
  points_earned int not null default 0,
  campaign_id uuid references public.campaigns (id) on delete set null,
  latitude double precision,
  longitude double precision,
  distance_m int,
  created_at timestamptz not null default now()
);
create index check_ins_user_venue_idx on public.check_ins (user_id, venue_id, created_at desc);
create index check_ins_user_idx on public.check_ins (user_id, created_at desc);
create index check_ins_venue_idx on public.check_ins (venue_id, created_at desc);
create index check_ins_created_idx on public.check_ins (created_at);

create table public.user_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  reward_id uuid not null references public.rewards (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  venue_id uuid references public.venues (id) on delete set null, -- where it can be redeemed (null = any venue)
  check_in_id uuid references public.check_ins (id) on delete set null,
  status public.user_reward_status not null default 'available',
  unlocked_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  redeem_token text unique,
  redeem_code text unique,
  token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index user_rewards_user_idx on public.user_rewards (user_id, status);
create index user_rewards_reward_idx on public.user_rewards (reward_id, user_id);
create index user_rewards_campaign_idx on public.user_rewards (campaign_id, user_id);
create index user_rewards_expiry_idx on public.user_rewards (expires_at) where status = 'available';
create trigger trg_user_rewards_updated before update on public.user_rewards
  for each row execute function public.set_updated_at();

create table public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  user_reward_id uuid not null unique references public.user_rewards (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reward_id uuid not null references public.rewards (id) on delete cascade,
  venue_id uuid not null references public.venues (id) on delete cascade,
  staff_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index redemptions_venue_idx on public.reward_redemptions (venue_id, created_at desc);
create index redemptions_created_idx on public.reward_redemptions (created_at);

create table public.points_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount int not null check (amount <> 0),
  tx_type public.points_tx_type not null,
  description text not null default '',
  venue_id uuid references public.venues (id) on delete set null,
  campaign_id uuid references public.campaigns (id) on delete set null,
  check_in_id uuid references public.check_ins (id) on delete set null,
  user_reward_id uuid references public.user_rewards (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index points_tx_user_idx on public.points_transactions (user_id, created_at desc);
create index points_tx_created_idx on public.points_transactions (created_at);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  invitee_id uuid not null unique references public.profiles (id) on delete cascade,
  code text not null,
  status public.referral_status not null default 'pending',
  inviter_points int not null default 0,
  invitee_points int not null default 0,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check (inviter_id <> invitee_id)
);
create index referrals_inviter_idx on public.referrals (inviter_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text,
  ref_id uuid,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);
create index notifications_ref_idx on public.notifications (user_id, kind, ref_id);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create table public.security_events (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  venue_id uuid references public.venues (id) on delete set null,
  event_type text not null,
  severity text not null default 'low' check (severity in ('low', 'medium', 'high')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index security_events_created_idx on public.security_events (created_at desc);
create index security_events_user_idx on public.security_events (user_id, created_at desc);

create table public.rate_limit_events (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  action text not null,
  created_at timestamptz not null default now()
);
create index rate_limit_idx on public.rate_limit_events (user_id, action, created_at desc);

-- ---------------------------------------------------------------------
-- Ledger → cached balance + automatic membership level
-- ---------------------------------------------------------------------
create or replace function public.level_for_points(p_points int)
returns text language sql stable set search_path = '' as $$
  select code from public.membership_levels
  where min_points <= p_points
  order by min_points desc
  limit 1;
$$;

create or replace function public.apply_points_transaction()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old_level text;
  v_new_level text;
  v_lifetime int;
  v_level_name text;
begin
  select level_code into v_old_level from public.profiles where id = new.user_id for update;

  update public.profiles
     set points_balance = points_balance + new.amount,
         lifetime_points = lifetime_points + greatest(new.amount, 0)
   where id = new.user_id
   returning lifetime_points into v_lifetime;

  v_new_level := public.level_for_points(v_lifetime);
  if v_new_level is distinct from v_old_level then
    update public.profiles set level_code = v_new_level where id = new.user_id;
    if v_old_level is not null then
      select name into v_level_name from public.membership_levels where code = v_new_level;
      insert into public.notifications (user_id, kind, title, body, link)
      values (new.user_id, 'level_up', 'Level up: ' || upper(coalesce(v_level_name, v_new_level)),
              'Your membership level has been upgraded. Keep training.', '/profile');
    end if;
  end if;
  return new;
end $$;

create trigger trg_points_apply after insert on public.points_transactions
  for each row execute function public.apply_points_transaction();

-- Ledger entries are immutable (rows only disappear when the user account is deleted).
create or replace function public.forbid_ledger_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'points_transactions is append-only';
end $$;
create trigger trg_points_no_update before update on public.points_transactions
  for each row execute function public.forbid_ledger_mutation();

-- >>>>>>>>>> supabase/migrations/20261128000002_functions.sql
-- =====================================================================
-- GYMFUEL CLUB — server-side business logic
-- Every sensitive operation (check-in, points, eligibility, QR validation,
-- redemption, role changes) lives here, never in the frontend.
-- Business errors are returned as {"ok": false, "code": "..."} so that
-- fraud/rate-limit records written before the error are kept.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Identity helpers
-- ---------------------------------------------------------------------
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin' and status = 'active'
  );
$$;

create or replace function public.is_venue_staff(p_venue_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.venue_staff s
    join public.profiles p on p.id = s.user_id
    where s.venue_id = p_venue_id and s.user_id = auth.uid() and p.status = 'active'
  ) or public.is_super_admin();
$$;

create or replace function public.is_venue_manager(p_venue_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.venue_staff s
    join public.profiles p on p.id = s.user_id
    where s.venue_id = p_venue_id and s.user_id = auth.uid()
      and s.staff_role = 'manager' and p.status = 'active'
  ) or public.is_super_admin();
$$;

create or replace function public.gf_settings()
returns public.platform_settings language sql stable security definer set search_path = '' as $$
  select * from public.platform_settings where id = true;
$$;

-- Records an attempt and returns false when the user exceeded p_max in p_window.
create or replace function public.check_rate_limit(p_action text, p_max int, p_window interval)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
begin
  if v_uid is null then return false; end if;
  select count(*) into v_count from public.rate_limit_events
   where user_id = v_uid and action = p_action and created_at > now() - p_window;
  if v_count >= p_max then
    insert into public.security_events (user_id, event_type, severity, details)
    values (v_uid, 'rate_limited', 'medium', jsonb_build_object('action', p_action, 'count', v_count));
    return false;
  end if;
  insert into public.rate_limit_events (user_id, action) values (v_uid, p_action);
  return true;
end $$;
revoke all on function public.check_rate_limit(text, int, interval) from public, anon, authenticated;

create or replace function public.log_security_event(
  p_type text, p_severity text, p_venue uuid, p_details jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.security_events (user_id, venue_id, event_type, severity, details)
  values (auth.uid(), p_venue, p_type, p_severity, coalesce(p_details, '{}'::jsonb));
$$;
revoke all on function public.log_security_event(text, text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.notify(
  p_user uuid, p_kind text, p_title text, p_body text, p_link text, p_ref uuid default null
) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, link, ref_id)
  values (p_user, p_kind, p_title, coalesce(p_body, ''), p_link, p_ref);
$$;
revoke all on function public.notify(uuid, text, text, text, text, uuid) from public, anon, authenticated;

create or replace function public.haversine_m(lat1 float8, lon1 float8, lat2 float8, lon2 float8)
returns float8 language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)
  ));
$$;

-- ---------------------------------------------------------------------
-- New user → profile, referral, welcome notification
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_phone text := nullif(trim(meta ->> 'phone'), '');
  v_ref_code text := upper(nullif(trim(meta ->> 'referral_code'), ''));
  v_inviter public.profiles;
  v_code text;
begin
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    v_phone := null;
  end if;
  if v_phone is not null and exists (select 1 from public.profiles where phone = v_phone) then
    raise exception 'PHONE_TAKEN' using errcode = 'unique_violation';
  end if;

  loop
    v_code := public.gf_short_code(7);
    exit when not exists (select 1 from public.profiles where referral_code = v_code);
  end loop;

  insert into public.profiles (id, email, first_name, last_name, phone, avatar_url,
                               referral_code, level_code, terms_accepted_at)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(meta ->> 'first_name', split_part(coalesce(meta ->> 'full_name', meta ->> 'name', ''), ' ', 1)), 60),
    left(coalesce(meta ->> 'last_name', nullif(substr(coalesce(meta ->> 'full_name', meta ->> 'name', ''),
         length(split_part(coalesce(meta ->> 'full_name', meta ->> 'name', ''), ' ', 1)) + 2), ''), ''), 60),
    v_phone,
    meta ->> 'avatar_url',
    v_code,
    public.level_for_points(0),
    case when (meta ->> 'terms_accepted') = 'true' then now() end
  );

  if v_ref_code is not null then
    select * into v_inviter from public.profiles where referral_code = v_ref_code;
    if found and v_inviter.id <> new.id
       and (v_phone is null or v_inviter.phone is distinct from v_phone)
       and lower(v_inviter.email) <> lower(coalesce(new.email, '')) then
      insert into public.referrals (inviter_id, invitee_id, code) values (v_inviter.id, new.id, v_ref_code);
      update public.profiles set referred_by = v_inviter.id where id = new.id;
    end if;
  end if;

  perform public.notify(new.id, 'welcome', 'Welcome to GYMFUEL CLUB',
    'Scan a partner venue QR code to check in and unlock rewards.', '/home');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profile email in sync when the auth email changes.
create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end $$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------
-- Venue QR codes: auto-create on venue insert
-- ---------------------------------------------------------------------
create or replace function public.handle_new_venue()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.venue_qr_codes (venue_id, created_by) values (new.id, auth.uid());
  if new.status = 'active' then
    insert into public.notifications (user_id, kind, title, body, link, ref_id)
    select p.id, 'new_venue', 'New venue: ' || new.name,
           'A new partner venue joined GYMFUEL CLUB. Check in to earn points.',
           '/venues/' || new.id, new.id
    from public.profiles p where p.role = 'customer' and p.status = 'active';
  end if;
  return new;
end $$;
create trigger trg_venue_created after insert on public.venues
  for each row execute function public.handle_new_venue();

create or replace function public.handle_new_campaign()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_active then
    insert into public.notifications (user_id, kind, title, body, link, ref_id)
    select p.id, 'new_campaign', new.name, left(new.description, 200), '/rewards', new.id
    from public.profiles p where p.role = 'customer' and p.status = 'active';
  end if;
  return new;
end $$;
create trigger trg_campaign_created after insert on public.campaigns
  for each row execute function public.handle_new_campaign();

-- ---------------------------------------------------------------------
-- Check-in eligibility (shared by preview and perform)
-- ---------------------------------------------------------------------
create or replace function public.checkin_block_reason(p_user uuid, p_venue uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_last timestamptz;
  v_next timestamptz;
  v_today int;
  v_week int;
begin
  select max(created_at) into v_last from public.check_ins where user_id = p_user and venue_id = p_venue;
  if v_last is not null then
    if s.checkin_rule = 'calendar_day' then
      if (v_last at time zone s.timezone)::date = (now() at time zone s.timezone)::date then
        v_next := ((((now() at time zone s.timezone)::date + 1)::timestamp) at time zone s.timezone);
        return jsonb_build_object('code', 'ALREADY_CHECKED_IN', 'next_available_at', v_next);
      end if;
    elsif v_last > now() - make_interval(hours => s.checkin_cooldown_hours) then
      v_next := v_last + make_interval(hours => s.checkin_cooldown_hours);
      return jsonb_build_object('code', 'ALREADY_CHECKED_IN', 'next_available_at', v_next);
    end if;
  end if;

  select count(*) into v_today from public.check_ins
   where user_id = p_user and created_at > now() - interval '24 hours';
  if v_today >= s.daily_checkin_limit then
    return jsonb_build_object('code', 'DAILY_LIMIT');
  end if;
  select count(*) into v_week from public.check_ins
   where user_id = p_user and created_at > now() - interval '7 days';
  if v_week >= s.weekly_checkin_limit then
    return jsonb_build_object('code', 'WEEKLY_LIMIT');
  end if;
  return null;
end $$;
revoke all on function public.checkin_block_reason(uuid, uuid) from public, anon, authenticated;

-- Rewards that a check-in at this venue can unlock right now (catalog level).
create or replace function public.venue_checkin_rewards(p_venue uuid)
returns table (reward_id uuid, campaign_id uuid, title text, description text, image_url text,
               reward_type public.reward_type, campaign_name text, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.campaign_id, r.title, r.description, r.image_url, r.reward_type, c.name,
         least(r.ends_at, c.ends_at)
  from public.rewards r
  left join public.campaigns c on c.id = r.campaign_id
  where r.is_active and r.unlock_method = 'checkin'
    and r.starts_at <= now() and (r.ends_at is null or r.ends_at > now())
    and (r.total_quantity is null or r.claimed_count < r.total_quantity)
    and (r.venue_id is null or r.venue_id = p_venue)
    and (
      (r.campaign_id is null and r.venue_id = p_venue)
      or (c.is_active and c.starts_at <= now() and (c.ends_at is null or c.ends_at > now())
          and exists (select 1 from public.campaign_venues cv where cv.campaign_id = c.id and cv.venue_id = p_venue))
    );
$$;

-- ---------------------------------------------------------------------
-- Venue preview (QR scan → details screen)
-- p_code may be the long QR token or the 8-char manual code.
-- ---------------------------------------------------------------------
create or replace function public.preview_venue(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  q public.venue_qr_codes;
  v public.venues;
  s public.platform_settings := public.gf_settings();
  v_block jsonb;
  v_points int;
  v_mult numeric := 1;
  v_rewards jsonb;
begin
  select * into q from public.venue_qr_codes
   where is_active and (token = p_code or short_code = upper(trim(p_code)));
  if not found then
    return jsonb_build_object('ok', false, 'code', 'INVALID_QR');
  end if;
  select * into v from public.venues where id = q.venue_id;
  if v.status <> 'active' or not v.checkin_enabled then
    return jsonb_build_object('ok', false, 'code', 'VENUE_INACTIVE', 'venue_name', v.name);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.reward_id, 'title', x.title, 'description', x.description,
           'image_url', x.image_url, 'reward_type', x.reward_type,
           'campaign_name', x.campaign_name, 'ends_at', x.ends_at)), '[]'::jsonb)
    into v_rewards from public.venue_checkin_rewards(v.id) x;

  if v_uid is not null then
    select coalesce(l.points_multiplier, 1) into v_mult
      from public.profiles p left join public.membership_levels l on l.code = p.level_code
     where p.id = v_uid;
    v_block := public.checkin_block_reason(v_uid, v.id);
  end if;
  v_points := round(coalesce(v.checkin_points_override, s.checkin_points) * coalesce(v_mult, 1));

  return jsonb_build_object(
    'ok', true,
    'authenticated', v_uid is not null,
    'venue', jsonb_build_object(
      'id', v.id, 'name', v.name, 'category', v.category, 'address', v.address,
      'city', v.city, 'description', v.description, 'logo_url', v.logo_url,
      'cover_url', v.cover_url, 'opening_hours', v.opening_hours),
    'points', v_points,
    'gps_required', s.gps_enabled and v.latitude is not null and v.longitude is not null,
    'can_check_in', v_uid is not null and v_block is null,
    'block', v_block,
    'rewards', v_rewards
  );
end $$;

-- ---------------------------------------------------------------------
-- Check-in
-- ---------------------------------------------------------------------
create or replace function public.perform_check_in(
  p_code text, p_lat double precision default null, p_lng double precision default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.platform_settings := public.gf_settings();
  prof public.profiles;
  q public.venue_qr_codes;
  v public.venues;
  r record;
  v_block jsonb;
  v_distance float8;
  v_mult numeric := 1;
  v_points int;
  v_total int := 0;
  v_checkin_id uuid;
  v_first_ever boolean;
  v_first_here boolean;
  v_user_reward_id uuid;
  v_granted jsonb := '[]'::jsonb;
  v_campaign_id uuid;
  v_ref public.referrals;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED');
  end if;
  select * into prof from public.profiles where id = v_uid;
  if not found or prof.status <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED');
  end if;
  if not public.check_rate_limit('check_in', 10, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;

  select * into q from public.venue_qr_codes
   where is_active and (token = p_code or short_code = upper(trim(p_code)));
  if not found then
    perform public.log_security_event('invalid_venue_qr', 'low', null,
      jsonb_build_object('code_prefix', left(coalesce(p_code, ''), 6)));
    return jsonb_build_object('ok', false, 'code', 'INVALID_QR');
  end if;
  select * into v from public.venues where id = q.venue_id;
  if v.status <> 'active' or not v.checkin_enabled then
    return jsonb_build_object('ok', false, 'code', 'VENUE_INACTIVE');
  end if;

  -- Serialise check-ins per user so concurrent scans cannot double-award.
  perform pg_advisory_xact_lock(hashtextextended('checkin:' || v_uid::text, 0));

  v_block := public.checkin_block_reason(v_uid, v.id);
  if v_block is not null then
    if v_block ->> 'code' = 'ALREADY_CHECKED_IN' then
      perform public.log_security_event('duplicate_checkin_attempt', 'low', v.id, '{}'::jsonb);
    end if;
    return jsonb_build_object('ok', false) || v_block;
  end if;

  if s.gps_enabled and v.latitude is not null and v.longitude is not null then
    if p_lat is null or p_lng is null then
      return jsonb_build_object('ok', false, 'code', 'LOCATION_REQUIRED');
    end if;
    v_distance := public.haversine_m(p_lat, p_lng, v.latitude, v.longitude);
    if v_distance > s.gps_radius_m then
      perform public.log_security_event('gps_out_of_range', 'medium', v.id,
        jsonb_build_object('distance_m', round(v_distance)));
      return jsonb_build_object('ok', false, 'code', 'TOO_FAR', 'distance_m', round(v_distance));
    end if;
  end if;

  v_first_ever := not exists (select 1 from public.check_ins where user_id = v_uid);
  v_first_here := not exists (select 1 from public.check_ins where user_id = v_uid and venue_id = v.id);

  select coalesce(l.points_multiplier, 1) into v_mult
    from public.membership_levels l where l.code = prof.level_code;
  v_points := round(coalesce(v.checkin_points_override, s.checkin_points) * coalesce(v_mult, 1));

  insert into public.check_ins (user_id, venue_id, qr_code_id, points_earned, latitude, longitude, distance_m)
  values (v_uid, v.id, q.id, 0, p_lat, p_lng, round(v_distance))
  returning id into v_checkin_id;

  if v_points > 0 then
    insert into public.points_transactions (user_id, amount, tx_type, description, venue_id, check_in_id)
    values (v_uid, v_points, 'checkin', 'Check-in at ' || v.name, v.id, v_checkin_id);
    v_total := v_total + v_points;
  end if;
  if v_first_here and s.new_venue_bonus_points > 0 then
    insert into public.points_transactions (user_id, amount, tx_type, description, venue_id, check_in_id)
    values (v_uid, s.new_venue_bonus_points, 'new_venue_bonus', 'First visit bonus: ' || v.name, v.id, v_checkin_id);
    v_total := v_total + s.new_venue_bonus_points;
  end if;

  -- Unlock eligible check-in rewards.
  for r in
    select rw.*, c.per_user_limit as c_per_user, c.max_participants as c_max,
           c.first_platform_checkin_only as c_first_platform, c.first_venue_visit_only as c_first_venue,
           c.name as c_name
    from public.venue_checkin_rewards(v.id) x
    join public.rewards rw on rw.id = x.reward_id
    left join public.campaigns c on c.id = rw.campaign_id
    order by rw.created_at
  loop
    continue when r.min_level is not null and
      (select min_points from public.membership_levels where code = r.min_level) >
      (select lifetime_points from public.profiles where id = v_uid);
    continue when coalesce(r.c_first_platform, false) and not v_first_ever;
    continue when coalesce(r.c_first_venue, false) and not v_first_here;
    continue when (select count(*) from public.user_rewards where user_id = v_uid and reward_id = r.id) >= r.per_user_limit;
    continue when r.campaign_id is not null and
      (select count(*) from public.user_rewards where user_id = v_uid and campaign_id = r.campaign_id) >= r.c_per_user;
    continue when r.campaign_id is not null and r.c_max is not null and
      (select count(distinct user_id) from public.user_rewards where campaign_id = r.campaign_id) >= r.c_max;

    -- Atomically reserve stock.
    update public.rewards set claimed_count = claimed_count + 1
     where id = r.id and (total_quantity is null or claimed_count < total_quantity);
    continue when not found;

    if r.reward_type = 'bonus_points' then
      insert into public.user_rewards (user_id, reward_id, campaign_id, venue_id, check_in_id, status,
                                       expires_at, redeemed_at)
      values (v_uid, r.id, r.campaign_id, v.id, v_checkin_id, 'redeemed', now(), now())
      returning id into v_user_reward_id;
      insert into public.points_transactions (user_id, amount, tx_type, description, venue_id, campaign_id,
                                              check_in_id, user_reward_id)
      values (v_uid, r.bonus_points, 'reward_bonus', r.title, v.id, r.campaign_id, v_checkin_id, v_user_reward_id);
      v_total := v_total + r.bonus_points;
    else
      insert into public.user_rewards (user_id, reward_id, campaign_id, venue_id, check_in_id, expires_at)
      values (v_uid, r.id, r.campaign_id, coalesce(r.venue_id, v.id), v_checkin_id,
              now() + make_interval(days => r.valid_days))
      returning id into v_user_reward_id;
    end if;

    v_campaign_id := coalesce(v_campaign_id, r.campaign_id);
    v_granted := v_granted || jsonb_build_object(
      'user_reward_id', v_user_reward_id, 'title', r.title, 'reward_type', r.reward_type,
      'description', r.description);
    perform public.notify(v_uid, 'reward_unlocked', 'New reward unlocked: ' || r.title,
      case when r.reward_type = 'bonus_points' then r.bonus_points || ' bonus points added to your balance.'
           else 'Show the reward QR code at ' || v.name || ' to redeem it.' end,
      '/rewards/' || v_user_reward_id, v_user_reward_id);
  end loop;

  update public.check_ins set points_earned = v_total, campaign_id = v_campaign_id where id = v_checkin_id;

  -- Referral activation on the invitee's first valid check-in.
  if v_first_ever then
    select * into v_ref from public.referrals where invitee_id = v_uid and status = 'pending' for update;
    if found then
      update public.referrals
         set status = 'completed', completed_at = now(),
             inviter_points = s.referral_inviter_points, invitee_points = s.referral_invitee_points
       where id = v_ref.id;
      if s.referral_inviter_points > 0 then
        insert into public.points_transactions (user_id, amount, tx_type, description)
        values (v_ref.inviter_id, s.referral_inviter_points, 'referral', 'Referral bonus: friend completed first check-in');
      end if;
      if s.referral_invitee_points > 0 then
        insert into public.points_transactions (user_id, amount, tx_type, description, check_in_id)
        values (v_uid, s.referral_invitee_points, 'referral', 'Welcome referral bonus', v_checkin_id);
        v_total := v_total + s.referral_invitee_points;
        update public.check_ins set points_earned = v_total where id = v_checkin_id;
      end if;
      perform public.notify(v_ref.inviter_id, 'referral_bonus', 'Referral bonus activated',
        'Your friend completed their first check-in. +' || s.referral_inviter_points || ' points.', '/activity');
    end if;
  end if;

  perform public.notify(v_uid, 'check_in', 'Check-in complete',
    'You earned ' || v_total || ' points at ' || v.name || '.', '/activity', v_checkin_id);

  return jsonb_build_object(
    'ok', true,
    'check_in_id', v_checkin_id,
    'venue_name', v.name,
    'created_at', now(),
    'points_earned', v_total,
    'first_visit', v_first_here,
    'rewards', v_granted
  );
end $$;

-- ---------------------------------------------------------------------
-- Points-based reward claim
-- ---------------------------------------------------------------------
create or replace function public.claim_points_reward(p_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  prof public.profiles;
  rw public.rewards;
  v_id uuid;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if not public.check_rate_limit('claim_reward', 10, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  select * into prof from public.profiles where id = v_uid for update;
  if prof.status <> 'active' then return jsonb_build_object('ok', false, 'code', 'ACCOUNT_SUSPENDED'); end if;

  select * into rw from public.rewards where id = p_reward_id for update;
  if not found or not rw.is_active or rw.unlock_method <> 'points'
     or rw.starts_at > now() or (rw.ends_at is not null and rw.ends_at <= now()) then
    return jsonb_build_object('ok', false, 'code', 'REWARD_UNAVAILABLE');
  end if;
  if rw.total_quantity is not null and rw.claimed_count >= rw.total_quantity then
    return jsonb_build_object('ok', false, 'code', 'OUT_OF_STOCK');
  end if;
  if rw.min_level is not null and
     (select min_points from public.membership_levels where code = rw.min_level) > prof.lifetime_points then
    return jsonb_build_object('ok', false, 'code', 'LEVEL_REQUIRED');
  end if;
  if (select count(*) from public.user_rewards where user_id = v_uid and reward_id = rw.id) >= rw.per_user_limit then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_REACHED');
  end if;
  if prof.points_balance < rw.points_cost then
    return jsonb_build_object('ok', false, 'code', 'INSUFFICIENT_POINTS');
  end if;

  update public.rewards set claimed_count = claimed_count + 1 where id = rw.id;
  insert into public.user_rewards (user_id, reward_id, campaign_id, venue_id, expires_at)
  values (v_uid, rw.id, rw.campaign_id, rw.venue_id, now() + make_interval(days => rw.valid_days))
  returning id into v_id;
  insert into public.points_transactions (user_id, amount, tx_type, description, venue_id, campaign_id, user_reward_id)
  values (v_uid, -rw.points_cost, 'reward_claim', 'Unlocked: ' || rw.title, rw.venue_id, rw.campaign_id, v_id);
  perform public.notify(v_uid, 'reward_unlocked', 'New reward unlocked: ' || rw.title,
    'Show the reward QR code to staff to redeem it.', '/rewards/' || v_id, v_id);
  return jsonb_build_object('ok', true, 'user_reward_id', v_id);
end $$;

-- ---------------------------------------------------------------------
-- Customer: issue (or reuse) a short-lived redemption QR token
-- ---------------------------------------------------------------------
create or replace function public.issue_reward_qr(p_user_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  ur public.user_rewards;
  s public.platform_settings := public.gf_settings();
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  select * into ur from public.user_rewards where id = p_user_reward_id and user_id = v_uid for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  if ur.status = 'redeemed' then return jsonb_build_object('ok', false, 'code', 'REDEEMED'); end if;
  if ur.status <> 'available' then return jsonb_build_object('ok', false, 'code', 'UNAVAILABLE'); end if;
  if ur.expires_at <= now() then
    update public.user_rewards set status = 'expired', redeem_token = null, redeem_code = null where id = ur.id;
    return jsonb_build_object('ok', false, 'code', 'EXPIRED');
  end if;

  if ur.redeem_token is not null and ur.token_expires_at > now() + interval '60 seconds' then
    return jsonb_build_object('ok', true, 'token', ur.redeem_token, 'code', ur.redeem_code,
                              'token_expires_at', ur.token_expires_at);
  end if;

  if not public.check_rate_limit('issue_reward_qr', 30, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;

  update public.user_rewards
     set redeem_token = public.gf_random_token(24),
         redeem_code = public.gf_short_code(8),
         token_expires_at = least(ur.expires_at, now() + make_interval(mins => s.reward_qr_ttl_minutes))
   where id = ur.id
   returning * into ur;
  return jsonb_build_object('ok', true, 'token', ur.redeem_token, 'code', ur.redeem_code,
                            'token_expires_at', ur.token_expires_at);
end $$;

-- ---------------------------------------------------------------------
-- Staff: validate a customer reward QR
-- ---------------------------------------------------------------------
create or replace function public.staff_lookup_reward(p_token text, p_venue_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  ur public.user_rewards;
  rw public.rewards;
  v_first text;
  v_venue_name text;
  v_status text;
  v_redeemed_venue text;
begin
  if v_uid is null or not public.is_venue_staff(p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if not public.check_rate_limit('staff_lookup', 60, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;

  select * into ur from public.user_rewards
   where redeem_token = p_token or redeem_code = upper(trim(p_token));
  if not found then
    perform public.log_security_event('invalid_reward_qr', 'low', p_venue_id,
      jsonb_build_object('code_prefix', left(coalesce(p_token, ''), 6)));
    return jsonb_build_object('ok', true, 'status', 'INVALID');
  end if;

  select * into rw from public.rewards where id = ur.reward_id;
  select first_name into v_first from public.profiles where id = ur.user_id;
  select name into v_venue_name from public.venues where id = ur.venue_id;

  v_status := case
    when ur.status = 'redeemed' then 'REDEEMED'
    when ur.status in ('expired', 'revoked') or ur.expires_at <= now() then 'EXPIRED'
    when ur.token_expires_at is null or ur.token_expires_at <= now() then 'QR_EXPIRED'
    when ur.venue_id is not null and ur.venue_id <> p_venue_id then 'WRONG_VENUE'
    else 'VALID' end;

  if v_status = 'REDEEMED' then
    select v.name into v_redeemed_venue from public.reward_redemptions rr
      join public.venues v on v.id = rr.venue_id where rr.user_reward_id = ur.id;
    perform public.log_security_event('redeemed_reward_rescanned', 'low', p_venue_id,
      jsonb_build_object('user_reward_id', ur.id));
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', v_status,
    'token', ur.redeem_token,
    'customer_first_name', v_first,
    'reward_title', rw.title,
    'reward_description', rw.description,
    'reward_type', rw.reward_type,
    'reward_image_url', rw.image_url,
    'venue_name', coalesce(v_venue_name, 'Any participating venue'),
    'expires_at', ur.expires_at,
    'redeemed_at', ur.redeemed_at,
    'redeemed_venue', v_redeemed_venue
  );
end $$;

-- ---------------------------------------------------------------------
-- Staff: confirm redemption (one-time, concurrency safe)
-- ---------------------------------------------------------------------
create or replace function public.staff_redeem_reward(p_token text, p_venue_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  ur public.user_rewards;
  rw public.rewards;
  v_venue_name text;
begin
  if v_uid is null or not public.is_venue_staff(p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  if not public.check_rate_limit('staff_redeem', 30, interval '1 minute') then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;

  -- Row lock: a second device scanning the same QR waits here, then sees 'redeemed'.
  select * into ur from public.user_rewards where redeem_token = p_token for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'INVALID'); end if;
  if ur.status = 'redeemed' then
    perform public.log_security_event('double_redemption_attempt', 'high', p_venue_id,
      jsonb_build_object('user_reward_id', ur.id));
    return jsonb_build_object('ok', false, 'code', 'REDEEMED');
  end if;
  if ur.status <> 'available' or ur.expires_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'EXPIRED');
  end if;
  if ur.token_expires_at is null or ur.token_expires_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'QR_EXPIRED');
  end if;
  if ur.venue_id is not null and ur.venue_id <> p_venue_id then
    return jsonb_build_object('ok', false, 'code', 'WRONG_VENUE');
  end if;

  update public.user_rewards
     set status = 'redeemed', redeemed_at = now(), token_expires_at = now()
   where id = ur.id and status = 'available';
  insert into public.reward_redemptions (user_reward_id, user_id, reward_id, venue_id, staff_id)
  values (ur.id, ur.user_id, ur.reward_id, p_venue_id, v_uid);

  select * into rw from public.rewards where id = ur.reward_id;
  select name into v_venue_name from public.venues where id = p_venue_id;
  perform public.notify(ur.user_id, 'reward_redeemed', 'Reward redeemed: ' || rw.title,
    'Enjoy it! Redeemed at ' || v_venue_name || '.', '/rewards/' || ur.id, ur.id);
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (v_uid, 'reward_redeemed', 'user_rewards', ur.id::text,
          jsonb_build_object('venue_id', p_venue_id, 'reward_id', ur.reward_id));

  return jsonb_build_object('ok', true, 'reward_title', rw.title, 'redeemed_at', now());
end $$;

-- ---------------------------------------------------------------------
-- Staff: venue dashboard & activity
-- ---------------------------------------------------------------------
create or replace function public.staff_venue_stats(p_venue_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_day_start timestamptz := (((now() at time zone s.timezone)::date)::timestamp at time zone s.timezone);
  v_result jsonb;
begin
  if not public.is_venue_staff(p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  select jsonb_build_object(
    'ok', true,
    'today_checkins', (select count(*) from public.check_ins where venue_id = p_venue_id and created_at >= v_day_start),
    'today_customers', (select count(distinct user_id) from public.check_ins where venue_id = p_venue_id and created_at >= v_day_start),
    'today_points', (select coalesce(sum(points_earned), 0) from public.check_ins where venue_id = p_venue_id and created_at >= v_day_start),
    'today_redemptions', (select count(*) from public.reward_redemptions where venue_id = p_venue_id and created_at >= v_day_start),
    'active_promotions', (select count(*) from public.venue_checkin_rewards(p_venue_id)),
    'week', (
      select jsonb_agg(jsonb_build_object(
        'day', d::date,
        'checkins', (select count(*) from public.check_ins c where c.venue_id = p_venue_id
                      and c.created_at >= (d at time zone s.timezone) and c.created_at < ((d + interval '1 day') at time zone s.timezone)),
        'redemptions', (select count(*) from public.reward_redemptions rr where rr.venue_id = p_venue_id
                      and rr.created_at >= (d at time zone s.timezone) and rr.created_at < ((d + interval '1 day') at time zone s.timezone))
      ) order by d)
      from generate_series((now() at time zone s.timezone)::date - 6, (now() at time zone s.timezone)::date, interval '1 day') d
    )
  ) into v_result;
  return v_result;
end $$;

create or replace function public.staff_venue_activity(p_venue_id uuid, p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_venue_staff(p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(x order by x.at desc) from (
      select * from (
        select 'check_in' as action, c.created_at as at,
               p.first_name || ' ' || left(p.last_name, 1) || '.' as customer,
               null::text as reward, c.points_earned as points, 'COMPLETED' as status, null::text as staff
        from public.check_ins c join public.profiles p on p.id = c.user_id
        where c.venue_id = p_venue_id
        order by c.created_at desc limit least(p_limit, 200)
      ) a
      union all
      select * from (
        select 'redemption', rr.created_at,
               p.first_name || ' ' || left(p.last_name, 1) || '.',
               rw.title, null::int, 'REDEEMED', sp.first_name
        from public.reward_redemptions rr
        join public.profiles p on p.id = rr.user_id
        join public.rewards rw on rw.id = rr.reward_id
        left join public.profiles sp on sp.id = rr.staff_id
        where rr.venue_id = p_venue_id
        order by rr.created_at desc limit least(p_limit, 200)
      ) b
      union all
      select * from (
        select 'reward_unlocked', ur.unlocked_at,
               p.first_name || ' ' || left(p.last_name, 1) || '.',
               rw.title, null::int,
               case when ur.status = 'available' and ur.expires_at <= now() then 'EXPIRED' else upper(ur.status::text) end,
               null::text
        from public.user_rewards ur
        join public.profiles p on p.id = ur.user_id
        join public.rewards rw on rw.id = ur.reward_id
        where ur.venue_id = p_venue_id and rw.reward_type <> 'bonus_points'
        order by ur.unlocked_at desc limit least(p_limit, 200)
      ) c
    ) x
  ), '[]'::jsonb));
end $$;

-- Managers can edit the public-facing details of their own venue.
create or replace function public.staff_update_venue(
  p_venue_id uuid, p_description text, p_phone text, p_opening_hours text
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_venue_manager(p_venue_id) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  update public.venues
     set description = left(coalesce(p_description, ''), 2000),
         phone = nullif(left(coalesce(p_phone, ''), 30), ''),
         opening_hours = left(coalesce(p_opening_hours, ''), 200)
   where id = p_venue_id;
  return jsonb_build_object('ok', true);
end $$;

-- Staff with promotion rights can pause/resume rewards that belong to their venue.
create or replace function public.staff_set_reward_active(p_reward_id uuid, p_active boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.rewards where id = p_reward_id;
  if v_venue is null then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if not (public.is_super_admin() or exists (
      select 1 from public.venue_staff
      where venue_id = v_venue and user_id = auth.uid() and can_edit_promotions)) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;
  update public.rewards set is_active = p_active where id = p_reward_id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Super admin operations
-- ---------------------------------------------------------------------
create or replace function public.admin_set_user_status(p_user uuid, p_status public.account_status)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if p_user = auth.uid() then return jsonb_build_object('ok', false, 'code', 'CANNOT_CHANGE_SELF'); end if;
  update public.profiles set status = p_status where id = p_user;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'set_user_status', 'profiles', p_user::text, jsonb_build_object('status', p_status));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_set_user_role(p_user uuid, p_role public.user_role)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if p_user = auth.uid() then return jsonb_build_object('ok', false, 'code', 'CANNOT_CHANGE_SELF'); end if;
  update public.profiles set role = p_role where id = p_user;
  if p_role = 'customer' then
    delete from public.venue_staff where user_id = p_user;
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'set_user_role', 'profiles', p_user::text, jsonb_build_object('role', p_role));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_adjust_points(p_user uuid, p_amount int, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_balance int;
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if p_amount = 0 then return jsonb_build_object('ok', false, 'code', 'INVALID_AMOUNT'); end if;
  select points_balance into v_balance from public.profiles where id = p_user for update;
  if v_balance + p_amount < 0 then return jsonb_build_object('ok', false, 'code', 'INSUFFICIENT_POINTS'); end if;
  insert into public.points_transactions (user_id, amount, tx_type, description, created_by)
  values (p_user, p_amount, 'admin_adjustment', left(coalesce(nullif(p_reason, ''), 'Adjustment'), 200), auth.uid());
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'adjust_points', 'profiles', p_user::text, jsonb_build_object('amount', p_amount, 'reason', p_reason));
  return jsonb_build_object('ok', true);
end $$;

-- Assign an existing account (by email) to a venue as staff.
create or replace function public.admin_assign_staff(
  p_email text, p_venue_id uuid, p_staff_role public.staff_role, p_can_edit_promotions boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user public.profiles;
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  select * into v_user from public.profiles where lower(email) = lower(trim(p_email));
  if not found then return jsonb_build_object('ok', false, 'code', 'USER_NOT_FOUND'); end if;
  if v_user.role = 'customer' then
    update public.profiles set role = 'staff' where id = v_user.id;
  end if;
  insert into public.venue_staff (venue_id, user_id, staff_role, can_edit_promotions)
  values (p_venue_id, v_user.id, p_staff_role, coalesce(p_can_edit_promotions, false))
  on conflict (venue_id, user_id) do update
    set staff_role = excluded.staff_role, can_edit_promotions = excluded.can_edit_promotions;
  return jsonb_build_object('ok', true, 'user_id', v_user.id);
end $$;

create or replace function public.admin_remove_staff(p_staff_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  delete from public.venue_staff where id = p_staff_id returning user_id into v_user;
  if v_user is not null and not exists (select 1 from public.venue_staff where user_id = v_user) then
    update public.profiles set role = 'customer' where id = v_user and role = 'staff';
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_regenerate_venue_qr(p_venue_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  q public.venue_qr_codes;
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  update public.venue_qr_codes set is_active = false, revoked_at = now()
   where venue_id = p_venue_id and is_active;
  insert into public.venue_qr_codes (venue_id, created_by) values (p_venue_id, auth.uid()) returning * into q;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (auth.uid(), 'regenerate_qr', 'venues', p_venue_id::text);
  return jsonb_build_object('ok', true, 'token', q.token, 'short_code', q.short_code);
end $$;

create or replace function public.admin_revoke_venue_qr(p_venue_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  update public.venue_qr_codes set is_active = false, revoked_at = now()
   where venue_id = p_venue_id and is_active;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (auth.uid(), 'revoke_qr', 'venues', p_venue_id::text);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.recalculate_levels()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_count int;
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  update public.profiles p set level_code = public.level_for_points(p.lifetime_points)
   where p.level_code is distinct from public.level_for_points(p.lifetime_points);
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'updated', v_count);
end $$;

-- ---------------------------------------------------------------------
-- Analytics (super admin)
-- ---------------------------------------------------------------------
create or replace function public.admin_overview(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v_day_start timestamptz := (((now() at time zone s.timezone)::date)::timestamp at time zone s.timezone);
  v_from timestamptz := now() - make_interval(days => greatest(1, least(p_days, 365)));
  v_unlocked int;
  v_redeemed int;
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;

  select count(*) into v_unlocked from public.user_rewards ur join public.rewards r on r.id = ur.reward_id
   where ur.unlocked_at >= v_from and r.reward_type <> 'bonus_points';
  select count(*) into v_redeemed from public.reward_redemptions where created_at >= v_from;

  return jsonb_build_object(
    'ok', true,
    'total_users', (select count(*) from public.profiles where role = 'customer'),
    'active_users', (select count(distinct user_id) from public.check_ins where created_at >= v_from),
    'new_users', (select count(*) from public.profiles where role = 'customer' and created_at >= v_from),
    'total_venues', (select count(*) from public.venues),
    'active_venues', (select count(*) from public.venues where status = 'active'),
    'total_checkins', (select count(*) from public.check_ins),
    'period_checkins', (select count(*) from public.check_ins where created_at >= v_from),
    'today_checkins', (select count(*) from public.check_ins where created_at >= v_day_start),
    'unique_visitors', (select count(distinct user_id) from public.check_ins where created_at >= v_from),
    'returning_visitors', (select count(*) from (select user_id from public.check_ins where created_at >= v_from
                            group by user_id having count(*) > 1) t),
    'total_redemptions', (select count(*) from public.reward_redemptions),
    'period_unlocked', v_unlocked,
    'period_redeemed', v_redeemed,
    'redemption_rate', case when v_unlocked > 0 then round(v_redeemed::numeric * 100 / v_unlocked, 1) else 0 end,
    'active_campaigns', (select count(*) from public.campaigns where is_active and starts_at <= now()
                          and (ends_at is null or ends_at > now())),
    'security_events_24h', (select count(*) from public.security_events where created_at > now() - interval '24 hours'
                             and severity in ('medium', 'high')),
    'series', (
      select jsonb_agg(jsonb_build_object(
        'day', d::date,
        'registrations', (select count(*) from public.profiles p where p.role = 'customer'
            and p.created_at >= (d at time zone s.timezone) and p.created_at < ((d + interval '1 day') at time zone s.timezone)),
        'checkins', (select count(*) from public.check_ins c
            where c.created_at >= (d at time zone s.timezone) and c.created_at < ((d + interval '1 day') at time zone s.timezone)),
        'redemptions', (select count(*) from public.reward_redemptions rr
            where rr.created_at >= (d at time zone s.timezone) and rr.created_at < ((d + interval '1 day') at time zone s.timezone))
      ) order by d)
      from generate_series((now() at time zone s.timezone)::date - (greatest(1, least(p_days, 365)) - 1),
                           (now() at time zone s.timezone)::date, interval '1 day') d
    ),
    'top_venues', coalesce((
      select jsonb_agg(t order by t.checkins desc) from (
        select v.id, v.name, v.status,
               (select count(*) from public.check_ins c where c.venue_id = v.id and c.created_at >= v_from) as checkins,
               (select count(distinct c.user_id) from public.check_ins c where c.venue_id = v.id and c.created_at >= v_from) as customers,
               (select count(*) from public.reward_redemptions rr where rr.venue_id = v.id and rr.created_at >= v_from) as redemptions
        from public.venues v
      ) t), '[]'::jsonb),
    'top_rewards', coalesce((
      select jsonb_agg(t order by t.unlocked desc) from (
        select r.id, r.title,
               (select count(*) from public.user_rewards ur where ur.reward_id = r.id and ur.unlocked_at >= v_from) as unlocked,
               (select count(*) from public.reward_redemptions rr where rr.reward_id = r.id and rr.created_at >= v_from) as redeemed
        from public.rewards r
        order by 3 desc limit 10
      ) t), '[]'::jsonb),
    'campaigns', coalesce((
      select jsonb_agg(t order by t.participants desc) from (
        select c.id, c.name, c.is_active,
               (select count(distinct ur.user_id) from public.user_rewards ur where ur.campaign_id = c.id) as participants,
               (select count(*) from public.user_rewards ur where ur.campaign_id = c.id and ur.status = 'redeemed') as redeemed,
               c.max_participants
        from public.campaigns c
      ) t), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------------
-- Maintenance jobs (expire rewards + expiring-soon notifications)
-- ---------------------------------------------------------------------
create or replace function public.run_reward_maintenance()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_expired int;
  v_notified int;
begin
  update public.user_rewards set status = 'expired', redeem_token = null, redeem_code = null
   where status = 'available' and expires_at <= now();
  get diagnostics v_expired = row_count;

  insert into public.notifications (user_id, kind, title, body, link, ref_id)
  select ur.user_id, 'reward_expiring', 'Your reward expires soon: ' || r.title,
         'Redeem it before ' || to_char(ur.expires_at at time zone (select timezone from public.platform_settings), 'DD Mon, HH24:MI') || '.',
         '/rewards/' || ur.id, ur.id
  from public.user_rewards ur join public.rewards r on r.id = ur.reward_id
  where ur.status = 'available' and ur.expires_at > now() and ur.expires_at <= now() + interval '24 hours'
    and not exists (select 1 from public.notifications n
                    where n.user_id = ur.user_id and n.kind = 'reward_expiring' and n.ref_id = ur.id);
  get diagnostics v_notified = row_count;

  delete from public.rate_limit_events where created_at < now() - interval '1 day';
  return jsonb_build_object('expired', v_expired, 'notified', v_notified);
end $$;
revoke all on function public.run_reward_maintenance() from public, anon, authenticated;

-- Run maintenance hourly when pg_cron is available (Supabase: enable "pg_cron" extension).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('gymfuel-reward-maintenance', '7 * * * *', 'select public.run_reward_maintenance()');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Audit triggers for administrative tables
-- ---------------------------------------------------------------------
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_id text;
begin
  if auth.uid() is null then return coalesce(new, old); end if; -- system/migration writes
  -- Stock counter bumps from check-ins/claims are not administrative changes.
  if tg_op = 'UPDATE' and tg_table_name = 'rewards'
     and (to_jsonb(new) - 'claimed_count' - 'updated_at') = (to_jsonb(old) - 'claimed_count' - 'updated_at') then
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

create trigger audit_venues after insert or update or delete on public.venues
  for each row execute function public.audit_row_change();
create trigger audit_rewards after insert or update or delete on public.rewards
  for each row execute function public.audit_row_change();
create trigger audit_campaigns after insert or update or delete on public.campaigns
  for each row execute function public.audit_row_change();
create trigger audit_campaign_venues after insert or delete on public.campaign_venues
  for each row execute function public.audit_row_change();
create trigger audit_venue_staff after insert or update or delete on public.venue_staff
  for each row execute function public.audit_row_change();
create trigger audit_settings after update on public.platform_settings
  for each row execute function public.audit_row_change();
create trigger audit_levels after insert or update or delete on public.membership_levels
  for each row execute function public.audit_row_change();

-- >>>>>>>>>> supabase/migrations/20261128000003_rls.sql
-- =====================================================================
-- GYMFUEL CLUB — Row Level Security & privileges
-- Customers: own data only. Staff: assigned venues only. Super admin: all.
-- =====================================================================

alter table public.platform_settings enable row level security;
alter table public.membership_levels enable row level security;
alter table public.profiles enable row level security;
alter table public.venues enable row level security;
alter table public.venue_qr_codes enable row level security;
alter table public.venue_staff enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_venues enable row level security;
alter table public.rewards enable row level security;
alter table public.check_ins enable row level security;
alter table public.user_rewards enable row level security;
alter table public.reward_redemptions enable row level security;
alter table public.points_transactions enable row level security;
alter table public.referrals enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.security_events enable row level security;
alter table public.rate_limit_events enable row level security;

-- ---------------------------------------------------------------------
-- Column-level privileges: clients may only edit safe profile fields and
-- the read flag of notifications. Balances, roles, status etc. change only
-- through SECURITY DEFINER functions.
-- ---------------------------------------------------------------------
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (first_name, last_name, phone, avatar_url) on public.profiles to authenticated;

revoke insert, update on public.notifications from anon, authenticated;
grant update (is_read) on public.notifications to authenticated;

revoke insert, update, delete on public.check_ins, public.user_rewards, public.reward_redemptions,
  public.points_transactions, public.referrals, public.rate_limit_events
  from anon, authenticated;
revoke all on public.audit_logs, public.security_events, public.rate_limit_events from anon;
revoke insert, update, delete on public.audit_logs, public.security_events from authenticated;

-- ---------------------------------------------------------------------
-- Settings & levels
-- ---------------------------------------------------------------------
create policy settings_read on public.platform_settings for select using (true);
create policy settings_admin on public.platform_settings for update
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy levels_read on public.membership_levels for select using (true);
create policy levels_admin on public.membership_levels for all
  using (public.is_super_admin()) with check (public.is_super_admin());

-- ---------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------
create policy profiles_self_read on public.profiles for select
  using (id = auth.uid() or public.is_super_admin());
create policy profiles_self_update on public.profiles for update
  using (id = auth.uid() and status = 'active') with check (id = auth.uid());

-- ---------------------------------------------------------------------
-- Venues
-- ---------------------------------------------------------------------
create policy venues_read on public.venues for select
  using (status = 'active' or public.is_super_admin() or public.is_venue_staff(id));
create policy venues_admin_insert on public.venues for insert with check (public.is_super_admin());
create policy venues_admin_update on public.venues for update
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy venues_admin_delete on public.venues for delete using (public.is_super_admin());

-- QR tokens are never publicly listable (only resolvable through preview_venue).
create policy venue_qr_read on public.venue_qr_codes for select
  using (public.is_super_admin() or public.is_venue_staff(venue_id));

create policy venue_staff_read on public.venue_staff for select
  using (user_id = auth.uid() or public.is_super_admin());
create policy venue_staff_admin on public.venue_staff for all
  using (public.is_super_admin()) with check (public.is_super_admin());

-- ---------------------------------------------------------------------
-- Campaigns & rewards (public catalog of active items)
-- ---------------------------------------------------------------------
create policy campaigns_read on public.campaigns for select
  using (is_active or public.is_super_admin());
create policy campaigns_admin on public.campaigns for all
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy campaign_venues_read on public.campaign_venues for select using (true);
create policy campaign_venues_admin on public.campaign_venues for all
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy rewards_read on public.rewards for select
  using (is_active or public.is_super_admin() or (venue_id is not null and public.is_venue_staff(venue_id))
         or exists (select 1 from public.user_rewards ur where ur.reward_id = rewards.id and ur.user_id = auth.uid()));
create policy rewards_admin on public.rewards for all
  using (public.is_super_admin()) with check (public.is_super_admin());

-- ---------------------------------------------------------------------
-- Activity
-- ---------------------------------------------------------------------
create policy check_ins_read on public.check_ins for select
  using (user_id = auth.uid() or public.is_venue_staff(venue_id));

create policy user_rewards_read on public.user_rewards for select
  using (user_id = auth.uid() or public.is_super_admin());

create policy redemptions_read on public.reward_redemptions for select
  using (user_id = auth.uid() or public.is_venue_staff(venue_id));

create policy points_read on public.points_transactions for select
  using (user_id = auth.uid() or public.is_super_admin());

create policy referrals_read on public.referrals for select
  using (inviter_id = auth.uid() or invitee_id = auth.uid() or public.is_super_admin());

create policy notifications_read on public.notifications for select using (user_id = auth.uid());
create policy notifications_update on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete using (user_id = auth.uid());

create policy audit_read on public.audit_logs for select using (public.is_super_admin());
create policy security_read on public.security_events for select using (public.is_super_admin());

-- ---------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;
revoke execute on function public.handle_new_venue() from public, anon, authenticated;
revoke execute on function public.handle_new_campaign() from public, anon, authenticated;
revoke execute on function public.apply_points_transaction() from public, anon, authenticated;
revoke execute on function public.audit_row_change() from public, anon, authenticated;

grant execute on function public.preview_venue(text) to anon, authenticated;
grant execute on function public.venue_checkin_rewards(uuid) to anon, authenticated;

-- >>>>>>>>>> supabase/migrations/20261128000004_storage.sql
-- =====================================================================
-- GYMFUEL CLUB — Storage buckets (Supabase Storage)
-- avatars/<user_id>/...  : each user manages their own avatar
-- media/...              : venue logos, covers, reward & campaign images (super admin)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('media', 'media', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

create policy "avatars public read" on storage.objects for select using (bucket_id = 'avatars');
create policy "avatars own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "media public read" on storage.objects for select using (bucket_id = 'media');
create policy "media admin write" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_super_admin());
create policy "media admin update" on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_super_admin());
create policy "media admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_super_admin());

-- >>>>>>>>>> supabase/migrations/20261128000005_grants.sql
-- =====================================================================
-- GYMFUEL CLUB — explicit privileges for the Data API roles
-- Newer Supabase projects no longer grant table/function privileges to
-- anon/authenticated automatically, so every grant is listed here.
-- Row Level Security still decides WHICH rows each user can see/change.
-- Safe to run more than once.
-- =====================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Server-side admin client (bypasses RLS; used only after explicit checks in server code).
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------------
-- Public catalog (also readable before login, e.g. the venue QR landing)
-- ---------------------------------------------------------------------
grant select on public.venues, public.campaigns, public.campaign_venues, public.rewards,
  public.membership_levels, public.platform_settings
  to anon, authenticated;

-- ---------------------------------------------------------------------
-- Signed-in users: read access, row visibility enforced by RLS
-- ---------------------------------------------------------------------
grant select on public.profiles, public.venue_qr_codes, public.venue_staff, public.check_ins,
  public.user_rewards, public.reward_redemptions, public.points_transactions, public.referrals,
  public.notifications, public.audit_logs, public.security_events
  to authenticated;

-- Own profile: only safe columns. Notifications: mark read / delete own.
grant update (first_name, last_name, phone, avatar_url) on public.profiles to authenticated;
grant update (is_read) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;

-- Admin-managed tables (RLS policies allow writes for super admins only).
grant insert, update, delete on public.venues, public.campaigns, public.campaign_venues,
  public.rewards, public.membership_levels, public.venue_staff
  to authenticated;
grant update on public.platform_settings to authenticated;

-- ---------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------
-- Helpers referenced inside RLS policies (evaluated as the calling role).
grant execute on function public.is_super_admin() to anon, authenticated;
grant execute on function public.is_venue_staff(uuid) to anon, authenticated;
grant execute on function public.is_venue_manager(uuid) to anon, authenticated;

-- Public RPCs.
grant execute on function public.preview_venue(text) to anon, authenticated;
grant execute on function public.venue_checkin_rewards(uuid) to anon, authenticated;

-- Signed-in RPCs (each one validates the caller's identity/role itself).
grant execute on function public.perform_check_in(text, double precision, double precision) to authenticated;
grant execute on function public.claim_points_reward(uuid) to authenticated;
grant execute on function public.issue_reward_qr(uuid) to authenticated;
grant execute on function public.staff_lookup_reward(text, uuid) to authenticated;
grant execute on function public.staff_redeem_reward(text, uuid) to authenticated;
grant execute on function public.staff_venue_stats(uuid) to authenticated;
grant execute on function public.staff_venue_activity(uuid, int) to authenticated;
grant execute on function public.staff_update_venue(uuid, text, text, text) to authenticated;
grant execute on function public.staff_set_reward_active(uuid, boolean) to authenticated;
grant execute on function public.admin_set_user_status(uuid, public.account_status) to authenticated;
grant execute on function public.admin_set_user_role(uuid, public.user_role) to authenticated;
grant execute on function public.admin_adjust_points(uuid, int, text) to authenticated;
grant execute on function public.admin_assign_staff(text, uuid, public.staff_role, boolean) to authenticated;
grant execute on function public.admin_remove_staff(uuid) to authenticated;
grant execute on function public.admin_regenerate_venue_qr(uuid) to authenticated;
grant execute on function public.admin_revoke_venue_qr(uuid) to authenticated;
grant execute on function public.recalculate_levels() to authenticated;
grant execute on function public.admin_overview(int) to authenticated;

-- >>>>>>>>>> supabase/seed.sql
-- =====================================================================
-- GYMFUEL CLUB — default configuration + demo data
-- Safe to run once on a fresh database (after migrations).
-- =====================================================================

insert into public.platform_settings (id) values (true) on conflict (id) do nothing;

insert into public.membership_levels (code, name, min_points, points_multiplier, color, perks) values
  ('bronze', 'Bronze', 0,    1.00, '#C98B5A', array['Earn points at every partner venue']),
  ('silver', 'Silver', 100,  1.10, '#C9D1D6', array['+10% points on every check-in', 'Silver-only offers']),
  ('gold',   'Gold',   500,  1.25, '#F2C14E', array['+25% points on every check-in', 'Exclusive rewards', 'Early access to campaigns']),
  ('elite',  'Elite',  1000, 1.50, '#C6FF45', array['+50% points on every check-in', 'Elite-only rewards', 'First access to every drop'])
on conflict (code) do nothing;

-- Demo venues (Baku). Their QR codes are generated automatically by trigger.
insert into public.venues (id, name, category, description, address, city, phone, opening_hours, latitude, longitude) values
  ('11111111-1111-4111-8111-111111111111', 'FUEL BAR Nizami', 'fitness_bar',
   'Protein shakes, cold-pressed juices and post-workout bowls. Home of the GYMFUEL free shake.',
   '28 Nizami St', 'Baku', '+994 12 555 01 01', 'Mon–Sun 08:00–23:00', 40.3777, 49.8436),
  ('22222222-2222-4222-8222-222222222222', 'IRON DISTRICT Gym', 'gym',
   'Strength-first gym with competition racks, deadlift platforms and a recovery zone.',
   '15 Khagani St', 'Baku', '+994 12 555 02 02', 'Mon–Sat 06:00–00:00, Sun 08:00–22:00', 40.3752, 49.8509),
  ('33333333-3333-4333-8333-333333333333', 'PULSE Fitness Club', 'fitness_club',
   'Premium fitness club with group classes, pool and performance coaching.',
   '90 Neftchilar Ave', 'Baku', '+994 12 555 03 03', 'Daily 07:00–23:00', 40.3689, 49.8370),
  ('44444444-4444-4444-8444-444444444444', 'STACKED Nutrition', 'supplement_store',
   'Sports nutrition store: proteins, creatine, electrolytes and expert advice.',
   '5 Rashid Behbudov St', 'Baku', '+994 12 555 04 04', 'Mon–Sun 10:00–21:00', 40.3801, 49.8473)
on conflict (id) do nothing;

-- First campaign: FREE PROTEIN SHAKE
insert into public.campaigns (id, name, description, starts_at, ends_at, per_user_limit,
                              first_platform_checkin_only, is_active) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'FREE PROTEIN SHAKE',
   'Complete your first check-in at a participating fitness bar and receive a free protein shake.',
   now() - interval '1 day', null, 1, true, true)
on conflict (id) do nothing;
insert into public.campaign_venues (campaign_id, venue_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111')
on conflict do nothing;

insert into public.rewards (id, title, description, reward_type, unlock_method, campaign_id,
                            eligibility_note, valid_days, per_user_limit) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'FREE PROTEIN SHAKE',
   'One signature protein shake of your choice. Show your reward QR code at the bar.',
   'free_product', 'checkin', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'New members only · first check-in at a participating fitness bar', 7, 1)
on conflict (id) do nothing;

-- Welcome campaign at the gym: 100 bonus points on the first visit
insert into public.campaigns (id, name, description, starts_at, per_user_limit, first_venue_visit_only, is_active) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'IRON WELCOME',
   'Visit IRON DISTRICT for the first time and get 100 bonus points.', now() - interval '1 day', 1, true, true)
on conflict (id) do nothing;
insert into public.campaign_venues (campaign_id, venue_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', '22222222-2222-4222-8222-222222222222')
on conflict do nothing;
insert into public.rewards (id, title, description, reward_type, unlock_method, campaign_id, bonus_points,
                            eligibility_note) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', '100 BONUS POINTS',
   'Instant 100 points on your first visit to IRON DISTRICT.', 'bonus_points', 'checkin',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 100, 'First visit to IRON DISTRICT')
on conflict (id) do nothing;

-- Points catalog
insert into public.rewards (id, title, description, reward_type, unlock_method, points_cost, venue_id,
                            min_level, valid_days, per_user_limit, total_quantity, eligibility_note) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3', 'FREE CREATINE SAMPLE',
   'A 5-serving creatine monohydrate sample pack.', 'sample', 'points', 50,
   '44444444-4444-4444-8444-444444444444', null, 14, 1, 500, 'Redeem at STACKED Nutrition'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4', 'FREE ELECTROLYTE DRINK AFTER YOUR WORKOUT',
   'An ice-cold electrolyte drink, on us.', 'special_offer', 'points', 80,
   '11111111-1111-4111-8111-111111111111', null, 7, 3, null, 'Redeem at FUEL BAR Nizami'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5', '20% OFF YOUR NEXT PURCHASE',
   '20% off any single purchase in store.', 'discount', 'points', 150,
   '44444444-4444-4444-8444-444444444444', 'silver', 30, 2, null, 'Silver level and above')
on conflict (id) do nothing;
