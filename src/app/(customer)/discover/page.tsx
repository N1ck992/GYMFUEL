import { DiscoverList } from "@/components/customer/venue-list";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getVenuesWithPromos } from "@/lib/data";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.discover") };
}

export default async function DiscoverPage() {
  const { supabase } = await requireUser("/discover");
  const { t } = await getI18n();
  const { venues } = await getVenuesWithPromos(supabase);
  return (
    <>
      <PageTitle eyebrow={t("discover.eyebrow", { n: venues.length })} title={t("nav.discover")} subtitle={t("discover.subtitle")} />
      <DiscoverList venues={venues} />
    </>
  );
}
