"use client";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui";
import { useI18n } from "@/i18n/client";

export function PrintButton() {
  const { t } = useI18n();
  return <Button onClick={() => window.print()}><Printer className="size-4" /> {t("admin.printPoster")}</Button>;
}
