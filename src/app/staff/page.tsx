import { ScanLine } from "lucide-react";
import { BarChart } from "@/components/bar-chart";
import { ButtonLink, Card, SectionTitle, Stat } from "@/components/ui";
import { requireStaff } from "@/lib/staff";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

type Stats = {
  ok: boolean; today_checkins: number; today_customers: number; today_points: number; today_redemptions: number;
  active_promotions: number; week: { day: string; checkins: number; redemptions: number }[];
};

export default async function StaffDashboard() {
  const { supabase, current, profile } = await requireStaff();
  const { data } = await supabase.rpc("staff_venue_stats", { p_venue_id: current!.venue.id });
  const s = data as Stats;
  const week = (s?.week ?? []).map((d) => ({
    label: new Date(d.day).toLocaleDateString("en-GB", { weekday: "short" }),
    tip: formatDate(d.day, { weekday: "short", year: undefined }),
    checkins: d.checkins, redemptions: d.redemptions,
  }));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">Hi {profile.first_name || "team"} · Today</p>
        <h1 className="mt-1 font-display text-5xl font-black uppercase leading-[0.9]">
          <span className="text-accent tabular-nums">{s?.today_checkins ?? 0}</span> check-ins
        </h1>
        <p className="mt-2 font-display text-xl font-black uppercase text-muted">{s?.today_redemptions ?? 0} rewards redeemed</p>
      </div>

      <ButtonLink href="/staff/scan" size="lg" className="h-20 w-full text-lg animate-glow">
        <ScanLine className="size-7" strokeWidth={2.5} /> Scan reward
      </ButtonLink>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Customers today" value={s?.today_customers ?? 0} />
        <Stat label="Points awarded" value={s?.today_points ?? 0} />
        <Stat label="Redemptions" value={s?.today_redemptions ?? 0} />
        <Stat label="Active promos" value={s?.active_promotions ?? 0} accent />
      </div>

      <section>
        <SectionTitle>Check-ins · last 7 days</SectionTitle>
        <Card className="p-4">
          <BarChart ariaLabel="Check-ins per day, last 7 days" data={week.map((w) => ({ label: w.label, tip: w.tip, value: w.checkins }))} />
        </Card>
      </section>
      <section>
        <SectionTitle>Redemptions · last 7 days</SectionTitle>
        <Card className="p-4">
          <BarChart ariaLabel="Reward redemptions per day, last 7 days" data={week.map((w) => ({ label: w.label, tip: w.tip, value: w.redemptions }))} />
        </Card>
      </section>
    </div>
  );
}
