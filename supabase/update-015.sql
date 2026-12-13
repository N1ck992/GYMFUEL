-- =====================================================================
-- Recorded consent to personal data processing at registration.
-- =====================================================================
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
