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
