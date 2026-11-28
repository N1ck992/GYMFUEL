import { StaffScanner } from "@/components/staff/staff-scanner";
import { PageTitle } from "@/components/ui";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("staff.scanReward") };
}

export default async function StaffScanPage() {
  const { t } = await getI18n();
  return (
    <>
      <PageTitle eyebrow={t("staff.redeemEyebrow")} title={t("staff.scanReward")} subtitle={t("staff.scanSubtitle")} />
      <StaffScanner />
    </>
  );
}
