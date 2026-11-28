import { Gift, MapPin, Timer } from "lucide-react";
import { clsx } from "clsx";
import { Badge, EmptyState, PageTitle } from "@/components/ui";
import { requireStaff } from "@/lib/staff";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";

export async function generateMetadata() {
  return { title: (await getI18n()).t("staffNav.activity") };
}
export const dynamic = "force-dynamic";

type Item = { action: string; at: string; customer: string; reward: string | null; points: number | null; status: string; staff: string | null };

const META: Record<string, { label: MessageKey; icon: typeof Gift }> = {
  check_in: { label: "activityItem.checkin", icon: MapPin },
  redemption: { label: "activityItem.redeemed", icon: Gift },
  reward_unlocked: { label: "activityItem.unlocked", icon: Timer },
};

const STATUS_LABEL: Record<string, MessageKey> = {
  COMPLETED: "activityStatus.completed",
  REDEEMED: "rstatus.redeemed",
  EXPIRED: "rstatus.expired",
  AVAILABLE: "rstatus.available",
  REVOKED: "activityStatus.revoked",
};

export default async function StaffActivity() {
  const { supabase, current } = await requireStaff("/staff/activity");
  const { t, dateTime } = await getI18n();
  const { data } = await supabase.rpc("staff_venue_activity", { p_venue_id: current!.venue.id, p_limit: 60 });
  const items = ((data?.items ?? []) as Item[]).slice(0, 120);

  return (
    <>
      <PageTitle eyebrow={current!.venue.name} title={t("staffNav.activity")} />
      {items.length === 0 ? (
        <EmptyState title={t("staff.noActivityTitle")} body={t("staff.noActivityBody")} />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
          {items.map((it, i) => {
            const m = META[it.action] ?? META.check_in;
            const Icon = m.icon;
            const tone = it.status === "REDEEMED" ? "success" : it.status === "EXPIRED" ? "error" : it.status === "AVAILABLE" ? "accent" : "muted";
            return (
              <li key={i} className="flex items-center gap-3 p-4">
                <div className={clsx("grid size-10 shrink-0 place-items-center rounded-xl", it.action === "redemption" ? "bg-success/12 text-success" : "bg-card-2 text-accent")}>
                  <Icon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{it.customer} · <span className="font-medium text-muted">{t(m.label)}</span></p>
                  <p className="truncate text-xs text-muted">
                    {it.reward ?? (it.points != null ? t("unit.pts", { n: `+${it.points}` }) : "")}
                    {it.staff ? ` · ${t("staff.by", { name: it.staff })}` : ""} · {dateTime(it.at)}
                  </p>
                </div>
                <Badge tone={tone}>{STATUS_LABEL[it.status] ? t(STATUS_LABEL[it.status]) : it.status}</Badge>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
