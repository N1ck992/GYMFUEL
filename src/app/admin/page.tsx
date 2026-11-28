import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { BarChart } from "@/components/bar-chart";
import { Card, SectionTitle, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { seriesFor, type Overview } from "@/lib/admin-stats";
import { formatNumber } from "@/lib/format";

export const metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  const { supabase } = await requireRole(["super_admin"], "/admin");
  const { data } = await supabase.rpc("admin_overview", { p_days: 30 });
  const o = data as Overview;

  return (
    <>
      <AdminHeader title="Overview" subtitle="Last 30 days unless noted." />
      {o.security_events_24h > 0 && (
        <Link href="/admin/security" className="mb-6 flex items-center gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning">
          <ShieldAlert className="size-5" /> {o.security_events_24h} suspicious events in the last 24 hours — review
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Registered users" value={formatNumber(o.total_users)} hint={`+${o.new_users} this period`} />
        <Stat label="Active users" value={formatNumber(o.active_users)} hint="Checked in this period" />
        <Stat label="Partner venues" value={o.total_venues} hint={`${o.active_venues} active`} />
        <Stat label="Active campaigns" value={o.active_campaigns} accent />
        <Stat label="Total check-ins" value={formatNumber(o.total_checkins)} />
        <Stat label="Today's check-ins" value={formatNumber(o.today_checkins)} accent />
        <Stat label="Total redemptions" value={formatNumber(o.total_redemptions)} />
        <Stat label="Redemption rate" value={`${o.redemption_rate}%`} hint={`${o.period_redeemed} of ${o.period_unlocked} unlocked`} />
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        {([["User registrations", "registrations"], ["Check-ins", "checkins"], ["Reward redemptions", "redemptions"]] as const).map(([title, key]) => (
          <Card key={key} className="p-5">
            <SectionTitle>{title}</SectionTitle>
            <BarChart ariaLabel={`${title} per day, last 30 days`} data={seriesFor(o, key)} />
          </Card>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <SectionTitle>Top venues</SectionTitle>
          <Table head={["Venue", "Check-ins", "Customers", "Redeemed"]} empty={!o.top_venues.length}>
            {o.top_venues.slice(0, 8).map((v) => (
              <tr key={v.id}>
                <Td><Link href={`/admin/venues/${v.id}`} className="font-semibold hover:text-accent">{v.name}</Link></Td>
                <Td className="tabular-nums">{v.checkins}</Td><Td className="tabular-nums">{v.customers}</Td><Td className="tabular-nums">{v.redemptions}</Td>
              </tr>
            ))}
          </Table>
        </section>
        <section>
          <SectionTitle>Most popular rewards</SectionTitle>
          <Table head={["Reward", "Unlocked", "Redeemed"]} empty={!o.top_rewards.length}>
            {o.top_rewards.map((r) => (
              <tr key={r.id}><Td className="font-semibold">{r.title}</Td><Td className="tabular-nums">{r.unlocked}</Td><Td className="tabular-nums">{r.redeemed}</Td></tr>
            ))}
          </Table>
        </section>
      </div>
    </>
  );
}
