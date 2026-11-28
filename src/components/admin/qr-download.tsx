"use client";
import { Download } from "lucide-react";
import { qrPngDataUrl } from "@/components/qr-image";
import { Button } from "@/components/ui";

export function QrDownload({ value, filename }: { value: string; filename: string }) {
  return (
    <Button onClick={async () => {
      const url = await qrPngDataUrl(value, 2048);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
    }}>
      <Download className="size-4" /> Download PNG (2048px)
    </Button>
  );
}
