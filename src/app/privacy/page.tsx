import { LegalPage } from "@/components/legal";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("legal.privacy") };
}

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
