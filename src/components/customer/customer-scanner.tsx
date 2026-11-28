"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { QrScanner } from "@/components/qr-scanner";
import { Alert, Button } from "@/components/ui";
import { parseScannedCode } from "@/lib/qr";
import { useI18n } from "@/i18n/client";

export function CustomerScanner() {
  const router = useRouter();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  return (
    <div className="space-y-4">
      {error && (
        <div className="space-y-3">
          <Alert>{error}</Alert>
          <Button variant="secondary" className="w-full" onClick={() => { setError(null); setPaused(false); }}>{t("scan.again")}</Button>
        </div>
      )}
      <QrScanner
        paused={paused}
        hint={t("scan.hint")}
        manualLabel={t("scan.manualVenue")}
        onResult={(text) => {
          const parsed = parseScannedCode(text, "venue");
          setPaused(true);
          if (parsed.kind === "venue") {
            router.push(`/v/${encodeURIComponent(parsed.code)}`);
          } else if (parsed.kind === "reward" || parsed.kind === "customer") {
            setError(t("scan.isReward"));
          } else {
            setError(t("scan.notVenue"));
          }
        }}
      />
    </div>
  );
}
