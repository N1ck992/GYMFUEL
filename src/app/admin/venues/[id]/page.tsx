import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin/ui";
import { VenueForm } from "@/components/admin/venue-form";
import { Badge, Card, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { Trainer, Venue, VenueItem } from "@/lib/types";
import { TrainersManager } from "@/components/trainers-manager";
import { VenueItemsEditor } from "@/components/staff/venue-items-editor";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("venue.metaTitle") };
}
export const dynamic = "force-dynamic";

export default async function AdminVenuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireRole(["super_admin"], `/admin/venues/${id}`);
  const { t } = await getI18n();
  const [{ data: venue }, { data: staff }] = await Promise.all([
    supabase.from("venues").select("*").eq("id", id).maybeSingle(),
    supabase.from("venue_staff").select("id, staff_role, can_edit_promotions, profile:profiles(first_name, last_name, email)").eq("venue_id", id),
  ]);
  if (!venue) notFound();
  const [{ data: trainers }, { data: items }] = await Promise.all([
    supabase.from("trainers").select("*").eq("venue_id", id).order("sort_order").order("name"),
    supabase.from("venue_items").select("*").eq("venue_id", id).order("sort_order").order("name"),
  ]);
  const v = venue as Venue;

  return (
    <>
      <AdminHeader title={v.name} subtitle={t("admin.venueDetailSubtitle")} action={<Badge tone={v.status === "active" ? "success" : "error"}>{v.status === "active" ? t("common.active") : t("common.disabled")}</Badge>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card className="p-6"><VenueForm venue={v} /></Card>
          <section>
            <SectionTitle>{t("trainers.title")}</SectionTitle>
            <TrainersManager venueId={v.id} trainers={(trainers ?? []) as Trainer[]} />
          </section>
          <section>
            <SectionTitle>{t("staff.creditMenu")}</SectionTitle>
            <VenueItemsEditor venueId={v.id} items={(items ?? []) as VenueItem[]} />
          </section>
        </div>
        <div className="space-y-6">
          <Card className="p-5">
            <SectionTitle action={<Link href="/admin/staff" className="text-xs font-bold uppercase text-accent">{t("admin.manage")}</Link>}>{t("adminNav.staff")}</SectionTitle>
            {staff?.length ? (
              <ul className="space-y-2 text-sm">
                {staff.map((s) => {
                  const p = s.profile as unknown as { first_name: string; last_name: string; email: string };
                  return <li key={s.id} className="flex justify-between gap-2"><span className="truncate">{p.first_name} {p.last_name} <span className="text-muted">· {p.email}</span></span><Badge>{t(s.staff_role === "manager" ? "staffRole.manager" : "staffRole.staff")}</Badge></li>;
                })}
              </ul>
            ) : <p className="text-sm text-muted">{t("admin.noStaff")}</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
