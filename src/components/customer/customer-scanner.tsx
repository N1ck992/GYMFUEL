"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { QrScanner } from "@/components/qr-scanner";
import { Alert, Button } from "@/components/ui";
import { parseScannedCode } from "@/lib/qr";

export function CustomerScanner() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);

  return (
    <div className="space-y-4">
      {error && (
        <div className="space-y-3">
          <Alert>{error}</Alert>
          <Button variant="secondary" className="w-full" onClick={() => { setError(null); setPaused(false); }}>Scan again</Button>
        </div>
      )}
      <QrScanner
        paused={paused}
        hint="Hold steady — it scans automatically"
        manualLabel="Enter venue code"
        onResult={(text) => {
          const parsed = parseScannedCode(text, "venue");
          setPaused(true);
          if (parsed.kind === "venue") {
            router.push(`/v/${encodeURIComponent(parsed.code)}`);
          } else if (parsed.kind === "reward") {
            setError("That's a reward QR code. Show it to venue staff — they scan it from their device.");
          } else {
            setError("This isn't a GYMFUEL CLUB venue code.");
          }
        }}
      />
    </div>
  );
}
