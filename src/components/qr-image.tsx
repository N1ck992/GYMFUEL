"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { clsx } from "clsx";

/** Renders a QR code as inline SVG (crisp at any size). */
export function QrImage({ value, className, label }: { value: string; className?: string; label?: string }) {
  const [svg, setSvg] = useState<string>("");
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#0B0D0F", light: "#FFFFFF" } })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(""));
    return () => { alive = false; };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={label ?? "QR code"}
      className={clsx("aspect-square overflow-hidden rounded-2xl bg-white p-3 [&_svg]:size-full", className)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export async function qrPngDataUrl(value: string, width = 2048) {
  return QRCode.toDataURL(value, { errorCorrectionLevel: "H", margin: 2, width, color: { dark: "#0B0D0F", light: "#FFFFFF" } });
}
