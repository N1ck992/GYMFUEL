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
import type { Venue } from "@/lib/types";

export const metadata = { title: "Venue" };
export const dynamic = "force-dynamic";

export default async function AdminVenuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireRole(["super_admin"], `/admin/venues/${id}`);
  const [{ data: venue }, { data: qr }, { data: staff }] = await Promise.all([
    supabase.from("venues").select("*").eq("id", id).maybeSingle(),
    supabase.from("venue_qr_codes").select("*").eq("venue_id", id).eq("is_active", true).maybeSingle(),
    supabase.from("venue_staff").select("id, staff_role, can_edit_promotions, profile:profiles(first_name, last_name, email)").eq("venue_id", id),
  ]);
  if (!venue) notFound();
  const v = venue as Venue;
  const qrUrl = qr ? `${env.appUrl}/v/${qr.token}` : null;

  return (
    <>
      <AdminHeader title={v.name} subtitle="Venue profile, QR code and staff." action={<Badge tone={v.status === "active" ? "success" : "error"}>{v.status}</Badge>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <Card className="p-6"><VenueForm venue={v} /></Card>
        <div className="space-y-6">
          <Card className="p-5">
            <SectionTitle>Check-in QR code</SectionTitle>
            {qrUrl ? (
              <>
                <QrImage value={qrUrl} label={`Check-in QR for ${v.name}`} />
                <p className="mt-3 text-center text-xs text-muted">Manual code</p>
                <p className="text-center font-mono text-2xl font-bold tracking-[0.3em]">{qr!.short_code}</p>
                <div className="mt-4 grid gap-2">
                  <QrDownload value={qrUrl} filename={`gymfuel-${v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-qr.png`} />
                  <ButtonLink href={`/admin/venues/${v.id}/qr`} variant="secondary"><Printer className="size-4" /> Printable poster</ButtonLink>
                </div>
              </>
            ) : (
              <p className="text-sm text-warning">No active QR code — check-ins are impossible until you generate one.</p>
            )}
            <form action={venueQrAction} className="mt-4 grid gap-2">
              <input type="hidden" name="venue_id" value={v.id} />
              <Button name="op" value="regenerate" variant="secondary" size="sm"><RefreshCw className="size-4" /> {qr ? "Regenerate (old code stops working)" : "Generate QR code"}</Button>
              {qr && <Button name="op" value="revoke" variant="danger" size="sm"><ShieldOff className="size-4" /> Revoke QR</Button>}
            </form>
          </Card>
          <Card className="p-5">
            <SectionTitle action={<Link href="/admin/staff" className="text-xs font-bold uppercase text-accent">Manage</Link>}>Staff</SectionTitle>
            {staff?.length ? (
              <ul className="space-y-2 text-sm">
                {staff.map((s) => {
                  const p = s.profile as unknown as { first_name: string; last_name: string; email: string };
                  return <li key={s.id} className="flex justify-between gap-2"><span className="truncate">{p.first_name} {p.last_name} <span className="text-muted">· {p.email}</span></span><Badge>{s.staff_role}</Badge></li>;
                })}
              </ul>
            ) : <p className="text-sm text-muted">No staff assigned.</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
