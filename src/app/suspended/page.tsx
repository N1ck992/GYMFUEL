import { logoutAction } from "@/app/actions/auth";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui";
import { getI18n } from "@/i18n/server";

export default async function SuspendedPage() {
  const { t } = await getI18n();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5">
      <Logo size="sm" />
      <h1 className="mt-10 font-display text-4xl font-black uppercase">{t("suspended.title")}</h1>
      <p className="mt-3 text-muted">{t("suspended.body")}</p>
      <form action={logoutAction} className="mt-8">
        <Button variant="secondary" size="lg" className="w-full">{t("common.logout")}</Button>
      </form>
    </main>
  );
}
