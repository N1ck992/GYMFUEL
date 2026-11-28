"use client";
import { AlertTriangle } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui";
import { useI18n } from "@/i18n/client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <AlertTriangle className="size-12 text-warning" />
      <h1 className="mt-6 font-display text-3xl font-black uppercase">{t("errorPage.title")}</h1>
      <p className="mt-2 text-muted">{t("errorPage.body")}</p>
      <div className="mt-8 grid w-full gap-3">
        <Button size="lg" onClick={reset}>{t("common.tryAgain")}</Button>
        <ButtonLink href="/" variant="secondary" size="lg">{t("common.goHome")}</ButtonLink>
      </div>
    </main>
  );
}
