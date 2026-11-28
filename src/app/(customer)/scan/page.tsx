import { CustomerScanner } from "@/components/customer/customer-scanner";
import { PageTitle } from "@/components/ui";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.scan") };
}

export default async function ScanPage() {
  const { t } = await getI18n();
  return (
    <>
      <PageTitle eyebrow={t("scan.eyebrow")} title={t("scan.title")} subtitle={t("scan.subtitle")} />
      <CustomerScanner />
    </>
  );
}
