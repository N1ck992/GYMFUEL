-- =====================================================================
-- GYMFUEL CLUB — support chat (members ↔ admins)
-- =====================================================================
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
