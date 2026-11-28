import { DiscoverList } from "@/components/customer/venue-list";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getVenuesWithPromos } from "@/lib/data";

export const metadata = { title: "Discover" };

export default async function DiscoverPage() {
  const { supabase } = await requireUser("/discover");
  const { venues } = await getVenuesWithPromos(supabase);
  return (
    <>
      <PageTitle eyebrow={`${venues.length} partner venues`} title="Discover" subtitle="Gyms, fitness bars and stores where your visits pay off." />
      <DiscoverList venues={venues} />
    </>
  );
}
