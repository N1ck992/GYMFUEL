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
