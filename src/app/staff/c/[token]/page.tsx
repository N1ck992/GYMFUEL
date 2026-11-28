import { CustomerPanel } from "@/components/staff/customer-panel";
import { requireStaff } from "@/lib/staff";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("staff.customerTitle") };
}
export const dynamic = "force-dynamic";

export default async function StaffCustomerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { current } = await requireStaff();
  return <CustomerPanel code={decodeURIComponent(token)} venueId={current!.venue.id} />;
}
