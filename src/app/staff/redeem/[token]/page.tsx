import { RedeemPanel } from "@/components/staff/redeem-panel";
import { requireStaff } from "@/lib/staff";

import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("staff.validateTitle") };
}
export const dynamic = "force-dynamic";

export default async function RedeemPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { current } = await requireStaff();
  return <RedeemPanel code={decodeURIComponent(token)} venueId={current!.venue.id} venueName={current!.venue.name} />;
}
