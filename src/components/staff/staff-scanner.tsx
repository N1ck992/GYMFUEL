"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { QrScanner } from "@/components/qr-scanner";
import { Alert, Button } from "@/components/ui";
import { parseScannedCode } from "@/lib/qr";
import { useI18n } from "@/i18n/client";

export function StaffScanner() {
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
        hint={t("staff.scanHint")}
        manualLabel={t("staff.manualCode")}
        manualPlaceholder={t("staff.manualPlaceholder")}
        onResult={(text) => {
          setPaused(true);
          const parsed = parseScannedCode(text, "customer");
          if (parsed.kind === "customer") router.push(`/staff/c/${encodeURIComponent(parsed.code)}`);
          else if (parsed.kind === "reward") router.push(`/staff/redeem/${encodeURIComponent(parsed.code)}`);
          else if (parsed.kind === "venue") setError(t("staff.isVenueCode"));
          else setError(t("staff.notReward"));
        }}
      />
    </div>
  );
}
