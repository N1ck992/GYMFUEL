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
