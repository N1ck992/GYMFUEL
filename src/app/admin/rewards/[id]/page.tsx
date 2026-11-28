import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin/ui";
import { RewardForm } from "@/components/admin/reward-form";
import { Card } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { Reward } from "@/lib/types";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("rewards.metaTitle") };
}

export default async function AdminRewardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireRole(["super_admin"], `/admin/rewards/${id}`);
  const { t } = await getI18n();
  const [{ data: reward }, { data: venues }, { data: campaigns }, { data: levels }] = await Promise.all([
    id === "new" ? Promise.resolve({ data: null }) : supabase.from("rewards").select("*").eq("id", id).maybeSingle(),
    supabase.from("venues").select("id, name").order("name"),
    supabase.from("campaigns").select("id, name").order("created_at", { ascending: false }),
    supabase.from("membership_levels").select("code, name").order("min_points"),
  ]);
  if (id !== "new" && !reward) notFound();
  return (
    <>
      <AdminHeader title={reward ? (reward as Reward).title : t("admin.newReward")} />
      <Card className="p-6">
        <RewardForm reward={(reward as Reward) ?? undefined} venues={venues ?? []} campaigns={campaigns ?? []} levels={levels ?? []} />
      </Card>
    </>
  );
}
