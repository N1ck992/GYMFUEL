import { redirect } from "next/navigation";
import { ResetForm } from "@/components/auth-forms";
import { getSession } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export default async function ResetPage() {
  const { user } = await getSession();
  if (!user) redirect("/forgot-password");
  const { t } = await getI18n();
  return (
    <>
      <h1 className="font-display text-4xl font-black uppercase leading-none">{t("auth.newPasswordTitle")}</h1>
      <p className="mb-8 mt-3 text-muted">{t("auth.newPasswordSubtitle")}</p>
      <ResetForm />
    </>
  );
}
