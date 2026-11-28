"use client";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Gift, MapPin, ScanLine, XCircle } from "lucide-react";
import { clsx } from "clsx";
import { Alert, Button, ButtonLink, Card, Skeleton, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import type { RewardType } from "@/lib/types";

type Lookup = {
  ok: boolean; code?: string;
  status: "VALID" | "REDEEMED" | "EXPIRED" | "INVALID" | "QR_EXPIRED" | "WRONG_VENUE";
  token: string; customer_first_name: string; reward_title: string; reward_description: string; reward_type: RewardType;
  venue_name: string; expires_at: string; redeemed_at: string | null; redeemed_venue: string | null;
};

const STATUS: Record<Lookup["status"], { label: MessageKey; tone: string; icon: typeof CheckCircle2 }> = {
  VALID: { label: "redeem.valid", tone: "border-success/50 bg-success/10 text-success", icon: CheckCircle2 },
  REDEEMED: { label: "redeem.already", tone: "border-error/50 bg-error/10 text-error", icon: XCircle },
  EXPIRED: { label: "rstatus.expired", tone: "border-warning/50 bg-warning/10 text-warning", icon: Clock },
  QR_EXPIRED: { label: "redeem.qrTimedOut", tone: "border-warning/50 bg-warning/10 text-warning", icon: Clock },
  WRONG_VENUE: { label: "redeem.wrongVenue", tone: "border-error/50 bg-error/10 text-error", icon: AlertTriangle },
  INVALID: { label: "redeem.invalid", tone: "border-error/50 bg-error/10 text-error", icon: XCircle },
};

export function RedeemPanel({ code, venueId, venueName }: { code: string; venueId: string; venueName: string }) {
  const supabase = createClient();
  const { t, error: errorText, dateTime, rewardType } = useI18n();
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(
    () =>
      supabase.rpc("staff_lookup_reward", { p_token: code, p_venue_id: venueId }).then(({ data, error }: { data: unknown; error: unknown }) => {
        const res = data as Lookup | null;
        if (error || !res) return setError(errorText(null));
        if (!res.ok) return setError(errorText(res.code));
        setLookup(res);
      }),
    [supabase, code, venueId, errorText],
  );

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function confirm() {
    if (!lookup) return;
    setBusy(true);
    setError(null);
    const { data } = await supabase.rpc("staff_redeem_reward", { p_token: lookup.token, p_venue_id: venueId });
    setBusy(false);
    const res = data as { ok: boolean; code?: string; reward_title?: string } | null;
    if (!res?.ok) {
      setError(errorText(res?.code));
      void load();
      return;
    }
    try {
      const prefs = JSON.parse(localStorage.getItem("gf_staff_prefs") ?? "{}");
      if (prefs.vibrate !== false) navigator.vibrate?.([80, 50, 120]);
      if (prefs.sound) {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      }
    } catch { /* ignore */ }
    setDone(res.reward_title ?? lookup.reward_title);
  }

  if (done) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center text-center">
        <div className="grid size-28 place-items-center rounded-full bg-success text-accent-ink animate-pop"><CheckCircle2 className="size-16" strokeWidth={2.5} /></div>
        <h1 className="mt-8 font-display text-4xl font-black uppercase leading-none">{t("redeem.success")}</h1>
        <p className="mt-4 text-muted">{done} · {lookup?.customer_first_name}</p>
        <ButtonLink href="/staff/scan" size="lg" className="mt-10 w-full"><ScanLine className="size-5" /> {t("redeem.scanNext")}</ButtonLink>
        <ButtonLink href="/staff" variant="ghost" className="mt-2 w-full">{t("staffNav.dashboard")}</ButtonLink>
      </div>
    );
  }

  if (error && !lookup) {
    return (
      <div className="space-y-4">
        <Alert>{error}</Alert>
        <ButtonLink href="/staff/scan" size="lg" className="w-full">{t("scan.again")}</ButtonLink>
      </div>
    );
  }

  if (!lookup) {
    return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;
  }

  const st = STATUS[lookup.status];
  const Icon = st.icon;
  const known = lookup.status !== "INVALID";

  return (
    <div className="space-y-4 animate-rise">
      <div className={clsx("flex items-center gap-4 rounded-[var(--radius-card)] border-2 p-5", st.tone)}>
        <Icon className="size-12 shrink-0" strokeWidth={2.4} />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">{t("redeem.status")}</p>
          <p className="font-display text-3xl font-black uppercase leading-none">{t(st.label)}</p>
        </div>
      </div>

      {known && (
        <Card className="divide-y divide-line">
          <div className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("redeem.customer")}</p>
            <p className="font-display text-3xl font-black uppercase">{lookup.customer_first_name || t("redeem.member")}</p>
          </div>
          <div className="flex gap-3 p-5">
            <Gift className="size-6 shrink-0 text-accent" />
            <div>
              <p className="font-display text-xl font-black uppercase leading-tight">{lookup.reward_title}</p>
              <p className="text-xs font-bold uppercase tracking-wider text-muted">{rewardType(lookup.reward_type)}</p>
              {lookup.reward_description && <p className="mt-1 text-sm text-muted">{lookup.reward_description}</p>}
            </div>
          </div>
          <div className="grid grid-cols-2 divide-x divide-line text-sm">
            <div className="p-4"><p className="flex items-center gap-1 text-xs text-muted"><MapPin className="size-3.5" />{t("redeem.redeemAt")}</p><p className="font-semibold">{lookup.venue_name === "Any participating venue" ? t("rewards.anyParticipating") : lookup.venue_name}</p></div>
            <div className="p-4"><p className="flex items-center gap-1 text-xs text-muted"><Clock className="size-3.5" />{t("redeem.expires")}</p><p className="font-semibold">{dateTime(lookup.expires_at)}</p></div>
          </div>
          {lookup.status === "REDEEMED" && lookup.redeemed_at && (
            <div className="p-4 text-sm text-error">{lookup.redeemed_venue ? t("redeem.redeemedAtVenue", { date: dateTime(lookup.redeemed_at), venue: lookup.redeemed_venue }) : t("redeem.redeemedOn", { date: dateTime(lookup.redeemed_at) })}</div>
          )}
          {lookup.status === "WRONG_VENUE" && <div className="p-4 text-sm text-error">{t("redeem.onlyValidAt", { venue: lookup.venue_name, here: venueName })}</div>}
          {lookup.status === "QR_EXPIRED" && <div className="p-4 text-sm text-warning">{t("redeem.askRefresh")}</div>}
        </Card>
      )}

      {error && <Alert>{error}</Alert>}

      {lookup.status === "VALID" ? (
        <Button size="lg" className="h-20 w-full text-lg" onClick={confirm} disabled={busy}>
          {busy ? <Spinner /> : t("redeem.confirm")}
        </Button>
      ) : (
        <ButtonLink href="/staff/scan" size="lg" variant="secondary" className="w-full"><ScanLine className="size-5" /> {t("scan.again")}</ButtonLink>
      )}
      {lookup.status === "VALID" && <p className="text-center text-xs text-muted">{t("redeem.handOver")}</p>}
    </div>
  );
}
