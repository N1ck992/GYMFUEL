"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, MapPin, RefreshCw, Timer } from "lucide-react";
import { QrImage } from "@/components/qr-image";
import { Alert, Button, ButtonLink, Card, Skeleton } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { errorMessage, formatDate, formatDateTime, timeLeft } from "@/lib/format";

type Token = { token: string; code: string; token_expires_at: string };

export function RewardQr({
  userRewardId, initialStatus, expiresAt, redeemedAt, venueName, venueAddress,
}: {
  userRewardId: string; initialStatus: string; expiresAt: string; redeemedAt: string | null; venueName: string; venueAddress?: string;
}) {
  const supabase = createClient();
  const expired = initialStatus !== "redeemed" && (initialStatus !== "available" || new Date(expiresAt) <= new Date());
  const [status, setStatus] = useState(expired ? "expired" : initialStatus);
  const [redeemed, setRedeemed] = useState(redeemedAt);
  const [token, setToken] = useState<Token | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const fetching = useRef(false);

  const issue = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    const { data } = await supabase.rpc("issue_reward_qr", { p_user_reward_id: userRewardId });
    fetching.current = false;
    const res = data as ({ ok: true } & Token) | { ok: false; code: string } | null;
    if (!res) return setError(errorMessage(null));
    if (!res.ok) {
      if (res.code === "REDEEMED") setStatus("redeemed");
      else if (res.code === "EXPIRED") setStatus("expired");
      else setError(errorMessage(res.code));
      return;
    }
    setError(null);
    setToken(res);
  }, [supabase, userRewardId]);

  // Issue the first QR, then re-issue shortly before each one times out.
  useEffect(() => {
    if (status !== "available") return;
    const delay = token ? Math.max(5_000, new Date(token.token_expires_at).getTime() - Date.now() - 30_000) : 0;
    const t = setTimeout(() => void issue(), delay);
    return () => clearTimeout(t);
  }, [status, token, issue]);

  // Tick every second for the countdown.
  useEffect(() => {
    if (status !== "available") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [status]);

  // Watch for staff confirming the redemption.
  useEffect(() => {
    if (status !== "available") return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      const { data } = await supabase.from("user_rewards").select("status, redeemed_at").eq("id", userRewardId).single();
      if (data?.status === "redeemed") {
        setStatus("redeemed");
        setRedeemed(data.redeemed_at);
        try { navigator.vibrate?.([60, 40, 120]); } catch { /* ignore */ }
      }
    }, 3000);
    return () => clearInterval(t);
  }, [status, supabase, userRewardId]);

  if (status === "redeemed") {
    return (
      <Card className="mt-6 p-8 text-center">
        <CheckCircle2 className="mx-auto size-16 text-success animate-pop" />
        <p className="mt-4 font-display text-2xl font-black uppercase">Reward redeemed</p>
        {redeemed && <p className="mt-1 text-sm text-muted">{formatDateTime(redeemed)}</p>}
        <p className="mt-3 text-sm text-muted">Enjoy! This reward can&apos;t be used again.</p>
        <ButtonLink href="/rewards" variant="secondary" className="mt-6 w-full">Back to rewards</ButtonLink>
      </Card>
    );
  }
  if (status !== "available") {
    return (
      <Card className="mt-6 p-8 text-center">
        <p className="font-display text-2xl font-black uppercase text-error">Expired</p>
        <p className="mt-2 text-sm text-muted">This reward expired on {formatDate(expiresAt)}.</p>
        <ButtonLink href="/rewards" variant="secondary" className="mt-6 w-full">Back to rewards</ButtonLink>
      </Card>
    );
  }

  const qrSecondsLeft = token ? Math.max(0, Math.floor((new Date(token.token_expires_at).getTime() - now) / 1000)) : 0;

  return (
    <div className="mt-6 space-y-4">
      <Card className="p-5">
        <div className="mx-auto max-w-[17rem]">
          {token ? (
            <QrImage value={`${window.location.origin}/staff/redeem/${token.token}`} label="Reward redemption QR code" className="animate-pop" />
          ) : (
            <Skeleton className="aspect-square w-full rounded-2xl" />
          )}
        </div>
        <div className="mt-4 text-center">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Backup code</p>
          <p className="font-mono text-2xl font-bold tracking-[0.3em]">{token ? token.code : "········"}</p>
          <p className="mt-2 text-xs text-muted">
            QR refreshes automatically{token ? ` · ${Math.floor(qrSecondsLeft / 60)}:${String(qrSecondsLeft % 60).padStart(2, "0")}` : ""}
          </p>
        </div>
        {error && (
          <div className="mt-4 space-y-2">
            <Alert>{error}</Alert>
            <Button variant="secondary" className="w-full" onClick={() => void issue()}><RefreshCw className="size-4" /> Retry</Button>
          </div>
        )}
      </Card>
      <p className="text-center font-display text-sm font-black uppercase tracking-wider">Show this to the staff member</p>
      <Card className="divide-y divide-line text-sm">
        <div className="flex items-center gap-3 p-4"><MapPin className="size-5 text-accent" /><div><p className="font-semibold">{venueName}</p>{venueAddress && <p className="text-muted">{venueAddress}</p>}</div></div>
        <div className="flex items-center gap-3 p-4"><Timer className="size-5 text-warning" /><div><p className="font-semibold">Expires {formatDateTime(expiresAt)}</p><p className="text-muted">{timeLeft(expiresAt)}</p></div></div>
      </Card>
    </div>
  );
}
