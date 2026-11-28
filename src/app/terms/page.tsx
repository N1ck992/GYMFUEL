import { LegalPage } from "@/components/legal";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("legal.terms") };
}

export default function TermsPage() {
  return <LegalPage kind="terms" />;
}
