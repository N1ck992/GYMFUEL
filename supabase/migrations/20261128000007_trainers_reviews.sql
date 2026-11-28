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
