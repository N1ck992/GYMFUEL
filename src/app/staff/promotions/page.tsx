import { Megaphone } from "lucide-react";
import { toggleRewardAction } from "@/app/actions/staff";
import { Badge, Button, Card, EmptyState, PageTitle, SectionTitle } from "@/components/ui";
import { requireStaff } from "@/lib/staff";
import { formatDate, REWARD_TYPE_LABELS } from "@/lib/format";
import type { Reward, RewardType } from "@/lib/types";

export const metadata = { title: "Promotions" };

export default async function StaffPromotions() {
  const { supabase, current } = await requireStaff("/staff/promotions");
  const venueId = current!.venue.id;
  const [{ data: checkin }, { data: own }] = await Promise.all([
    supabase.rpc("venue_checkin_rewards", { p_venue: venueId }),
    supabase.from("rewards").select("*").eq("venue_id", venueId).order("created_at", { ascending: false }),
  ]);
  const live = (checkin ?? []) as { reward_id: string; title: string; description: string; reward_type: RewardType; campaign_name: string | null; ends_at: string | null }[];
  const venueRewards = (own ?? []) as Reward[];

  return (
    <div className="space-y-6">
      <PageTitle eyebrow={current!.venue.name} title="Promotions" />
      <section>
        <SectionTitle>Live check-in offers</SectionTitle>
        {live.length ? (
          <div className="space-y-3">
            {live.map((r) => (
              <Card key={r.reward_id} className="border-accent/30 p-5">
                <Badge tone="success">Active</Badge>
                <p className="mt-2 font-display text-xl font-black uppercase">{r.title}</p>
                <p className="text-sm text-muted">{r.campaign_name ?? REWARD_TYPE_LABELS[r.reward_type]}{r.ends_at ? ` · ends ${formatDate(r.ends_at)}` : ""}</p>
                {r.description && <p className="mt-2 text-sm text-muted">{r.description}</p>}
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Megaphone className="size-7" />} title="No live offers" body="Customers still earn points on every check-in." />
        )}
      </section>

      <section>
        <SectionTitle>Venue rewards</SectionTitle>
        {venueRewards.length ? (
          <div className="space-y-3">
            {venueRewards.map((r) => (
              <Card key={r.id} className="flex items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display font-black uppercase">{r.title}</p>
                  <p className="text-xs text-muted">
                    {r.unlock_method === "points" ? `${r.points_cost} pts` : "Check-in reward"} · {r.claimed_count}{r.total_quantity != null ? `/${r.total_quantity}` : ""} claimed
                  </p>
                </div>
                {current!.can_edit_promotions ? (
                  <form action={toggleRewardAction}>
                    <input type="hidden" name="reward_id" value={r.id} />
                    <input type="hidden" name="active" value={String(!r.is_active)} />
                    <Button size="sm" variant={r.is_active ? "secondary" : "primary"}>{r.is_active ? "Pause" : "Resume"}</Button>
                  </form>
                ) : (
                  <Badge tone={r.is_active ? "success" : "muted"}>{r.is_active ? "Active" : "Paused"}</Badge>
                )}
              </Card>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">No rewards are tied to this venue only.</p>
        )}
        {!current!.can_edit_promotions && <p className="mt-3 text-xs text-muted">Contact the platform admin to change promotions.</p>}
      </section>
    </div>
  );
}
