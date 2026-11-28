import Link from "next/link";
import { clsx } from "clsx";
import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { BarChart } from "@/components/bar-chart";
import { Badge, Card, SectionTitle, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { seriesFor, type Overview } from "@/lib/admin-stats";
import { formatNumber } from "@/lib/format";

export const metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

const RANGES = [7, 30, 90] as const;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { days: raw } = await searchParams;
  const days = RANGES.includes(Number(raw) as 7) ? Number(raw) : 30;
  const { supabase } = await requireRole(["super_admin"], "/admin/analytics");
  const { data } = await supabase.rpc("admin_overview", { p_days: days });
  const o = data as Overview;
  const returningRate = o.unique_visitors ? Math.round((o.returning_visitors / o.unique_visitors) * 100) : 0;

  return (
    <>
      <AdminHeader
        title="Analytics"
        subtitle={`Last ${days} days · live data`}
        action={
          <div className="flex rounded-xl border border-line bg-card p-1" role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <Link key={r} href={`/admin/analytics?days=${r}`} aria-current={r === days ? "true" : undefined}
                className={clsx("rounded-lg px-4 py-2 text-xs font-bold uppercase", r === days ? "bg-accent text-accent-ink" : "text-muted")}>
                {r}d
              </Link>
            ))}
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Registrations" value={formatNumber(o.new_users)} />
        <Stat label="Active users" value={formatNumber(o.active_users)} />
        <Stat label="Check-ins" value={formatNumber(o.period_checkins)} />
        <Stat label="Unique visitors" value={formatNumber(o.unique_visitors)} />
        <Stat label="Returning visitors" value={formatNumber(o.returning_visitors)} hint={`${returningRate}% of visitors`} />
        <Stat label="Rewards unlocked" value={formatNumber(o.period_unlocked)} />
        <Stat label="Rewards redeemed" value={formatNumber(o.period_redeemed)} />
        <Stat label="Redemption rate" value={`${o.redemption_rate}%`} accent />
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        {([["Registrations", "registrations"], ["Check-ins", "checkins"], ["Redemptions", "redemptions"]] as const).map(([t, k]) => (
          <Card key={k} className="p-5"><SectionTitle>{t} per day</SectionTitle><BarChart ariaLabel={`${t} per day`} data={seriesFor(o, k)} /></Card>
        ))}
      </div>

      <section className="mt-8">
        <SectionTitle>Venue performance</SectionTitle>
        <Table head={["Venue", "Status", "Check-ins", "Unique customers", "Redemptions"]} empty={!o.top_venues.length}>
          {o.top_venues.map((v) => (
            <tr key={v.id}>
              <Td><Link href={`/admin/venues/${v.id}`} className="font-semibold hover:text-accent">{v.name}</Link></Td>
              <Td><Badge tone={v.status === "active" ? "success" : "error"}>{v.status}</Badge></Td>
              <Td className="tabular-nums">{v.checkins}</Td><Td className="tabular-nums">{v.customers}</Td><Td className="tabular-nums">{v.redemptions}</Td>
            </tr>
          ))}
        </Table>
      </section>

      <section className="mt-8">
        <SectionTitle>Campaign performance (all time)</SectionTitle>
        <Table head={["Campaign", "Status", "Participants", "Redeemed", "Conversion", "Capacity"]} empty={!o.campaigns.length}>
          {o.campaigns.map((c) => (
            <tr key={c.id}>
              <Td><Link href={`/admin/campaigns/${c.id}`} className="font-semibold hover:text-accent">{c.name}</Link></Td>
              <Td><Badge tone={c.is_active ? "success" : "muted"}>{c.is_active ? "Active" : "Inactive"}</Badge></Td>
              <Td className="tabular-nums">{c.participants}</Td>
              <Td className="tabular-nums">{c.redeemed}</Td>
              <Td className="tabular-nums">{c.participants ? Math.round((c.redeemed / c.participants) * 100) : 0}%</Td>
              <Td className="tabular-nums">{c.max_participants ?? "∞"}</Td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
