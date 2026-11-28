import Link from "next/link";
import { clsx } from "clsx";
import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { BarChart } from "@/components/bar-chart";
import { Badge, Card, SectionTitle, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { seriesFor, type Overview } from "@/lib/admin-stats";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.analytics") };
}
export const dynamic = "force-dynamic";

const RANGES = [7, 30, 90] as const;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { days: raw } = await searchParams;
  const days = RANGES.includes(Number(raw) as 7) ? Number(raw) : 30;
  const { supabase } = await requireRole(["super_admin"], "/admin/analytics");
  const i18n = await getI18n();
  const { t, number } = i18n;
  const { data } = await supabase.rpc("admin_overview", { p_days: days });
  const o = data as Overview;
  const returningRate = o.unique_visitors ? Math.round((o.returning_visitors / o.unique_visitors) * 100) : 0;

  return (
    <>
      <AdminHeader
        title={t("adminNav.analytics")}
        subtitle={t("admin.lastNDays", { n: days })}
        action={
          <div className="flex rounded-xl border border-line bg-card p-1" role="group" aria-label={t("admin.dateRange")}>
            {RANGES.map((r) => (
              <Link key={r} href={`/admin/analytics?days=${r}`} aria-current={r === days ? "true" : undefined}
                className={clsx("rounded-lg px-4 py-2 text-xs font-bold uppercase", r === days ? "bg-accent text-accent-ink" : "text-muted")}>
                {t("admin.daysShort", { n: r })}
              </Link>
            ))}
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label={t("admin.registrations")} value={number(o.new_users)} />
        <Stat label={t("admin.activeUsers")} value={number(o.active_users)} />
        <Stat label={t("adminNav.checkins")} value={number(o.period_checkins)} />
        <Stat label={t("admin.uniqueVisitors")} value={number(o.unique_visitors)} />
        <Stat label={t("admin.returningVisitors")} value={number(o.returning_visitors)} hint={t("admin.ofVisitors", { n: returningRate })} />
        <Stat label={t("admin.rewardsUnlocked")} value={number(o.period_unlocked)} />
        <Stat label={t("admin.rewardsRedeemed")} value={number(o.period_redeemed)} />
        <Stat label={t("admin.redemptionRate")} value={`${o.redemption_rate}%`} accent />
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        {([["admin.chartRegistrations", "registrations"], ["admin.chartCheckins", "checkins"], ["admin.chartRedemptions", "redemptions"]] as const).map(([k, key]) => (
          <Card key={key} className="p-5"><SectionTitle>{t(k)}</SectionTitle><BarChart ariaLabel={t(k)} data={seriesFor(o, key, i18n)} /></Card>
        ))}
      </div>

      <section className="mt-8">
        <SectionTitle>{t("admin.venuePerformance")}</SectionTitle>
        <Table head={[t("admin.colVenue"), t("admin.colStatus"), t("adminNav.checkins"), t("admin.uniqueCustomers"), t("adminNav.redemptions")]} empty={!o.top_venues.length}>
          {o.top_venues.map((v) => (
            <tr key={v.id}>
              <Td><Link href={`/admin/venues/${v.id}`} className="font-semibold hover:text-accent">{v.name}</Link></Td>
              <Td><Badge tone={v.status === "active" ? "success" : "error"}>{v.status === "active" ? t("common.active") : t("common.disabled")}</Badge></Td>
              <Td className="tabular-nums">{v.checkins}</Td><Td className="tabular-nums">{v.customers}</Td><Td className="tabular-nums">{v.redemptions}</Td>
            </tr>
          ))}
        </Table>
      </section>

      <section className="mt-8">
        <SectionTitle>{t("admin.campaignPerformance")}</SectionTitle>
        <Table head={[t("admin.colCampaign"), t("admin.colStatus"), t("admin.participants"), t("admin.colRedeemed"), t("admin.conversion"), t("admin.capacity")]} empty={!o.campaigns.length}>
          {o.campaigns.map((c) => (
            <tr key={c.id}>
              <Td><Link href={`/admin/campaigns/${c.id}`} className="font-semibold hover:text-accent">{c.name}</Link></Td>
              <Td><Badge tone={c.is_active ? "success" : "muted"}>{c.is_active ? t("common.active") : t("common.inactive")}</Badge></Td>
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
