"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CameraOff, Flashlight, FlashlightOff, Keyboard, RefreshCw } from "lucide-react";
import { Button, Input } from "@/components/ui";

type ScannerState = "starting" | "scanning" | "denied" | "unavailable" | "paused";

type Html5QrcodeInstance = {
  start: (...args: unknown[]) => Promise<unknown>;
  stop: () => Promise<void>;
  clear: () => void;
  isScanning: boolean;
  getRunningTrackCameraCapabilities: () => { torchFeature: () => { isSupported: () => boolean; apply: (v: boolean) => Promise<void> } };
};

/**
 * Camera QR scanner (rear camera preferred) with torch toggle, permission/error
 * handling and manual-code fallback. Calls onResult once per scan; parent decides what to do.
 */
export function QrScanner({
  onResult,
  hint = "Point your camera at the QR code",
  manualLabel = "Enter code manually",
  manualPlaceholder = "8-character code",
  paused = false,
}: {
  onResult: (text: string) => void;
  hint?: string;
  manualLabel?: string;
  manualPlaceholder?: string;
  paused?: boolean;
}) {
  const regionId = `qr-region-${useId().replace(/:/g, "")}`;
  const scannerRef = useRef<Html5QrcodeInstance | null>(null);
  const handled = useRef(false);
  const onResultRef = useRef(onResult);
  const [state, setState] = useState<ScannerState>("starting");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  const stop = useCallback(async () => {
    const s = scannerRef.current;
    scannerRef.current = null;
    if (s) {
      try {
        if (s.isScanning) await s.stop();
        s.clear();
      } catch {
        /* already stopped */
      }
    }
  }, []);

  useEffect(() => {
    if (paused) return;
    let cancelled = false;
    handled.current = false;

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState("unavailable");
        return;
      }
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (cancelled) return;
      const scanner = new Html5Qrcode(regionId, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      }) as unknown as Html5QrcodeInstance;
      scannerRef.current = scanner;
      try {
        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 12,
            qrbox: (w: number, h: number) => {
              const size = Math.floor(Math.min(w, h) * 0.72);
              return { width: size, height: size };
            },
            aspectRatio: 1,
          },
          (text: string) => {
            if (handled.current) return;
            handled.current = true;
            try {
              const prefs = JSON.parse(localStorage.getItem("gf_staff_prefs") ?? "{}");
              if (prefs.vibrate !== false) navigator.vibrate?.(60);
            } catch {
              /* storage or vibration unavailable */
            }
            onResultRef.current(text);
          },
          () => {},
        );
        if (cancelled) {
          await stop();
          return;
        }
        setState("scanning");
        try {
          setTorchSupported(scanner.getRunningTrackCameraCapabilities().torchFeature().isSupported());
        } catch {
          setTorchSupported(false);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = String((err as Error)?.message ?? err);
        setState(/permission|notallowed|denied/i.test(msg) ? "denied" : "unavailable");
        await stop();
      }
    })();

    return () => {
      cancelled = true;
      void stop();
    };
  }, [paused, attempt, stop, regionId]);

  const toggleTorch = async () => {
    try {
      await scannerRef.current?.getRunningTrackCameraCapabilities().torchFeature().apply(!torchOn);
      setTorchOn((t) => !t);
    } catch {
      setTorchSupported(false);
    }
  };

  const failed = state === "denied" || state === "unavailable";

  return (
    <div>
      <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-card)] border border-line bg-black">
        <div id={regionId} className="size-full [&_video]:!size-full [&_video]:object-cover" />

        {!failed && (
          <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="relative size-[72%]">
              {["left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl",
                "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-2xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-2xl"].map((c) => (
                <span key={c} className={`absolute size-10 border-accent ${c}`} />
              ))}
              {state === "scanning" && <span className="absolute inset-x-4 top-1/2 h-0.5 animate-pulse bg-accent/80 shadow-[0_0_20px_#C6FF45]" />}
            </div>
          </div>
        )}

        {state === "starting" && (
          <div className="absolute inset-0 grid place-items-center text-sm text-muted">Starting camera…</div>
        )}

        {failed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <CameraOff className="size-10 text-muted" />
            <p className="font-display text-lg font-black uppercase">
              {state === "denied" ? "Camera access blocked" : "Camera unavailable"}
            </p>
            <p className="text-sm text-muted">
              {state === "denied"
                ? "Allow camera access for this site in your browser settings, then try again."
                : "We couldn't start the camera. You can enter the code manually instead."}
            </p>
            <Button variant="secondary" size="sm" onClick={() => { setState("starting"); setAttempt((a) => a + 1); }}>
              <RefreshCw className="size-4" /> Try again
            </Button>
          </div>
        )}

        {state === "scanning" && torchSupported && (
          <button
            onClick={toggleTorch}
            className="absolute bottom-4 right-4 grid size-12 place-items-center rounded-full bg-black/60 text-white backdrop-blur"
            aria-label={torchOn ? "Turn flashlight off" : "Turn flashlight on"}
            aria-pressed={torchOn}
          >
            {torchOn ? <FlashlightOff className="size-5" /> : <Flashlight className="size-5" />}
          </button>
        )}
      </div>

      <p className="mt-4 text-center text-sm text-muted">{hint}</p>

      <div className="mt-5">
        {manual ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) onResultRef.current(code.trim());
            }}
          >
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={manualPlaceholder}
              autoCapitalize="characters"
              autoComplete="off"
              className="font-mono uppercase tracking-widest"
              aria-label={manualLabel}
              autoFocus
            />
            <Button type="submit" className="shrink-0">Go</Button>
          </form>
        ) : (
          <Button variant="secondary" className="w-full" onClick={() => setManual(true)}>
            <Keyboard className="size-4" /> {manualLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
