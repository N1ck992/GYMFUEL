import Link from "next/link";
import { ForgotForm } from "@/components/auth-forms";
import { getI18n } from "@/i18n/server";

export default async function ForgotPage() {
  const { t } = await getI18n();
  return (
    <>
      <h1 className="font-display text-4xl font-black uppercase leading-none">{t("auth.forgotTitle")}</h1>
      <p className="mb-8 mt-3 text-muted">{t("auth.forgotSubtitle")}</p>
      <ForgotForm />
      <Link href="/login" className="mt-8 block text-center text-sm font-semibold text-accent">{t("auth.backToLogin")}</Link>
    </>
  );
}
