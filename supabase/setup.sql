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


-- >>>>>>>>>> supabase/migrations/20261201000009_jar_portions.sql
-- Servings in one jar of a product (e.g. 74 for a 2.29 kg ON Gold Standard).
-- Lets the app show balances as jars ("2 jars · 148 portions") and packages as "1 jar".
alter table public.products
  add column if not exists jar_portions int check (jar_portions is null or jar_portions between 1 and 1000);


-- >>>>>>>>>> supabase/migrations/20261201000010_visits_from_wallet.sql
-- =====================================================================
-- GYMFUEL CLUB — visits are recorded when venue staff scan the member's QR
-- A portion handed out or credits charged at a venue counts as a visit
-- there (at most once per check-in cooldown per venue). The visit earns
-- bonus points (venue override or platform default × level multiplier),
-- a first-visit bonus, and activates a pending referral — the same rules
-- as the old poster QR check-in, which is no longer needed by members.
-- =====================================================================

create or replace function public.record_visit(p_user uuid, p_venue uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.platform_settings := public.gf_settings();
  v public.venues;
  v_last timestamptz;
  v_first_ever boolean;
  v_first_here boolean;
  v_mult numeric := 1;
  v_points int;
  v_total int := 0;
  v_checkin_id uuid;
  v_ref public.referrals;
begin
  select * into v from public.venues where id = p_venue;
  if not found then return null; end if;

  -- One visit per venue per cooldown window (or per calendar day).
  perform pg_advisory_xact_lock(hashtextextended('visit:' || p_user::text || ':' || p_venue::text, 0));
  select max(created_at) into v_last from public.check_ins where user_id = p_user and venue_id = p_venue;
  if v_last is not null then
    if s.checkin_rule = 'calendar_day' then
      if (v_last at time zone s.timezone)::date = (now() at time zone s.timezone)::date then return null; end if;
    elsif v_last > now() - make_interval(hours => s.checkin_cooldown_hours) then
      return null;
    end if;
  end if;

  v_first_ever := not exists (select 1 from public.check_ins where user_id = p_user);
  v_first_here := v_last is null;
  select coalesce(l.points_multiplier, 1) into v_mult
    from public.profiles p left join public.membership_levels l on l.code = p.level_code where p.id = p_user;
  v_points := round(coalesce(v.checkin_points_override, s.checkin_points) * coalesce(v_mult, 1));

  insert into public.check_ins (user_id, venue_id, points_earned)
  values (p_user, p_venue, 0) returning id into v_checkin_id;

  if v_points > 0 then
    insert into public.points_transactions (user_id, amount, tx_type, description, venue_id, check_in_id)
    values (p_user, v_points, 'checkin', 'Check-in at ' || v.name, v.id, v_checkin_id);
    v_total := v_total + v_points;
  end if;
  if v_first_here and s.new_venue_bonus_points > 0 then
    insert into public.points_transactions (user_id, amount, tx_type, description, venue_id, check_in_id)
    values (p_user, s.new_venue_bonus_points, 'new_venue_bonus', 'First visit bonus: ' || v.name, v.id, v_checkin_id);
    v_total := v_total + s.new_venue_bonus_points;
  end if;

  if v_first_ever then
    select * into v_ref from public.referrals where invitee_id = p_user and status = 'pending' for update;
    if found then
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
        values (p_user, s.referral_invitee_points, 'referral', 'Welcome referral bonus', v_checkin_id);
        v_total := v_total + s.referral_invitee_points;
      end if;
    end if;
  end if;

  update public.check_ins set points_earned = v_total where id = v_checkin_id;
  if v_total > 0 then
    perform public.notify(p_user, 'check_in', 'Check-in complete',
      'You earned ' || v_total || ' points at ' || v.name || '.', '/bonus', v_checkin_id);
  end if;
  return v_checkin_id;
end $$;
revoke all on function public.record_visit(uuid, uuid) from public, anon, authenticated;

create or replace function public.visit_from_portion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'redeem' and new.venue_id is not null then
    perform public.record_visit(new.user_id, new.venue_id);
  end if;
  return new;
end $$;
revoke all on function public.visit_from_portion() from public, anon, authenticated;

create or replace function public.visit_from_credits()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'spend' and new.venue_id is not null then
    perform public.record_visit(new.user_id, new.venue_id);
  end if;
  return new;
end $$;
revoke all on function public.visit_from_credits() from public, anon, authenticated;

drop trigger if exists trg_portion_visit on public.portion_transactions;
create trigger trg_portion_visit after insert on public.portion_transactions
  for each row execute function public.visit_from_portion();
drop trigger if exists trg_credit_visit on public.credit_transactions;
create trigger trg_credit_visit after insert on public.credit_transactions
  for each row execute function public.visit_from_credits();

grant execute on function public.record_visit(uuid, uuid) to service_role;

-- >>>>>>>>>> supabase/migrations/20261201000011_security_hardening.sql
-- =====================================================================
-- GYMFUEL CLUB — security hardening
--  1. Login / sign-up throttling (per email and per client IP), used by the
--     server actions through the service role.
--  2. Least privilege: anonymous visitors can no longer call app functions
--     (except the few the public pages and RLS policies need); no TRUNCATE /
--     REFERENCES / TRIGGER for API roles; future functions are not callable
--     by anon unless granted.
--  3. Trainer ratings can only change through reviews (managers can't edit them).
--  4. Profile avatar must live in the user's own storage folder.
--  5. No SVG uploads in the media bucket (SVG can carry scripts).
-- =====================================================================

-- 1. Auth throttling ----------------------------------------------------
create table if not exists public.auth_attempts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('login_email', 'login_ip', 'signup_ip', 'reset_ip')),
  key text not null check (char_length(key) <= 320),
  created_at timestamptz not null default now()
);
create index if not exists auth_attempts_idx on public.auth_attempts (kind, key, created_at desc);
alter table public.auth_attempts enable row level security;
revoke all on public.auth_attempts from public, anon, authenticated;
grant all on public.auth_attempts to service_role;

