import { AdminHeader } from "@/components/admin/ui";
import { VenueForm } from "@/components/admin/venue-form";
import { Card } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("admin.newVenue") };
}

export default async function NewVenuePage() {
  await requireRole(["super_admin"], "/admin/venues/new");
  const { t } = await getI18n();
  return (
    <>
      <AdminHeader title={t("admin.newVenue")} subtitle={t("admin.newVenueSubtitle")} />
      <Card className="p-6"><VenueForm /></Card>
    </>
  );
}
