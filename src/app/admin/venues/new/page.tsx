import { AdminHeader } from "@/components/admin/ui";
import { VenueForm } from "@/components/admin/venue-form";
import { Card } from "@/components/ui";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "New venue" };

export default async function NewVenuePage() {
  await requireRole(["super_admin"], "/admin/venues/new");
  return (
    <>
      <AdminHeader title="New venue" subtitle="A unique check-in QR code is generated automatically." />
      <Card className="p-6"><VenueForm /></Card>
    </>
  );
}
