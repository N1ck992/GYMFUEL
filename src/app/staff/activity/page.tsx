import { Coins, CupSoda, Gift, MapPin, Timer } from "lucide-react";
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
  portion: { label: "activityItem.portion", icon: CupSoda },
  credits: { label: "activityItem.credits", icon: Coins },
};

const STATUS_LABEL: Record<string, MessageKey> = {
  PORTION: "activityStatus.portion",
  CREDITS: "activityStatus.credits",
  COMPLETED: "activityStatus.completed",
  REDEEMED: "rstatus.redeemed",
  EXPIRED: "rstatus.expired",
  AVAILABLE: "rstatus.available",
  REVOKED: "activityStatus.revoked",
};

export default async function StaffActivity() {
  const { supabase, current } = await requireStaff("/staff/activity");
  const { t, dateTime } = await getI18n();
  const [{ data }, { data: wallet }] = await Promise.all([
    supabase.rpc("staff_venue_activity", { p_venue_id: current!.venue.id, p_limit: 60 }),
    supabase.rpc("staff_wallet_activity", { p_venue_id: current!.venue.id, p_limit: 60 }),
  ]);
  const walletItems: Item[] = ((wallet?.items ?? []) as { kind: string; at: string; customer: string; label: string; amount: number; staff: string | null }[])
    .map((w) => ({ action: w.kind, at: w.at, customer: w.customer, reward: w.label || null, points: w.amount, staff: w.staff,
      status: w.kind === "portion" ? "PORTION" : "CREDITS" }));
  const items = [...((data?.items ?? []) as Item[]), ...walletItems].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 150);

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
            const tone = it.status === "PORTION" || it.status === "CREDITS" || it.status === "REDEEMED" ? "success" : it.status === "EXPIRED" ? "error" : it.status === "AVAILABLE" ? "accent" : "muted";
            return (
              <li key={i} className="flex items-center gap-3 p-4">
                <div className={clsx("grid size-10 shrink-0 place-items-center rounded-xl", it.action === "redemption" || it.action === "portion" || it.action === "credits" ? "bg-success/12 text-success" : "bg-card-2 text-accent")}>
                  <Icon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{it.customer} · <span className="font-medium text-muted">{t(m.label)}</span></p>
                  <p className="truncate text-xs text-muted">
                    {it.action === "portion"
                      ? `${it.reward} · −${it.points}`
                      : it.action === "credits"
                        ? `${it.reward ? `${it.reward} · ` : ""}−${it.points} ${t("wallet.creditShort")}`
                        : it.reward ?? (it.points != null ? t("unit.pts", { n: `+${it.points}` }) : "")}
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
