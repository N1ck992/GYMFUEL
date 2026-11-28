import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { CsvButton } from "@/components/admin/csv-button";
import { Button, Card, Input, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.settlement") };
}
export const dynamic = "force-dynamic";

type Row = { id: string; name: string; portions: number; credits: number; credit_ops: number; by_product: { product: string; portions: number }[] };
const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function SettlementPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireRole(["super_admin"], "/admin/settlement");
  const { t } = await getI18n();
  const today = new Date();
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "") ? sp.from! : iso(monthStart);
  const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "") ? sp.to! : iso(today);
  const { data } = await supabase.rpc("admin_settlement", { p_from: from, p_to: to });
  const rows = ((data?.venues ?? []) as Row[]);
  const totals = rows.reduce((a, r) => ({ portions: a.portions + Number(r.portions), credits: a.credits + Number(r.credits) }), { portions: 0, credits: 0 });
  const csv = [
    [t("admin.colVenue"), t("adminShop.portionsGiven"), t("adminShop.byProduct"), t("adminShop.creditsSpent"), t("adminShop.creditOps")],
    ...rows.map((r) => [r.name, r.portions, r.by_product.map((b) => `${b.product}: ${b.portions}`).join("; "), r.credits, r.credit_ops]),
  ];

  return (
    <>
      <AdminHeader title={t("adminNav.settlement")} subtitle={t("adminShop.settlementSubtitle")}
        action={<CsvButton rows={csv} filename={`gymfuel-settlement-${from}_${to}.csv`} />} />
      <form className="mb-6 flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted">{t("adminShop.from")}<Input type="date" name="from" defaultValue={from} /></label>
        <label className="text-xs text-muted">{t("adminShop.to")}<Input type="date" name="to" defaultValue={to} /></label>
        <Button variant="secondary" type="submit">{t("admin.filter")}</Button>
      </form>
      <div className="mb-6 grid grid-cols-2 gap-3 md:max-w-lg">
        <Stat label={t("adminShop.portionsGiven")} value={totals.portions} accent />
        <Stat label={t("adminShop.creditsSpent")} value={totals.credits} />
      </div>
      <Table head={[t("admin.colVenue"), t("adminShop.portionsGiven"), t("adminShop.byProduct"), t("adminShop.creditsSpent"), t("adminShop.creditOps")]} empty={!rows.length}>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td className="font-semibold">{r.name}</Td>
            <Td className="font-display text-lg font-black tabular-nums text-accent">{r.portions}</Td>
            <Td className="text-muted">{r.by_product.length ? r.by_product.map((b) => `${b.product}: ${b.portions}`).join(" · ") : "—"}</Td>
            <Td className="tabular-nums">{r.credits}</Td>
            <Td className="tabular-nums">{r.credit_ops}</Td>
          </tr>
        ))}
      </Table>
      <Card className="mt-4 p-4 text-xs text-muted">{t("adminShop.settlementNote")}</Card>
    </>
  );
}
