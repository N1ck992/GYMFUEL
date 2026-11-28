"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RefreshCw, SunMedium } from "lucide-react";
import { QrImage } from "@/components/qr-image";
import { Alert, Button, Card, Skeleton } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";

type Token = { token: string; code: string; expires_at: string };

/** Personal rotating QR shown to the bartender. Detects redemptions and refreshes balances. */
export function WalletQr({ firstName }: { firstName: string }) {
  const { t, error: errorText } = useI18n();
  const router = useRouter();
  const supabase = createClient();
  const [token, setToken] = useState<Token | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [flash, setFlash] = useState<string | null>(null);
  const lastSeen = useRef<string | null | undefined>(undefined); // undefined = not loaded yet
  const fetching = useRef(false);

  const issue = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    const { data } = await supabase.rpc("issue_wallet_qr");
    fetching.current = false;
    const res = data as ({ ok: true } & Token) | { ok: false; code: string } | null;
    if (!res || !res.ok) return setError(errorText(res && !res.ok ? res.code : null));
    setError(null);
    setToken(res);
  }, [supabase, errorText]);

  useEffect(() => {
    const delay = token ? Math.max(5_000, new Date(token.expires_at).getTime() - Date.now() - 30_000) : 0;
    const timer = setTimeout(() => void issue(), delay);
    return () => clearTimeout(timer);
  }, [token, issue]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Watch for the bartender's scan: newest spend/redeem notification appears → flash + refresh balances.
  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const { data } = await supabase.from("notifications").select("id, kind, title")
        .in("kind", ["portion_redeemed", "credits_spent"]).order("created_at", { ascending: false }).limit(1);
      const latest = data?.[0] ?? null;
      if (lastSeen.current === undefined) { lastSeen.current = latest?.id ?? null; return; }
      if (latest && latest.id !== lastSeen.current) {
        lastSeen.current = latest.id;
        setFlash(latest.kind === "portion_redeemed" ? t("wallet.flashPortion") : t("wallet.flashCredits"));
        try { navigator.vibrate?.([60, 40, 120]); } catch { /* ignore */ }
        router.refresh();
        setTimeout(() => setFlash(null), 4000);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [supabase, router, t]);

  const secondsLeft = token ? Math.max(0, Math.floor((new Date(token.expires_at).getTime() - now) / 1000)) : 0;

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">{t("wallet.eyebrow")}</p>
      <h1 className="mt-1 font-display text-3xl font-black uppercase leading-none">{t("wallet.title", { name: firstName })}</h1>
      <Card className="relative mt-4 overflow-hidden p-5">
        {flash && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-bg/95 text-center animate-rise">
            <CheckCircle2 className="size-16 text-success animate-pop" />
            <p className="font-display text-2xl font-black uppercase">{flash}</p>
          </div>
        )}
        <div className="mx-auto max-w-[17rem]">
          {token ? (
            <QrImage value={`${window.location.origin}/staff/c/${token.token}`} label={t("wallet.qrLabel")} />
          ) : (
            <Skeleton className="aspect-square w-full rounded-2xl" />
          )}
        </div>
        <div className="mt-4 text-center">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("rewardQr.backup")}</p>
          <p className="font-mono text-2xl font-bold tracking-[0.3em]">{token ? token.code : "········"}</p>
          <p className="mt-2 text-xs text-muted">
            {t("rewardQr.refreshes")}{token ? ` · ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}` : ""}
          </p>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted"><SunMedium className="size-4" />{t("wallet.brightness")}</p>
        </div>
        {error && (
          <div className="mt-4 space-y-2">
            <Alert>{error}</Alert>
            <Button variant="secondary" className="w-full" onClick={() => void issue()}><RefreshCw className="size-4" /> {t("common.retry")}</Button>
          </div>
        )}
      </Card>
    </div>
  );
}
