import { ScanLine } from "lucide-react";
import { BarChart } from "@/components/bar-chart";
import { ButtonLink, Card, SectionTitle, Stat } from "@/components/ui";
import { requireStaff } from "@/lib/staff";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("staffNav.dashboard") };
}
export const dynamic = "force-dynamic";

type Stats = {
  ok: boolean; today_checkins: number; today_customers: number; today_points: number; today_redemptions: number;
  active_promotions: number; week: { day: string; checkins: number; redemptions: number }[];
};

export default async function StaffDashboard() {
  const { supabase, current, profile } = await requireStaff();
  const { t, weekday, date } = await getI18n();
  const { data } = await supabase.rpc("staff_venue_stats", { p_venue_id: current!.venue.id });
  const s = data as Stats;
  const week = (s?.week ?? []).map((d) => ({
    label: weekday(`${d.day}T12:00:00Z`),
    tip: date(`${d.day}T12:00:00Z`, { weekday: true, year: false }),
    checkins: d.checkins, redemptions: d.redemptions,
  }));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">{t("staff.hiToday", { name: profile.first_name || t("staff.team") })}</p>
        <h1 className="mt-1 font-display text-5xl font-black uppercase leading-[0.9]">
          <span className="text-accent tabular-nums">{s?.today_checkins ?? 0}</span> {t("staff.checkins")}
        </h1>
        <p className="mt-2 font-display text-xl font-black uppercase text-muted">{t("staff.rewardsRedeemed", { n: s?.today_redemptions ?? 0 })}</p>
      </div>

      <ButtonLink href="/staff/scan" size="lg" className="h-20 w-full text-lg animate-glow">
        <ScanLine className="size-7" strokeWidth={2.5} /> {t("staff.scanReward")}
      </ButtonLink>

      <div className="grid grid-cols-2 gap-3">
        <Stat label={t("staff.customersToday")} value={s?.today_customers ?? 0} />
        <Stat label={t("staff.pointsAwarded")} value={s?.today_points ?? 0} />
        <Stat label={t("staff.redemptions")} value={s?.today_redemptions ?? 0} />
        <Stat label={t("staff.activePromos")} value={s?.active_promotions ?? 0} accent />
      </div>

      <section>
        <SectionTitle>{t("staff.checkinsWeek")}</SectionTitle>
        <Card className="p-4">
          <BarChart ariaLabel={t("staff.checkinsWeek")} data={week.map((w) => ({ label: w.label, tip: w.tip, value: w.checkins }))} />
        </Card>
      </section>
      <section>
        <SectionTitle>{t("staff.redemptionsWeek")}</SectionTitle>
        <Card className="p-4">
          <BarChart ariaLabel={t("staff.redemptionsWeek")} data={week.map((w) => ({ label: w.label, tip: w.tip, value: w.redemptions }))} />
        </Card>
      </section>
    </div>
  );
}
