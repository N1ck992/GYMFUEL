"use client";
import { Download } from "lucide-react";
import { Button } from "@/components/ui";
import { useI18n } from "@/i18n/client";

export function CsvButton({ rows, filename }: { rows: (string | number)[][]; filename: string }) {
  const { t } = useI18n();
  return (
    <Button variant="secondary" onClick={() => {
      const body = rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\n");
      const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    }}>
      <Download className="size-4" /> {t("adminShop.exportCsv")}
    </Button>
  );
}
