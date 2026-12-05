import { CupSoda } from "lucide-react";
import { Card, EmptyState, PageTitle } from "@/components/ui";
import { requireStaff } from "@/lib/staff";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("staffNav.visitors") };
}
export const dynamic = "force-dynamic";

type Row = { kind: string; at: string; customer: string; label: string; amount: number; staff: string | null };

/** Who came to this venue and what they took, newest first, grouped by day. */
export default async function StaffVisitors() {
  const { supabase, current } = await requireStaff("/staff/activity");
  const { t, time, date } = await getI18n();
  const { data } = await supabase.rpc("staff_wallet_activity", { p_venue_id: current!.venue.id, p_limit: 200 });
  const rows = ((data?.items ?? []) as Row[]).filter((r) => r.kind === "portion");
  const days = new Map<string, Row[]>();
  for (const r of rows) {
    const key = date(r.at, { weekday: true, year: false });
    days.set(key, [...(days.get(key) ?? []), r]);
  }

  return (
    <div className="space-y-5">
      <PageTitle eyebrow={current!.venue.name} title={t("staffNav.visitors")} subtitle={t("staff.visitorsHint")} />
      {rows.length === 0 ? (
        <EmptyState icon={<CupSoda className="size-7" />} title={t("staff.noActivityTitle")} body={t("staff.noActivityBody")} />
      ) : (
        [...days.entries()].map(([day, items]) => (
          <section key={day}>
            <p className="mb-2 flex items-baseline justify-between text-xs font-bold uppercase tracking-[0.14em] text-muted">
              <span>{day}</span><span>{t("staff.portionsCount", { n: items.reduce((s, r) => s + r.amount, 0) })}</span>
            </p>
            <Card className="divide-y divide-line">
              {items.map((r, i) => (
                <div key={i} className="flex items-center gap-3 p-4">
                  <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-success/12 text-success"><CupSoda className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{r.customer}</p>
                    <p className="truncate text-xs text-muted">{r.label}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-display font-black tabular-nums">×{r.amount}</p>
                    <p className="text-xs text-muted">{time(r.at)}</p>
                  </div>
                </div>
              ))}
            </Card>
          </section>
        ))
      )}
    </div>
  );
}
