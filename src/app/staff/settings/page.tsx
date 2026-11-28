import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { selectVenueAction } from "@/app/actions/staff";
import { Avatar } from "@/components/brand";
import { ScannerPrefs, VenueInfoForm } from "@/components/staff/settings-forms";
import { VenueItemsEditor } from "@/components/staff/venue-items-editor";
import { TrainersManager } from "@/components/trainers-manager";
import type { Trainer, VenueItem } from "@/lib/types";
import { Badge, Button, Card, PageTitle, SectionTitle, Select } from "@/components/ui";
import { requireStaff } from "@/lib/staff";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("staffNav.settings") };
}

export default async function StaffSettings() {
  const { supabase, profile, current, assignments } = await requireStaff("/staff/settings");
  const { t, category } = await getI18n();
  const v = current!.venue;
  const isManager = current!.staff_role === "manager";
  const [{ data: items }, { data: trainers }] = await Promise.all([
    supabase.from("venue_items").select("*").eq("venue_id", v.id).order("sort_order").order("name"),
    supabase.from("trainers").select("*").eq("venue_id", v.id).order("sort_order").order("name"),
  ]);
  return (
    <div className="space-y-6">
      <PageTitle title={t("staffNav.settings")} />

      {assignments.length > 1 && (
        <section>
          <SectionTitle>{t("staff.activeVenue")}</SectionTitle>
          <form action={selectVenueAction} className="flex gap-2">
            <Select name="venue_id" defaultValue={v.id} aria-label={t("staff.venueLabel")}>
              {assignments.map((a) => <option key={a.venue.id} value={a.venue.id}>{a.venue.name}</option>)}
            </Select>
            <Button type="submit" className="shrink-0">{t("staff.switch")}</Button>
          </form>
        </section>
      )}

      <section>
        <SectionTitle>{t("staff.venueInfo")}</SectionTitle>
        <Card className="p-5">
          <p className="font-display text-xl font-black uppercase">{v.name}</p>
          <p className="text-xs font-bold uppercase tracking-wider text-accent">{category(v.category)}</p>
          <p className="mt-2 text-sm text-muted">{v.address}, {v.city}</p>
          <div className="mt-2"><Badge tone={v.status === "active" ? "success" : "error"}>{v.status === "active" ? t("common.active") : t("common.disabled")}</Badge></div>
          {current!.staff_role === "manager" ? (
            <div className="mt-5 border-t border-line pt-5"><VenueInfoForm venue={v} /></div>
          ) : (
            <div className="mt-4 space-y-1 text-sm text-muted"><p>{v.opening_hours}</p><p>{v.phone}</p></div>
          )}
        </Card>
      </section>

      {isManager && (
        <section>
          <SectionTitle>{t("staff.creditMenu")}</SectionTitle>
          <VenueItemsEditor venueId={v.id} items={(items ?? []) as VenueItem[]} />
        </section>
      )}

      {isManager && (
        <section>
          <SectionTitle>{t("trainers.title")}</SectionTitle>
          <TrainersManager venueId={v.id} trainers={(trainers ?? []) as Trainer[]} />
        </section>
      )}

      <section>
        <SectionTitle>{t("staff.employee")}</SectionTitle>
        <Card className="flex items-center gap-4 p-5">
          <Avatar url={profile.avatar_url} first={profile.first_name} last={profile.last_name} className="size-14 text-lg" />
          <div className="min-w-0">
            <p className="font-bold">{profile.first_name} {profile.last_name}</p>
            <p className="truncate text-sm text-muted">{profile.email}</p>
            <Badge tone="accent" className="mt-1">{profile.role === "super_admin" ? t("role.super_admin") : t(current!.staff_role === "manager" ? "staffRole.manager" : "staffRole.staff")}</Badge>
          </div>
        </Card>
      </section>

      <section>
        <SectionTitle>{t("staff.scannerPrefs")}</SectionTitle>
        <ScannerPrefs />
      </section>

      <form action={logoutAction}>
        <Button variant="danger" size="lg" className="w-full"><LogOut className="size-5" /> {t("common.logout")}</Button>
      </form>
    </div>
  );
}
