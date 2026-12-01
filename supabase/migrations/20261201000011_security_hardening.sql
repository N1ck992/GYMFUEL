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
