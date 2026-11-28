import { Coins, CupSoda, ScanLine } from "lucide-react";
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
type Wallet = { ok: boolean; today_portions: number; today_credits: number; week: { day: string; portions: number; credits: number }[] };

export default async function StaffDashboard() {
  const { supabase, current, profile } = await requireStaff();
  const { t, weekday, date } = await getI18n();
  const [{ data }, { data: w }] = await Promise.all([
    supabase.rpc("staff_venue_stats", { p_venue_id: current!.venue.id }),
    supabase.rpc("staff_wallet_stats", { p_venue_id: current!.venue.id }),
  ]);
  const s = data as Stats;
  const wallet = w as Wallet;
  const label = (day: string) => weekday(`${day}T12:00:00Z`);
  const tip = (day: string) => date(`${day}T12:00:00Z`, { weekday: true, year: false });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">{t("staff.hiToday", { name: profile.first_name || t("staff.team") })}</p>
        <h1 className="mt-1 font-display text-5xl font-black uppercase leading-[0.9]">
          <span className="text-accent tabular-nums">{wallet?.today_portions ?? 0}</span> {t("staff.portionsToday")}
        </h1>
        <p className="mt-2 font-display text-xl font-black uppercase text-muted">{t("staff.creditsToday", { n: wallet?.today_credits ?? 0 })}</p>
      </div>

      <ButtonLink href="/staff/scan" size="lg" className="h-20 w-full text-lg animate-glow">
        <ScanLine className="size-7" strokeWidth={2.5} /> {t("staff.scanClient")}
      </ButtonLink>

      <div className="grid grid-cols-2 gap-3">
        <Stat label={t("staff.portionsGiven")} value={<span className="inline-flex items-center gap-2"><CupSoda className="size-6 text-accent" />{wallet?.today_portions ?? 0}</span>} />
        <Stat label={t("staff.creditsCollected")} value={<span className="inline-flex items-center gap-2"><Coins className="size-6 text-warning" />{wallet?.today_credits ?? 0}</span>} />
        <Stat label={t("staff.checkinsToday")} value={s?.today_checkins ?? 0} />
        <Stat label={t("staff.customersToday")} value={s?.today_customers ?? 0} />
      </div>

      <section>
        <SectionTitle>{t("staff.portionsWeek")}</SectionTitle>
        <Card className="p-4">
          <BarChart ariaLabel={t("staff.portionsWeek")} data={(wallet?.week ?? []).map((d) => ({ label: label(d.day), tip: tip(d.day), value: d.portions }))} />
        </Card>
      </section>
      <section>
        <SectionTitle>{t("staff.creditsWeek")}</SectionTitle>
        <Card className="p-4">
          <BarChart ariaLabel={t("staff.creditsWeek")} data={(wallet?.week ?? []).map((d) => ({ label: label(d.day), tip: tip(d.day), value: d.credits }))} />
        </Card>
      </section>
      <section>
        <SectionTitle>{t("staff.checkinsWeek")}</SectionTitle>
        <Card className="p-4">
          <BarChart ariaLabel={t("staff.checkinsWeek")} data={(s?.week ?? []).map((d) => ({ label: label(d.day), tip: tip(d.day), value: d.checkins }))} />
        </Card>
      </section>
    </div>
  );
}
