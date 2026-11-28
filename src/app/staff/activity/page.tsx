import { Gift, MapPin, Timer } from "lucide-react";
import { clsx } from "clsx";
import { Badge, EmptyState, PageTitle } from "@/components/ui";
import { requireStaff } from "@/lib/staff";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Activity" };
export const dynamic = "force-dynamic";

type Item = { action: string; at: string; customer: string; reward: string | null; points: number | null; status: string; staff: string | null };

const META: Record<string, { label: string; icon: typeof Gift }> = {
  check_in: { label: "Check-in", icon: MapPin },
  redemption: { label: "Reward redeemed", icon: Gift },
  reward_unlocked: { label: "Reward unlocked", icon: Timer },
};

export default async function StaffActivity() {
  const { supabase, current } = await requireStaff("/staff/activity");
  const { data } = await supabase.rpc("staff_venue_activity", { p_venue_id: current!.venue.id, p_limit: 60 });
  const items = ((data?.items ?? []) as Item[]).slice(0, 120);

  return (
    <>
      <PageTitle eyebrow={current!.venue.name} title="Activity" />
      {items.length === 0 ? (
        <EmptyState title="No activity yet" body="Check-ins and redemptions at your venue will appear here in real time." />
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
                  <p className="truncate text-sm font-bold">{it.customer} · <span className="font-medium text-muted">{m.label}</span></p>
                  <p className="truncate text-xs text-muted">
                    {it.reward ?? (it.points != null ? `+${it.points} pts` : "")}
                    {it.staff ? ` · by ${it.staff}` : ""} · {formatDateTime(it.at)}
                  </p>
                </div>
                <Badge tone={tone}>{it.status}</Badge>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
