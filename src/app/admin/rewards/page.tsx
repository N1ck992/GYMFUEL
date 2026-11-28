import { Plus } from "lucide-react";
import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Badge, ButtonLink } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import type { Reward } from "@/lib/types";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.rewards") };
}
export const dynamic = "force-dynamic";

export default async function AdminRewards() {
  const { supabase } = await requireRole(["super_admin"], "/admin/rewards");
  const { t, date, rewardType } = await getI18n();
  const { data } = await supabase.from("rewards").select("*, campaign:campaigns(name), venue:venues(name)").order("created_at", { ascending: false });
  return (
    <>
      <AdminHeader title={t("nav.rewards")} action={<ButtonLink href="/admin/rewards/new"><Plus className="size-4" /> {t("admin.newReward")}</ButtonLink>} />
      <Table head={[t("admin.colReward"), t("admin.colType"), t("admin.colUnlock"), t("admin.colCampaignVenue"), t("admin.colClaimed"), t("redeem.expires"), t("admin.colStatus")]} empty={!data?.length}>
        {((data ?? []) as (Reward & { campaign: { name: string } | null; venue: { name: string } | null })[]).map((r) => (
          <tr key={r.id}>
            <Td><RowLink href={`/admin/rewards/${r.id}`}>{r.title}</RowLink></Td>
            <Td>{rewardType(r.reward_type)}</Td>
            <Td>{r.unlock_method === "points" ? t("unit.pts", { n: r.points_cost }) : t(`unlock.${r.unlock_method}` as MessageKey)}</Td>
            <Td className="text-muted">{r.campaign?.name ?? "—"}{r.venue ? ` · ${r.venue.name}` : ""}</Td>
            <Td className="tabular-nums">{r.claimed_count}{r.total_quantity != null ? ` / ${r.total_quantity}` : ""}</Td>
            <Td>{r.ends_at ? date(r.ends_at) : "—"} <span className="text-xs text-muted">· {t("admin.validityDays", { n: r.valid_days })}</span></Td>
            <Td><Badge tone={r.is_active ? "success" : "muted"}>{r.is_active ? t("common.active") : t("common.inactive")}</Badge></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
