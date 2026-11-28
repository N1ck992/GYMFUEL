import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { RewardQr } from "@/components/customer/reward-qr";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import type { Reward } from "@/lib/types";

export async function generateMetadata() {
  return { title: (await getI18n()).t("rewards.metaTitle") };
}

export default async function RewardDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireUser(`/rewards/${id}`);
  const { t, rewardType } = await getI18n();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await supabase
    .from("user_rewards")
    .select("id, status, unlocked_at, expires_at, redeemed_at, reward:rewards(*), venue:venues(name, address)")
    .eq("id", id)
    .eq("user_id", profile.id)
    .maybeSingle();
  if (!data) notFound();
  const reward = data.reward as unknown as Reward;
  const venue = data.venue as unknown as { name: string; address: string } | null;

  return (
    <div>
      <Link href="/rewards" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted"><ArrowLeft className="size-4" /> {t("nav.rewards")}</Link>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">{rewardType(reward.reward_type)}</p>
      <h1 className="mt-1 font-display text-4xl font-black uppercase leading-[0.9]">{reward.title}</h1>
      {reward.description && <p className="mt-3 text-muted">{reward.description}</p>}
      <RewardQr
        userRewardId={data.id}
        initialStatus={data.status}
        expiresAt={data.expires_at}
        redeemedAt={data.redeemed_at}
        venueName={venue?.name ?? t("rewards.anyParticipating")}
        venueAddress={venue?.address}
      />
    </div>
  );
}
