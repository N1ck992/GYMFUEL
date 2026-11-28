import { ButtonLink } from "@/components/ui";
import { Logo } from "@/components/brand";
import { getI18n } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo size="sm" />
      <p className="mt-12 font-display text-7xl font-black text-accent">404</p>
      <h1 className="mt-2 font-display text-2xl font-black uppercase">{t("notFound.title")}</h1>
      <p className="mt-2 text-muted">{t("notFound.body")}</p>
      <ButtonLink href="/" size="lg" className="mt-8 w-full">{t("notFound.back")}</ButtonLink>
    </main>
  );
}
