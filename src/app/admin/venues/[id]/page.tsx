import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin/ui";
import { VenueForm } from "@/components/admin/venue-form";
import { Alert, Badge, Card, SectionTitle } from "@/components/ui";
import { AddBartenderForm } from "@/components/admin/bartender-fields";
import { requireRole } from "@/lib/auth";
import type { Trainer, Venue } from "@/lib/types";
import { TrainersManager } from "@/components/trainers-manager";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("venue.metaTitle") };
}
export const dynamic = "force-dynamic";

export default async function AdminVenuePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ bartender?: string }> }) {
  const { id } = await params;
  const { bartender } = await searchParams;
  const { supabase } = await requireRole(["super_admin"], `/admin/venues/${id}`);
  const { t } = await getI18n();
  const [{ data: venue }, { data: staff }] = await Promise.all([
    supabase.from("venues").select("*").eq("id", id).maybeSingle(),
    supabase.from("venue_staff").select("id, staff_role, can_edit_promotions, profile:profiles(first_name, last_name, email, phone)").eq("venue_id", id),
  ]);
  if (!venue) notFound();
  const { data: trainers } = await supabase.from("trainers").select("*").eq("venue_id", id).order("sort_order").order("name");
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
        </div>
        <div className="space-y-6">
          <Card className="p-5">
            <SectionTitle action={<Link href="/admin/staff" className="text-xs font-bold uppercase text-accent">{t("admin.manage")}</Link>}>{t("adminNav.staff")}</SectionTitle>
            {staff?.length ? (
              <ul className="space-y-2 text-sm">
                {staff.map((s) => {
                  const p = s.profile as unknown as { first_name: string; last_name: string; email: string; phone: string | null };
                  const login = p.email.endsWith("@staff.invalid") ? p.phone : p.email;
                  return <li key={s.id} className="flex justify-between gap-2"><span className="truncate">{p.first_name} {p.last_name} <span className="text-muted">· {login}</span></span><Badge>{t(s.staff_role === "manager" ? "staffRole.manager" : "staffRole.staff")}</Badge></li>;
                })}
              </ul>
            ) : <p className="text-sm text-muted">{t("admin.noStaff")}</p>}
            {bartender === "failed" && <div className="mt-3"><Alert>{t("admin.bartenderFailed")}</Alert></div>}
            <details className="mt-4 rounded-xl border border-line-2 p-3" open={!staff?.length}>
              <summary className="cursor-pointer text-sm font-bold">{t("admin.addBartender")}</summary>
              <p className="mb-3 mt-1 text-xs text-muted">{t("admin.bartenderSectionHint")}</p>
              <AddBartenderForm venueId={v.id} />
            </details>
          </Card>
        </div>
      </div>
    </>
  );
}
