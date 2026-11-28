"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { QrScanner } from "@/components/qr-scanner";
import { Alert, Button } from "@/components/ui";
import { parseScannedCode } from "@/lib/qr";

export function StaffScanner() {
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
        hint="Ask the customer to open the reward and turn up screen brightness"
        manualLabel="Enter backup code"
        manualPlaceholder="8-character backup code"
        onResult={(text) => {
          setPaused(true);
          const parsed = parseScannedCode(text, "reward");
          if (parsed.kind === "reward") router.push(`/staff/redeem/${encodeURIComponent(parsed.code)}`);
          else if (parsed.kind === "venue") setError("That's a venue check-in code, not a customer reward.");
          else setError("Not a GYMFUEL CLUB reward code.");
        }}
      />
    </div>
  );
}