-- Returns the number of seconds to wait (0 = allowed) for one bucket.
create or replace function public.auth_throttle_wait(p_kind text, p_key text, p_max int, p_window interval)
returns int language plpgsql security definer set search_path = '' as $$
declare v_count int; v_oldest timestamptz;
begin
  if p_key is null or p_key = '' then return 0; end if;
  select count(*), min(created_at) into v_count, v_oldest from (
    select created_at from public.auth_attempts
     where kind = p_kind and key = p_key and created_at > now() - p_window
     order by created_at desc limit p_max
  ) x;
  if v_count < p_max then return 0; end if;
  return greatest(1, ceil(extract(epoch from (v_oldest + p_window - now())))::int);
end $$;

-- Login: 5 failed attempts per email / 15 min, 20 per IP / 15 min.
create or replace function public.auth_login_check(p_email text, p_ip text)
returns int language sql security definer set search_path = '' as $$
  select greatest(
    public.auth_throttle_wait('login_email', lower(p_email), 5, interval '15 minutes'),
    public.auth_throttle_wait('login_ip', p_ip, 20, interval '15 minutes'));
$$;

create or replace function public.auth_login_failed(p_email text, p_ip text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.auth_attempts (kind, key) values ('login_email', lower(left(p_email, 320)));
  if coalesce(p_ip, '') <> '' then
    insert into public.auth_attempts (kind, key) values ('login_ip', left(p_ip, 64));
  end if;
  if (select count(*) from public.auth_attempts where kind = 'login_email' and key = lower(p_email)
        and created_at > now() - interval '15 minutes') = 5 then
    insert into public.security_events (event_type, severity, details)
    values ('login_locked', 'medium', jsonb_build_object('email', lower(p_email), 'ip', p_ip));
  end if;
  delete from public.auth_attempts where created_at < now() - interval '1 day';
end $$;

create or replace function public.auth_login_succeeded(p_email text)
returns void language sql security definer set search_path = '' as $$
  delete from public.auth_attempts where kind = 'login_email' and key = lower(p_email);
$$;

-- Sign-ups and password-reset emails: 5 per IP per hour (counted on every try).
create or replace function public.auth_ip_action(p_kind text, p_ip text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_wait int;
begin
  if p_kind not in ('signup_ip', 'reset_ip') then raise exception 'bad kind'; end if;
  if coalesce(p_ip, '') = '' then return 0; end if;
  v_wait := public.auth_throttle_wait(p_kind, p_ip, 5, interval '1 hour');
  if v_wait = 0 then insert into public.auth_attempts (kind, key) values (p_kind, left(p_ip, 64)); end if;
  return v_wait;
end $$;

revoke all on function public.auth_throttle_wait(text, text, int, interval) from public, anon, authenticated;
revoke all on function public.auth_login_check(text, text) from public, anon, authenticated;
revoke all on function public.auth_login_failed(text, text) from public, anon, authenticated;
revoke all on function public.auth_login_succeeded(text) from public, anon, authenticated;
revoke all on function public.auth_ip_action(text, text) from public, anon, authenticated;
grant execute on function public.auth_login_check(text, text) to service_role;
grant execute on function public.auth_login_failed(text, text) to service_role;
grant execute on function public.auth_login_succeeded(text) to service_role;
grant execute on function public.auth_ip_action(text, text) to service_role;

-- 2. Least privilege ----------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, has_function_privilege('authenticated', p.oid, 'execute') as auth_ok
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
  loop
    if f.auth_ok then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;

-- Needed by anonymous visitors: RLS helpers used in public SELECT policies,
-- the venue landing page and public review lists.
grant execute on function public.is_super_admin() to anon;
grant execute on function public.is_venue_staff(uuid) to anon;
grant execute on function public.is_venue_manager(uuid) to anon;
grant execute on function public.preview_venue(text) to anon;
grant execute on function public.get_venue_reviews(uuid, int) to anon;

alter default privileges in schema public revoke execute on functions from public, anon;

do $$
declare t record;
begin
  for t in select c.oid::regclass as tbl from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format('revoke truncate, references, trigger on %s from anon, authenticated', t.tbl);
  end loop;
end $$;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

-- 3. Trainer ratings are computed from reviews only ----------------------
revoke insert, update on public.trainers from authenticated;
grant insert (id, venue_id, name, specialty, bio, instagram, photo_url, is_active, sort_order)
  on public.trainers to authenticated;
grant update (venue_id, name, specialty, bio, instagram, photo_url, is_active, sort_order, updated_at)
  on public.trainers to authenticated;

-- 4. Avatar must be in the user's own folder of the avatars bucket ------
create or replace function public.check_avatar_url()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.avatar_url is not null and new.avatar_url is distinct from old.avatar_url
     and position('/storage/v1/object/public/avatars/' || new.id::text || '/' in new.avatar_url) = 0 then
    raise exception 'avatar_url must point to your own avatar folder' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists trg_check_avatar_url on public.profiles;
revoke all on function public.check_avatar_url() from public, anon, authenticated;
create trigger trg_check_avatar_url before update of avatar_url on public.profiles
  for each row execute function public.check_avatar_url();

-- 5. No SVG uploads ------------------------------------------------------
update storage.buckets set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'] where id = 'media';

-- >>>>>>>>>> supabase/migrations/20261201000012_disable_poster_checkin.sql
-- =====================================================================
-- GYMFUEL CLUB — poster (venue) QR check-ins are switched off.
-- Visits and bonus points come only from staff scanning the member's QR
-- (see 20261201000010_visits_from_wallet.sql). A printed poster could be
-- photographed and shared, so it is no longer a way to earn points.
-- =====================================================================

create or replace function public.perform_check_in(
  p_code text, p_lat double precision default null, p_lng double precision default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return jsonb_build_object('ok', false, 'code', 'CHECKIN_DISABLED');
end $$;
revoke all on function public.perform_check_in(text, double precision, double precision) from public, anon;
grant execute on function public.perform_check_in(text, double precision, double precision) to authenticated;

-- New venues no longer get a poster QR.
create or replace function public.handle_new_venue()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' then
    insert into public.notifications (user_id, kind, title, body, link, ref_id)
    select p.id, 'new_venue', 'New venue: ' || new.name,
           'A new partner venue joined GYMFUEL CLUB. Check in to earn points.',
           '/venues/' || new.id, new.id
    from public.profiles p where p.role = 'customer' and p.status = 'active';
  end if;
  return new;
end $$;

-- Existing poster QRs stop working.
update public.venue_qr_codes set is_active = false, revoked_at = coalesce(revoked_at, now()) where is_active;

-- >>>>>>>>>> supabase/migrations/20261201000013_level_perks_i18n.sql
-- =====================================================================
-- GYMFUEL CLUB — level perks: Russian is the main language (perks),
-- with optional Azerbaijani (perks_az) and English (perks_en) versions.
-- Members see their language and fall back to Russian.
-- =====================================================================
alter table public.membership_levels
  add column if not exists perks_az text[] not null default '{}',
  add column if not exists perks_en text[] not null default '{}';
grant select (perks_az, perks_en) on public.membership_levels to anon, authenticated;
grant insert (perks_az, perks_en), update (perks_az, perks_en) on public.membership_levels to authenticated;

update public.membership_levels l set perks = v.ru, perks_az = v.az, perks_en = v.en
from (values
  ('bronze', array['Баллы за каждый визит в заведение-партнёр'],
             array['Hər tərəfdaş məkana ziyarətə görə xal'],
             array['Points for every visit to a partner venue']),
  ('silver', array['+10% баллов за каждый визит', 'Предложения только для Silver'],
             array['Hər ziyarətə +10% xal', 'Yalnız Silver üçün təkliflər'],
             array['+10% points on every visit', 'Silver-only offers']),
  ('gold',   array['+25% баллов за каждый визит', 'Эксклюзивные награды', 'Ранний доступ к акциям'],
             array['Hər ziyarətə +25% xal', 'Eksklüziv mükafatlar', 'Aksiyalara erkən giriş'],
             array['+25% points on every visit', 'Exclusive rewards', 'Early access to campaigns']),
  ('elite',  array['+50% баллов за каждый визит', 'Награды только для Elite', 'Первый доступ ко всем новинкам'],
             array['Hər ziyarətə +50% xal', 'Yalnız Elite üçün mükafatlar', 'Bütün yeniliklərə ilk giriş'],
             array['+50% points on every visit', 'Elite-only rewards', 'First access to every drop'])
) as v(code, ru, az, en)
where l.code = v.code
  and l.perks = case v.code
    when 'bronze' then array['Earn points at every partner venue']
    when 'silver' then array['+10% points on every check-in', 'Silver-only offers']
    when 'gold'   then array['+25% points on every check-in', 'Exclusive rewards', 'Early access to campaigns']
    else array['+50% points on every check-in', 'Elite-only rewards', 'First access to every drop'] end;

-- >>>>>>>>>> supabase/migrations/20261202000014_one_currency_points.sql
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

-- >>>>>>>>>> supabase/migrations/20261202000015_support_chat.sql
-- Support chat: one conversation per member with the club admins.
create table if not exists public.support_threads (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  admin_unread boolean not null default false,
  user_unread boolean not null default false,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists support_threads_inbox_idx on public.support_threads (admin_unread desc, last_message_at desc);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  thread_user_id uuid not null references public.support_threads (user_id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  from_admin boolean not null default false,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists support_messages_thread_idx on public.support_messages (thread_user_id, created_at);

alter table public.support_threads enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_threads, public.support_messages from anon, authenticated;
grant select on public.support_threads, public.support_messages to authenticated;

drop policy if exists support_threads_read on public.support_threads;
create policy support_threads_read on public.support_threads for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());
drop policy if exists support_messages_read on public.support_messages;
create policy support_messages_read on public.support_messages for select to authenticated
  using (thread_user_id = auth.uid() or public.is_super_admin());

-- Member sends a message (max 20 per hour).
create or replace function public.support_send(p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_name text;
begin
  if v_user is null then return jsonb_build_object('ok', false, 'code', 'NOT_AUTHENTICATED'); end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then return jsonb_build_object('ok', false, 'code', 'INVALID_MESSAGE'); end if;
  if (select count(*) from support_messages where author_id = v_user and created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'code', 'RATE_LIMITED');
  end if;
  insert into support_threads (user_id, status, admin_unread, last_message_at)
  values (v_user, 'open', true, now())
  on conflict (user_id) do update set status = 'open', admin_unread = true, last_message_at = now();
  insert into support_messages (thread_user_id, author_id, from_admin, body) values (v_user, v_user, false, v_body);
  select trim(first_name || ' ' || last_name) into v_name from profiles where id = v_user;
  -- Notify admins once per unanswered burst.
  insert into notifications (user_id, kind, title, body, link, ref_id)
  select p.id, 'support_new', 'Support: ' || coalesce(v_name, ''), left(v_body, 140), '/admin/support/' || v_user, v_user
  from profiles p
  where p.role = 'super_admin'
    and not exists (select 1 from notifications n where n.user_id = p.id and n.kind = 'support_new' and n.ref_id = v_user and not n.is_read);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.support_mark_read()
returns void language sql security definer set search_path = public as $$
  update support_threads set user_unread = false where user_id = auth.uid() and user_unread;
$$;

-- Admin replies.
create or replace function public.admin_support_reply(p_user uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_body text := btrim(coalesce(p_body, ''));
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then return jsonb_build_object('ok', false, 'code', 'INVALID_MESSAGE'); end if;
  if not exists (select 1 from support_threads where user_id = p_user) then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  insert into support_messages (thread_user_id, author_id, from_admin, body) values (p_user, auth.uid(), true, v_body);
  update support_threads set status = 'answered', admin_unread = false, user_unread = true, last_message_at = now() where user_id = p_user;
  insert into notifications (user_id, kind, title, body, link, ref_id)
  values (p_user, 'support_reply', 'Support replied', left(v_body, 140), '/support', p_user);
  update notifications set is_read = true where kind = 'support_new' and ref_id = p_user and not is_read;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_support_set_status(p_user uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then return jsonb_build_object('ok', false, 'code', 'FORBIDDEN'); end if;
  if p_status not in ('open', 'answered', 'closed') then return jsonb_build_object('ok', false, 'code', 'INVALID'); end if;
  update support_threads set status = p_status, admin_unread = case when p_status = 'closed' then false else admin_unread end where user_id = p_user;
  if p_status = 'closed' then update notifications set is_read = true where kind = 'support_new' and ref_id = p_user and not is_read; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_support_mark_read(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then return; end if;
  update support_threads set admin_unread = false where user_id = p_user and admin_unread;
end $$;

revoke execute on function public.support_send(text), public.support_mark_read(), public.admin_support_reply(uuid, text),
  public.admin_support_set_status(uuid, text), public.admin_support_mark_read(uuid) from public, anon;
grant execute on function public.support_send(text), public.support_mark_read(), public.admin_support_reply(uuid, text),
  public.admin_support_set_status(uuid, text), public.admin_support_mark_read(uuid) to authenticated;

notify pgrst, 'reload schema';

-- >>>>>>>>>> supabase/migrations/20261202000016_points_exchange_portion_limit.sql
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

-- >>>>>>>>>> supabase/migrations/20261203000017_share_portions.sql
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

-- >>>>>>>>>> supabase/migrations/20261205000018_venue_admin_only.sql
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

-- >>>>>>>>>> supabase/migrations/20261213000019_personal_data_consent.sql
-- Registration: separate, recorded consent to personal data processing
-- (Law of the Republic of Azerbaijan "On Personal Data").
alter table public.profiles add column if not exists personal_data_consent_at timestamptz;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
                               referral_code, level_code, terms_accepted_at, personal_data_consent_at)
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
    case when (meta ->> 'terms_accepted') = 'true' then now() end,
    case when (meta ->> 'personal_data_consent') = 'true' then now() end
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
end $function$;

-- >>>>>>>>>> supabase/seed.sql
-- =====================================================================
-- GYMFUEL CLUB — default configuration + demo data
-- Safe to run once on a fresh database (after migrations).
-- =====================================================================

insert into public.platform_settings (id) values (true) on conflict (id) do nothing;

insert into public.membership_levels (code, name, min_points, points_multiplier, points_per_scan, color, perks, perks_az, perks_en) values
  ('bronze', 'Bronze', 0,    1.00, 1, '#C98B5A', array['+1 балл за каждую порцию'], array['Hər porsiyaya +1 xal'], array['+1 point for every portion']),
  ('silver', 'Silver', 100,  1.10, 2, '#C9D1D6', array['+2 балла за каждую порцию', 'Предложения только для Silver'], array['Hər porsiyaya +2 xal', 'Yalnız Silver üçün təkliflər'], array['+2 points for every portion', 'Silver-only offers']),
  ('gold',   'Gold',   500,  1.25, 3, '#F2C14E', array['+3 балла за каждую порцию', 'Эксклюзивные награды', 'Ранний доступ к акциям'], array['Hər porsiyaya +3 xal', 'Eksklüziv mükafatlar', 'Aksiyalara erkən giriş'], array['+3 points for every portion', 'Exclusive rewards', 'Early access to campaigns']),
  ('elite',  'Elite',  1000, 1.50, 4, '#C6FF45', array['+4 балла за каждую порцию', 'Награды только для Elite', 'Первый доступ ко всем новинкам'], array['Hər porsiyaya +4 xal', 'Yalnız Elite üçün mükafatlar', 'Bütün yeniliklərə ilk giriş'], array['+4 points for every portion', 'Elite-only rewards', 'First access to every drop'])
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

-- =====================================================================
-- Commerce demo catalog: protein products, packages, credits, venue menus
-- =====================================================================
insert into public.products (id, name, description, image_url, available_all_venues, sort_order) values
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'Optimum Nutrition Gold Standard 100% Whey',
   'Double Rich Chocolate · 2.29 kg (5.05 lb) jar, 74 servings · 24 g protein per serving. Shaken at the bar with water or milk.', '/products/on-gold-standard-whey.webp', true, 1),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 'Dymatize ISO100 Whey Isolate',
   '2.27 kg (5 lb) jar · 25 g protein per serving, hydrolyzed whey isolate. Shaken at the bar with water or milk.', '/products/isolate-blue.svg', true, 2)
on conflict (id) do nothing;
insert into public.product_packages (product_id, portions, price_azn, label, sort_order)
select p.id, x.portions, x.price, x.label, x.sort
from public.products p
cross join (values (1, 6.00, '', 1), (5, 27.00, '-10%', 2), (10, 50.00, '-17%', 3)) as x(portions, price, label, sort)
where p.id in ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2')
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

-- Shop starts with a single product; the isolate stays as an inactive example.
update public.products set is_active = false where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';

-- ON Gold Standard is sold by the jar: 1 jar = 74 portions for 190 ₼.
update public.products set jar_portions = 74 where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
update public.product_packages set is_active = false where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
insert into public.product_packages (product_id, portions, price_azn, label, sort_order, is_active)
values ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 74, 190.00, '', 1, true);
