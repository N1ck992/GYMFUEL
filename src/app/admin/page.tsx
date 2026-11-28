import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { BarChart } from "@/components/bar-chart";
import { Card, SectionTitle, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { seriesFor, type Overview } from "@/lib/admin-stats";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.overview") };
}
export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  const { supabase } = await requireRole(["super_admin"], "/admin");
  const i18n = await getI18n();
  const { t, number } = i18n;
  const { data } = await supabase.rpc("admin_overview", { p_days: 30 });
  const o = data as Overview;

  return (
    <>
      <AdminHeader title={t("adminNav.overview")} subtitle={t("admin.last30")} />
      {o.security_events_24h > 0 && (
        <Link href="/admin/security" className="mb-6 flex items-center gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning">
          <ShieldAlert className="size-5" /> {t("admin.suspicious24h", { n: o.security_events_24h })}
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("admin.registeredUsers")} value={number(o.total_users)} hint={t("admin.plusThisPeriod", { n: o.new_users })} />
        <Stat label={t("admin.activeUsers")} value={number(o.active_users)} hint={t("admin.checkedInPeriod")} />
        <Stat label={t("admin.partnerVenues")} value={o.total_venues} hint={t("admin.nActive", { n: o.active_venues })} />
        <Stat label={t("admin.activeCampaigns")} value={o.active_campaigns} accent />
        <Stat label={t("admin.totalCheckins")} value={number(o.total_checkins)} />
        <Stat label={t("admin.todayCheckins")} value={number(o.today_checkins)} accent />
        <Stat label={t("admin.totalRedemptions")} value={number(o.total_redemptions)} />
        <Stat label={t("admin.redemptionRate")} value={`${o.redemption_rate}%`} hint={t("admin.ofUnlocked", { a: o.period_redeemed, b: o.period_unlocked })} />
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        {([["admin.chartRegistrations", "registrations"], ["admin.chartCheckins", "checkins"], ["admin.chartRedemptions", "redemptions"]] as const).map(([title, key]) => (
          <Card key={key} className="p-5">
            <SectionTitle>{t(title)}</SectionTitle>
            <BarChart ariaLabel={t(title)} data={seriesFor(o, key, i18n)} />
          </Card>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <SectionTitle>{t("admin.topVenues")}</SectionTitle>
          <Table head={[t("admin.colVenue"), t("adminNav.checkins"), t("admin.colCustomers"), t("admin.colRedeemed")]} empty={!o.top_venues.length}>
            {o.top_venues.slice(0, 8).map((v) => (
              <tr key={v.id}>
                <Td><Link href={`/admin/venues/${v.id}`} className="font-semibold hover:text-accent">{v.name}</Link></Td>
                <Td className="tabular-nums">{v.checkins}</Td><Td className="tabular-nums">{v.customers}</Td><Td className="tabular-nums">{v.redemptions}</Td>
              </tr>
            ))}
          </Table>
        </section>
        <section>
          <SectionTitle>{t("admin.popularRewards")}</SectionTitle>
          <Table head={[t("admin.colReward"), t("admin.colUnlocked"), t("admin.colRedeemed")]} empty={!o.top_rewards.length}>
            {o.top_rewards.map((r) => (
              <tr key={r.id}><Td className="font-semibold">{r.title}</Td><Td className="tabular-nums">{r.unlocked}</Td><Td className="tabular-nums">{r.redeemed}</Td></tr>
            ))}
          </Table>
        </section>
      </div>
    </>
  );
}
