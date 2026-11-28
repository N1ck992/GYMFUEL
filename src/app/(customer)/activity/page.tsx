import { ActivityTabs } from "@/components/customer/activity-tabs";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("home.myActivity") };
}

export default async function ActivityPage() {
  const { supabase, profile } = await requireUser("/activity");
  const { t } = await getI18n();
  const [{ data: visits }, { data: ledger }] = await Promise.all([
    supabase.from("check_ins").select("id, created_at, points_earned, venue:venues(id, name, category)")
      .eq("user_id", profile.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("points_transactions").select("id, amount, tx_type, description, created_at")
      .eq("user_id", profile.id).order("created_at", { ascending: false }).limit(200),
  ]);
  return (
    <>
      <PageTitle eyebrow={t("activity.lifetime", { n: profile.lifetime_points })} title={t("home.myActivity")} />
      <ActivityTabs
        visits={(visits ?? []).map((v) => ({
          id: v.id, created_at: v.created_at, points: v.points_earned,
          venue: (v.venue as unknown as { id: string; name: string } | null)?.name ?? t("checkin.venue"),
          venueId: (v.venue as unknown as { id: string } | null)?.id,
        }))}
        ledger={ledger ?? []}
      />
    </>
  );
}
