export type UserRole = "customer" | "staff" | "super_admin";
export type VenueCategory =
  | "fitness_club" | "gym" | "fitness_bar" | "supplement_store" | "sports_recovery" | "wellness" | "other";
export type RewardType = "free_product" | "discount" | "bonus_points" | "special_offer" | "sample";
export type UnlockMethod = "checkin" | "points" | "manual";
export type UserRewardStatus = "available" | "redeemed" | "expired" | "revoked";

export interface Profile {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  avatar_url: string | null;
  role: UserRole;
  status: "active" | "suspended";
  points_balance: number;
  lifetime_points: number;
  level_code: string | null;
  referral_code: string;
  credits_balance: number;
  created_at: string;
}

export interface MembershipLevel {
  code: string;
  name: string;
  min_points: number;
  points_multiplier: number;
  color: string;
  perks: string[];
  points_per_scan?: number;
  perks_az?: string[];
  perks_en?: string[];
}

export interface Venue {
  id: string;
  name: string;
  category: VenueCategory;
  description: string;
  address: string;
  city: string;
  phone: string | null;
  opening_hours: string;
  logo_url: string | null;
  cover_url: string | null;
  latitude: number | null;
  longitude: number | null;
  status: "active" | "disabled";
  checkin_enabled: boolean;
  checkin_points_override: number | null;
  rating_avg: number;
  rating_count: number;
  created_at: string;
}

export interface Campaign {
  id: string;
  name: string;
  description: string;
  cover_url: string | null;
  starts_at: string;
  ends_at: string | null;
  max_participants: number | null;
  per_user_limit: number;
  first_platform_checkin_only: boolean;
  first_venue_visit_only: boolean;
  is_active: boolean;
  created_at: string;
}

export interface Reward {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  reward_type: RewardType;
  unlock_method: UnlockMethod;
  points_cost: number;
  bonus_points: number;
  campaign_id: string | null;
  venue_id: string | null;
  min_level: string | null;
  eligibility_note: string;
  valid_days: number;
  starts_at: string;
  ends_at: string | null;
  total_quantity: number | null;
  claimed_count: number;
  per_user_limit: number;
  is_active: boolean;
  created_at: string;
}

export interface UserReward {
  id: string;
  user_id: string;
  reward_id: string;
  campaign_id: string | null;
  venue_id: string | null;
  status: UserRewardStatus;
  unlocked_at: string;
  expires_at: string;
  redeemed_at: string | null;
}

export interface PlatformSettings {
  checkin_points: number;
  new_venue_bonus_points: number;
  checkin_rule: "rolling_window" | "calendar_day";
  checkin_cooldown_hours: number;
  daily_checkin_limit: number;
  weekly_checkin_limit: number;
  gps_enabled: boolean;
  gps_radius_m: number;
  referral_inviter_points: number;
  referral_invitee_points: number;
  points_per_portion: number;
  portion_limit_count: number;
  portion_limit_hours: number;
  reward_qr_ttl_minutes: number;
  timezone: string;
  test_payments_enabled: boolean;
  wallet_qr_ttl_minutes: number;
}

/** Shape returned by SECURITY DEFINER RPCs. */
export type RpcResult<T = Record<string, unknown>> = ({ ok: true } & T) | { ok: false; code: string; [k: string]: unknown };

export const VENUE_CATEGORIES: VenueCategory[] = [
  "fitness_club", "gym", "fitness_bar", "supplement_store", "sports_recovery", "wellness", "other",
];
export const REWARD_TYPES: RewardType[] = ["free_product", "discount", "bonus_points", "special_offer", "sample"];

export interface Product {
  id: string;
  name: string;
  description: string;
  image_url: string | null;
  available_all_venues: boolean;
  is_active: boolean;
  sort_order: number;
  jar_portions: number | null;
}

export interface ProductPackage {
  id: string;
  product_id: string;
  portions: number;
  price_azn: number;
  label: string;
  is_active: boolean;
  sort_order: number;
}

export interface CreditPackage {
  id: string;
  credits: number;
  bonus_credits: number;
  price_azn: number;
  label: string;
  is_active: boolean;
  sort_order: number;
}

export interface Trainer {
  id: string;
  venue_id: string;
  name: string;
  specialty: string;
  bio: string;
  photo_url: string | null;
  instagram: string | null;
  is_active: boolean;
  sort_order: number;
  rating_avg: number;
  rating_count: number;
}

export interface VenueItem {
  id: string;
  venue_id: string;
  name: string;
  price_credits: number;
  is_active: boolean;
  sort_order: number;
}

export interface Review {
  id: string;
  rating: number;
  comment: string;
  author: string;
  avatar_url: string | null;
  is_mine: boolean;
  created_at: string;
  updated_at: string;
}
