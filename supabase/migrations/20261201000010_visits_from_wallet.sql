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
