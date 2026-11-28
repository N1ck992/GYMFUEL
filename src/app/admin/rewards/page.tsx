import { Plus } from "lucide-react";
import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Badge, ButtonLink } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { REWARD_TYPE_LABELS, formatDate } from "@/lib/format";
import type { Reward } from "@/lib/types";

export const metadata = { title: "Rewards" };
export const dynamic = "force-dynamic";

export default async function AdminRewards() {
  const { supabase } = await requireRole(["super_admin"], "/admin/rewards");
  const { data } = await supabase.from("rewards").select("*, campaign:campaigns(name), venue:venues(name)").order("created_at", { ascending: false });
  return (
    <>
      <AdminHeader title="Rewards" action={<ButtonLink href="/admin/rewards/new"><Plus className="size-4" /> New reward</ButtonLink>} />
      <Table head={["Reward", "Type", "Unlock", "Campaign / venue", "Claimed", "Expires", "Status"]} empty={!data?.length}>
        {((data ?? []) as (Reward & { campaign: { name: string } | null; venue: { name: string } | null })[]).map((r) => (
          <tr key={r.id}>
            <Td><RowLink href={`/admin/rewards/${r.id}`}>{r.title}</RowLink></Td>
            <Td>{REWARD_TYPE_LABELS[r.reward_type]}</Td>
            <Td>{r.unlock_method === "points" ? `${r.points_cost} pts` : r.unlock_method}</Td>
            <Td className="text-muted">{r.campaign?.name ?? "—"}{r.venue ? ` · ${r.venue.name}` : ""}</Td>
            <Td className="tabular-nums">{r.claimed_count}{r.total_quantity != null ? ` / ${r.total_quantity}` : ""}</Td>
            <Td>{r.ends_at ? formatDate(r.ends_at) : "—"} <span className="text-xs text-muted">· {r.valid_days}d validity</span></Td>
            <Td><Badge tone={r.is_active ? "success" : "muted"}>{r.is_active ? "Active" : "Inactive"}</Badge></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
