import { RedeemPanel } from "@/components/staff/redeem-panel";
import { requireStaff } from "@/lib/staff";

export const metadata = { title: "Validate reward" };
export const dynamic = "force-dynamic";

export default async function RedeemPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { current } = await requireStaff();
  return <RedeemPanel code={decodeURIComponent(token)} venueId={current!.venue.id} venueName={current!.venue.name} />;
}
