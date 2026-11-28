import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin/ui";
import { CampaignForm } from "@/components/admin/campaign-form";
import { Card } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { Campaign } from "@/lib/types";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("admin.colCampaign") };
}

export default async function AdminCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireRole(["super_admin"], `/admin/campaigns/${id}`);
  const { t } = await getI18n();
  const isNew = id === "new";
  const [{ data: campaign }, { data: venues }, { data: links }] = await Promise.all([
    isNew ? Promise.resolve({ data: null }) : supabase.from("campaigns").select("*").eq("id", id).maybeSingle(),
    supabase.from("venues").select("id, name").order("name"),
    isNew ? Promise.resolve({ data: [] }) : supabase.from("campaign_venues").select("venue_id").eq("campaign_id", id),
  ]);
  if (!isNew && !campaign) notFound();
  return (
    <>
      <AdminHeader title={campaign ? (campaign as Campaign).name : t("admin.newCampaign")} />
      <Card className="p-6">
        <CampaignForm campaign={(campaign as Campaign) ?? undefined} venues={venues ?? []} selected={(links ?? []).map((l) => l.venue_id as string)} />
      </Card>
    </>
  );
}
