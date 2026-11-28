import { RewardsTabs, type CatalogItem, type OwnedItem } from "@/components/customer/rewards-tabs";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLevels, getVenuesWithPromos } from "@/lib/data";
import { nowMs } from "@/lib/format";
import type { Reward } from "@/lib/types";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.rewards") };
}

export default async function RewardsPage() {
  const { supabase, profile } = await requireUser("/rewards");
  const { t } = await getI18n();
  const [{ data: owned }, { venues, campaigns, rewards }, levels] = await Promise.all([
    supabase
      .from("user_rewards")
      .select("id, reward_id, status, unlocked_at, expires_at, redeemed_at, reward:rewards(*), venue:venues(name)")
      .eq("user_id", profile.id)
      .order("unlocked_at", { ascending: false }),
    getVenuesWithPromos(supabase),
    getLevels(supabase),
  ]);

  const now = nowMs();
  const ownedItems: OwnedItem[] = (owned ?? [])
    .filter((o) => (o.reward as unknown as Reward | null)?.reward_type !== "bonus_points")
    .map((o) => {
      const r = o.reward as unknown as Reward | null;
      const expired = o.status === "expired" || o.status === "revoked" || (o.status === "available" && new Date(o.expires_at).getTime() <= now);
      return {
        id: o.id,
        title: r?.title ?? t("rewards.fallbackTitle"),
        description: r?.description ?? "",
        type: r?.reward_type ?? "free_product",
        imageUrl: r?.image_url ?? null,
        venueName: (o.venue as unknown as { name: string } | null)?.name ?? t("rewards.anyVenue"),
        expiresAt: o.expires_at,
        redeemedAt: o.redeemed_at,
        status: o.status === "redeemed" ? "REDEEMED" : expired ? "EXPIRED" : "READY TO REDEEM",
      };
    });

  const ownedCount = (rewardId: string) => (owned ?? []).filter((o) => o.reward_id === rewardId).length;
  const levelMin = (code: string | null) => levels.find((l) => l.code === code)?.min_points ?? 0;
  const levelName = (code: string | null) => levels.find((l) => l.code === code)?.name ?? code ?? "";
  const venueName = (id: string | null) => venues.find((v) => v.id === id)?.name;

  const catalog: CatalogItem[] = rewards
    .filter((r) => ownedCount(r.id) < r.per_user_limit)
    .map((r) => {
      if (r.unlock_method === "points") {
        const levelOk = !r.min_level || profile.lifetime_points >= levelMin(r.min_level);
        const affordable = profile.points_balance >= r.points_cost;
        return {
          id: r.id, title: r.title, description: r.description, type: r.reward_type, imageUrl: r.image_url,
          pointsCost: r.points_cost, claimable: levelOk && affordable,
          status: levelOk && affordable ? "AVAILABLE" : "LOCKED",
          hint: !levelOk ? t("rewards.levelRequired", { level: levelName(r.min_level).toUpperCase() })
            : !affordable ? t("rewards.morePoints", { n: r.points_cost - profile.points_balance })
            : r.venue_id ? t("rewards.redeemAt", { venue: venueName(r.venue_id) ?? t("rewards.partnerVenue") }) : t("rewards.redeemAny"),
          expiresInfo: r.ends_at,
        } satisfies CatalogItem;
      }
      const campaign = campaigns.find((c) => c.id === r.campaign_id);
      const where = campaign
        ? venues.filter((v) => campaign.venueIds.includes(v.id)).map((v) => v.name).join(", ")
        : venueName(r.venue_id);
      return {
        id: r.id, title: r.title, description: r.description, type: r.reward_type, imageUrl: r.image_url,
        pointsCost: 0, claimable: false, status: "LOCKED",
        hint: r.eligibility_note || (where ? t("rewards.checkInAt", { venue: where }) : t("rewards.checkInAny")),
        expiresInfo: campaign?.ends_at ?? r.ends_at,
      } satisfies CatalogItem;
    });

  return (
    <>
      <PageTitle eyebrow={t("rewards.pointsEyebrow", { n: profile.points_balance })} title={t("nav.rewards")} subtitle={t("rewards.subtitle")} />
      <RewardsTabs owned={ownedItems} catalog={catalog} />
    </>
  );
}
