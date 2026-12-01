import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Campaign, MembershipLevel, Profile, Reward, Venue } from "@/lib/types";

export async function getLevels(supabase: SupabaseClient) {
  const { data } = await supabase.from("membership_levels").select("*").order("min_points");
  return (data ?? []) as MembershipLevel[];
}

export function levelInfo(profile: Pick<Profile, "lifetime_points" | "level_code">, levels: MembershipLevel[]) {
  const sorted = [...levels].sort((a, b) => a.min_points - b.min_points);
  const current =
    sorted.find((l) => l.code === profile.level_code) ??
    [...sorted].reverse().find((l) => l.min_points <= profile.lifetime_points) ??
    sorted[0] ?? { code: "bronze", name: "Bronze", min_points: 0, points_multiplier: 1, color: "#C98B5A", perks: [] };
  const next = sorted.find((l) => l.min_points > current.min_points) ?? null;
  const progress = next
    ? Math.min(1, Math.max(0, (profile.lifetime_points - current.min_points) / (next.min_points - current.min_points)))
    : 1;
  return { current, next, progress, toNext: next ? Math.max(0, next.min_points - profile.lifetime_points) : 0 };
}

export type VenueWithPromos = Venue & {
  rewardCount: number;
  campaignCount: number;
  rewardTitles: string[];
};

function isLive(item: { starts_at: string; ends_at: string | null }) {
  const now = Date.now();
  return new Date(item.starts_at).getTime() <= now && (!item.ends_at || new Date(item.ends_at).getTime() > now);
}

/** Active venues decorated with the promotions that apply to them (RLS returns only active catalog rows). */
export async function getVenuesWithPromos(supabase: SupabaseClient): Promise<{
  venues: VenueWithPromos[];
  campaigns: (Campaign & { venueIds: string[] })[];
  rewards: Reward[];
}> {
  const [{ data: venues }, { data: rewards }, { data: campaigns }, { data: links }] = await Promise.all([
    supabase.from("venues").select("*").eq("status", "active").order("created_at", { ascending: false }),
    supabase.from("rewards").select("*").eq("is_active", true),
    supabase.from("campaigns").select("*").eq("is_active", true),
    supabase.from("campaign_venues").select("campaign_id, venue_id"),
  ]);
  const liveCampaigns = ((campaigns ?? []) as Campaign[]).filter(isLive).map((c) => ({
    ...c,
    venueIds: (links ?? []).filter((l) => l.campaign_id === c.id).map((l) => l.venue_id as string),
  }));
  const liveRewards = ((rewards ?? []) as Reward[]).filter(isLive).filter(
    (r) => r.total_quantity === null || r.claimed_count < r.total_quantity,
  );

  const decorated = ((venues ?? []) as Venue[]).map((v) => {
    const campaignIds = liveCampaigns.filter((c) => c.venueIds.includes(v.id)).map((c) => c.id);
    const vr = liveRewards.filter((r) => {
      if (r.venue_id && r.venue_id !== v.id) return false;
      if (r.unlock_method === "checkin") {
        return r.campaign_id ? campaignIds.includes(r.campaign_id) : r.venue_id === v.id;
      }
      return r.venue_id === v.id;
    });
    return { ...v, rewardCount: vr.length, campaignCount: campaignIds.length, rewardTitles: vr.map((r) => r.title) };
  });
  return { venues: decorated, campaigns: liveCampaigns, rewards: liveRewards };
}

/** Level perks in the member's language; Russian (`perks`) is the main version. */
export function levelPerks(level: Pick<MembershipLevel, "perks" | "perks_az" | "perks_en">, locale: string) {
  const localized = locale === "az" ? level.perks_az : locale === "en" ? level.perks_en : undefined;
  return localized?.length ? localized : level.perks;
}
