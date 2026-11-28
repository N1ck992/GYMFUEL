"use client";
import { WifiOff } from "lucide-react";
import { Logo } from "@/components/brand";
import { useI18n } from "@/i18n/client";

export default function OfflinePage() {
  const { t } = useI18n();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo size="sm" />
      <WifiOff className="mt-12 size-12 text-muted" />
      <h1 className="mt-6 font-display text-3xl font-black uppercase">{t("offline.title")}</h1>
      <p className="mt-2 text-muted">{t("offline.body")}</p>
    </main>
  );
}
