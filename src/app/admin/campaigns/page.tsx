import { Plus } from "lucide-react";
import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Badge, ButtonLink } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import type { Campaign } from "@/lib/types";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.campaigns") };
}
export const dynamic = "force-dynamic";

export default async function AdminCampaigns() {
  const { supabase } = await requireRole(["super_admin"], "/admin/campaigns");
  const { t, date } = await getI18n();
  const { data } = await supabase.from("campaigns").select("*, campaign_venues(venue:venues(name)), rewards(title), user_rewards(count)").order("created_at", { ascending: false });
  return (
    <>
      <AdminHeader title={t("adminNav.campaigns")} action={<ButtonLink href="/admin/campaigns/new"><Plus className="size-4" /> {t("admin.newCampaign")}</ButtonLink>} />
      <Table head={[t("admin.colCampaign"), t("admin.colDates"), t("adminNav.venues"), t("nav.rewards"), t("admin.colUnlocked"), t("admin.colRules"), t("admin.colStatus")]} empty={!data?.length}>
        {(data ?? []).map((c) => {
          const camp = c as Campaign & { campaign_venues: { venue: { name: string } | null }[]; rewards: { title: string }[]; user_rewards: { count: number }[] };
          return (
            <tr key={camp.id}>
              <Td><RowLink href={`/admin/campaigns/${camp.id}`}>{camp.name}</RowLink></Td>
              <Td className="whitespace-nowrap">{date(camp.starts_at)} → {camp.ends_at ? date(camp.ends_at) : "∞"}</Td>
              <Td className="text-muted">{camp.campaign_venues.map((cv) => cv.venue?.name).filter(Boolean).join(", ") || "—"}</Td>
              <Td className="text-muted">{camp.rewards.map((r) => r.title).join(", ") || "—"}</Td>
              <Td className="tabular-nums">{camp.user_rewards?.[0]?.count ?? 0}{camp.max_participants ? ` / ${camp.max_participants}` : ""}</Td>
              <Td className="text-xs text-muted">{[camp.first_platform_checkin_only && t("admin.tagNewUsers"), camp.first_venue_visit_only && t("admin.tagFirstVisit"), t("admin.tagPerUser", { n: camp.per_user_limit })].filter(Boolean).join(" · ")}</Td>
              <Td><Badge tone={camp.is_active ? "success" : "muted"}>{camp.is_active ? t("common.active") : t("common.inactive")}</Badge></Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
