"use client";
import { useState } from "react";
import { Check, Gift, MapPin } from "lucide-react";
import { Alert, Button, ButtonLink, Card, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";

type Result = {
  ok: boolean;
  code?: string;
  venue_name: string;
  created_at: string;
  points_earned: number;
  first_visit: boolean;
  rewards: { user_reward_id: string; title: string; reward_type: string; description: string }[];
};

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }),
  );
}

export function CheckInPanel({ code, points, gpsRequired, venueName }: { code: string; points: number; gpsRequired: boolean; venueName: string }) {
  const { t, error: errorText, dateTime } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    let lat: number | null = null;
    let lng: number | null = null;
    if (gpsRequired) {
      try {
        const pos = await getPosition();
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } catch {
        setBusy(false);
        setError(t("checkin.locationRequired"));
        return;
      }
    }
    const { data, error: rpcError } = await createClient().rpc("perform_check_in", { p_code: code, p_lat: lat, p_lng: lng });
    setBusy(false);
    const res = data as Result | null;
    if (rpcError || !res) return setError(errorText(null));
    if (!res.ok) return setError(errorText(res.code));
    try { navigator.vibrate?.([40, 60, 80]); } catch { /* ignore */ }
    setResult(res);
  }

  if (result) {
    const unlocked = result.rewards.filter((r) => r.reward_type !== "bonus_points");
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-bg">
        <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),2rem)]">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-80" style={{ background: "radial-gradient(60% 100% at 50% 0%, rgb(198 255 69 / 0.25), transparent)" }} />
          <div className="relative mt-10 flex flex-col items-center text-center">
            <div className="grid size-24 place-items-center rounded-full bg-accent text-accent-ink animate-pop">
              <Check className="size-12" strokeWidth={3} />
            </div>
            <h1 className="mt-8 font-display text-4xl font-black uppercase leading-none animate-rise">{t("checkin.complete1")}<br />{t("checkin.complete2")}</h1>
            <p className="mt-4 text-lg text-muted animate-rise">
              {t("checkin.earnedPrefix")} <span className="font-display font-black text-accent">{t("checkin.points", { n: result.points_earned })}</span>.
            </p>
          </div>

          <Card className="relative mt-8 divide-y divide-line">
            <Row label={t("checkin.venue")} value={result.venue_name} />
            <Row label={t("checkin.dateTime")} value={dateTime(result.created_at)} />
            <Row label={t("checkin.pointsEarned")} value={`+${result.points_earned}`} accent />
            <Row label={t("checkin.rewardUnlocked")} value={result.rewards.length ? result.rewards.map((r) => r.title).join(", ") : "—"} />
          </Card>

          {unlocked.map((r) => (
            <div key={r.user_reward_id} className="relative mt-4 overflow-hidden rounded-[var(--radius-card)] border border-accent/40 bg-[#11150c] p-5 animate-pop">
              <div className="flex items-center gap-3">
                <Gift className="size-8 text-accent" />
                <div>
                  <p className="text-[11px] font-black uppercase tracking-[0.2em] text-accent">{t("checkin.newReward")}</p>
                  <p className="font-display text-xl font-black uppercase">{r.title}</p>
                </div>
              </div>
            </div>
          ))}

          <div className="mt-auto space-y-3 pt-8">
            <ButtonLink href={unlocked.length === 1 ? `/rewards/${unlocked[0].user_reward_id}` : "/rewards"} size="lg" className="w-full">{t("checkin.viewRewards")}</ButtonLink>
            <ButtonLink href="/home" size="lg" variant="secondary" className="w-full">{t("common.backHome")}</ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Card className="p-5">
      <p className="text-xs font-bold uppercase tracking-wider text-muted">{t("checkin.checkInAt")}</p>
      <p className="font-display text-xl font-black uppercase">{venueName}</p>
      <p className="mt-1 text-sm text-muted">
        {t("checkin.earnPrefix")} <span className="font-bold text-accent">{t("checkin.points", { n: points })}</span> {t("checkin.earnSuffix")}
      </p>
      {gpsRequired && (
        <p className="mt-3 flex items-center gap-2 text-xs text-muted"><MapPin className="size-4 text-accent" />{t("checkin.gpsNote")}</p>
      )}
      {error && <div className="mt-4"><Alert>{error}</Alert></div>}
      <Button size="lg" className="mt-5 w-full" onClick={confirm} disabled={busy}>
        {busy ? <Spinner /> : t("checkin.confirm")}
      </Button>
    </Card>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className={accent ? "font-display text-lg font-black text-accent" : "text-right font-semibold"}>{value}</span>
    </div>
  );
}
