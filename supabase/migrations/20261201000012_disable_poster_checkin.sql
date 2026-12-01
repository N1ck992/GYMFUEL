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
