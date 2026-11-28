import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { selectVenueAction } from "@/app/actions/staff";
import { Avatar } from "@/components/brand";
import { ScannerPrefs, VenueInfoForm } from "@/components/staff/settings-forms";
import { Badge, Button, Card, PageTitle, SectionTitle, Select } from "@/components/ui";
import { requireStaff } from "@/lib/staff";
import { CATEGORY_LABELS } from "@/lib/format";

export const metadata = { title: "Settings" };

export default async function StaffSettings() {
  const { profile, current, assignments } = await requireStaff("/staff/settings");
  const v = current!.venue;
  return (
    <div className="space-y-6">
      <PageTitle title="Settings" />

      {assignments.length > 1 && (
        <section>
          <SectionTitle>Active venue on this device</SectionTitle>
          <form action={selectVenueAction} className="flex gap-2">
            <Select name="venue_id" defaultValue={v.id} aria-label="Venue">
              {assignments.map((a) => <option key={a.venue.id} value={a.venue.id}>{a.venue.name}</option>)}
            </Select>
            <Button type="submit" className="shrink-0">Switch</Button>
          </form>
        </section>
      )}

      <section>
        <SectionTitle>Venue information</SectionTitle>
        <Card className="p-5">
          <p className="font-display text-xl font-black uppercase">{v.name}</p>
          <p className="text-xs font-bold uppercase tracking-wider text-accent">{CATEGORY_LABELS[v.category]}</p>
          <p className="mt-2 text-sm text-muted">{v.address}, {v.city}</p>
          <div className="mt-2"><Badge tone={v.status === "active" ? "success" : "error"}>{v.status}</Badge></div>
          {current!.staff_role === "manager" ? (
            <div className="mt-5 border-t border-line pt-5"><VenueInfoForm venue={v} /></div>
          ) : (
            <div className="mt-4 space-y-1 text-sm text-muted"><p>{v.opening_hours}</p><p>{v.phone}</p></div>
          )}
        </Card>
      </section>

      <section>
        <SectionTitle>Employee</SectionTitle>
        <Card className="flex items-center gap-4 p-5">
          <Avatar url={profile.avatar_url} first={profile.first_name} last={profile.last_name} className="size-14 text-lg" />
          <div className="min-w-0">
            <p className="font-bold">{profile.first_name} {profile.last_name}</p>
            <p className="truncate text-sm text-muted">{profile.email}</p>
            <Badge tone="accent" className="mt-1">{profile.role === "super_admin" ? "Super admin" : current!.staff_role}</Badge>
          </div>
        </Card>
      </section>

      <section>
        <SectionTitle>Scanner & notifications</SectionTitle>
        <ScannerPrefs />
      </section>

      <form action={logoutAction}>
        <Button variant="danger" size="lg" className="w-full"><LogOut className="size-5" /> Log out</Button>
      </form>
    </div>
  );
}
