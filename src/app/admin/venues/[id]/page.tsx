import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, RefreshCw, ShieldOff } from "lucide-react";
import { venueQrAction } from "@/app/actions/admin";
import { QrDownload } from "@/components/admin/qr-download";
import { AdminHeader } from "@/components/admin/ui";
import { VenueForm } from "@/components/admin/venue-form";
import { QrImage } from "@/components/qr-image";
import { Badge, Button, ButtonLink, Card, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { env } from "@/lib/env";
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
  const [{ data: venue }, { data: qr }, { data: staff }] = await Promise.all([
    supabase.from("venues").select("*").eq("id", id).maybeSingle(),
    supabase.from("venue_qr_codes").select("*").eq("venue_id", id).eq("is_active", true).maybeSingle(),
    supabase.from("venue_staff").select("id, staff_role, can_edit_promotions, profile:profiles(first_name, last_name, email)").eq("venue_id", id),
  ]);
  if (!venue) notFound();
  const [{ data: trainers }, { data: items }] = await Promise.all([
    supabase.from("trainers").select("*").eq("venue_id", id).order("sort_order").order("name"),
    supabase.from("venue_items").select("*").eq("venue_id", id).order("sort_order").order("name"),
  ]);
  const v = venue as Venue;
  const qrUrl = qr ? `${env.appUrl}/v/${qr.token}` : null;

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
            <SectionTitle>{t("admin.checkinQr")}</SectionTitle>
            {qrUrl ? (
              <>
                <QrImage value={qrUrl} label={t("admin.checkinQrFor", { venue: v.name })} />
                <p className="mt-3 text-center text-xs text-muted">{t("admin.manualCode")}</p>
                <p className="text-center font-mono text-2xl font-bold tracking-[0.3em]">{qr!.short_code}</p>
                <div className="mt-4 grid gap-2">
                  <QrDownload value={qrUrl} filename={`gymfuel-${v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-qr.png`} />
                  <ButtonLink href={`/admin/venues/${v.id}/qr`} variant="secondary"><Printer className="size-4" /> {t("admin.poster")}</ButtonLink>
                </div>
              </>
            ) : (
              <p className="text-sm text-warning">{t("admin.noQr")}</p>
            )}
            <form action={venueQrAction} className="mt-4 grid gap-2">
              <input type="hidden" name="venue_id" value={v.id} />
              <Button name="op" value="regenerate" variant="secondary" size="sm"><RefreshCw className="size-4" /> {qr ? t("admin.regenerateQr") : t("admin.generateQr")}</Button>
              {qr && <Button name="op" value="revoke" variant="danger" size="sm"><ShieldOff className="size-4" /> {t("admin.revokeQr")}</Button>}
            </form>
          </Card>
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
