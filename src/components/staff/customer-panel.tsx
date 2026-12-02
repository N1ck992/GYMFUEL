"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, CupSoda, Minus, ScanLine, XCircle } from "lucide-react";
import { clsx } from "clsx";
import { Avatar } from "@/components/brand";
import { Alert, Button, ButtonLink, Card, Skeleton, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";

type Lookup = {
  ok: boolean; code?: string;
  status: "VALID" | "INVALID" | "QR_EXPIRED" | "SUSPENDED";
  token?: string;
  customer_first_name?: string; customer_last_initial?: string; avatar_url?: string | null;
  products?: { product_id: string; name: string; portions: number; available_here: boolean; bonus_portions?: number; next_at?: string | null }[];
};

function feedback() {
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
}

/** Bartender view after scanning a member's QR: hand out portions (the member earns points by level). */
export function CustomerPanel({ code, venueId }: { code: string; venueId: string }) {
  const { t, error: errorText, time } = useI18n();
  const router = useRouter();
  const supabase = createClient();
  const [data, setData] = useState<Lookup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const requestIds = useRef(new Map<string, string>());

  // One request id per intended action; reused on retries so a double tap can't charge twice.
  const requestId = (key: string) => {
    if (!requestIds.current.has(key)) requestIds.current.set(key, crypto.randomUUID());
    return requestIds.current.get(key)!;
  };

  const load = useCallback(
    () =>
      supabase.rpc("staff_lookup_customer", { p_token: code, p_venue_id: venueId }).then(async ({ data, error }: { data: unknown; error: unknown }) => {
        const res = data as Lookup | null;
        if (error || !res) return setError(errorText(null));
        if (!res.ok) return setError(errorText(res.code));
        // A backup code may belong to a one-off reward instead of a member wallet.
        if (res.status === "INVALID" && /^[A-Z0-9]{8}$/i.test(code)) {
          const { data: reward } = await supabase.rpc("staff_lookup_reward", { p_token: code, p_venue_id: venueId });
          if ((reward as { status?: string } | null)?.status && (reward as { status: string }).status !== "INVALID") {
            router.replace(`/staff/redeem/${encodeURIComponent(code)}`);
            return;
          }
        }
        setData(res);
      }),
    [supabase, code, venueId, errorText, router],
  );

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function redeem(productId: string, name: string) {
    if (!data?.token) return;
    const key = `p:${productId}:${data.products?.find((p) => p.product_id === productId)?.portions}`;
    setBusy(key);
    setError(null);
    const { data: res } = await supabase.rpc("staff_redeem_portion", {
      p_token: data.token, p_venue_id: venueId, p_product_id: productId, p_request_id: requestId(key),
    });
    setBusy(null);
    const r = res as { ok: boolean; code?: string; portions_left?: number; points?: number; from_points?: boolean; next_at?: string } | null;
    if (!r?.ok) {
      setError(r?.code === "PORTION_LIMIT" && r.next_at ? t("staff.limitUntil", { time: time(r.next_at) }) : errorText(r?.code));
      return void load();
    }
    feedback();
    setDone(t("staff.portionGiven", { product: name, n: r.portions_left ?? 0 })
      + (r.from_points ? ` · ${t("staff.fromPoints")}` : r.points ? ` · ${t("staff.pointsEarned", { n: r.points })}` : ""));
    void load();
  }

  if (!data && !error) return <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-48" /><Skeleton className="h-40" /></div>;

  if (!data || data.status !== "VALID") {
    const status = data?.status;
    return (
      <div className="space-y-4">
        <div className={clsx("flex items-center gap-4 rounded-[var(--radius-card)] border-2 p-5",
          status === "QR_EXPIRED" ? "border-warning/50 bg-warning/10 text-warning" : "border-error/50 bg-error/10 text-error")}>
          {status === "QR_EXPIRED" ? <Clock className="size-12" /> : <XCircle className="size-12" />}
          <div>
            <p className="font-display text-2xl font-black uppercase leading-none">
              {status === "QR_EXPIRED" ? t("redeem.qrTimedOut") : status === "SUSPENDED" ? t("admin.suspended") : t("redeem.invalid")}
            </p>
            <p className="mt-1 text-sm opacity-90">
              {status === "QR_EXPIRED" ? t("staff.askReopenQr") : error ?? t("staff.notGymfuelQr")}
            </p>
          </div>
        </div>
        <ButtonLink href="/staff/scan" size="lg" className="w-full"><ScanLine className="size-5" /> {t("scan.again")}</ButtonLink>
      </div>
    );
  }

  const here = (data.products ?? []).filter((p) => p.available_here);
  const elsewhere = (data.products ?? []).filter((p) => !p.available_here);

  return (
    <div className="space-y-5 animate-rise">
      <Card className="flex items-center gap-4 p-5">
        <Avatar url={data.avatar_url} first={data.customer_first_name} last={data.customer_last_initial} className="size-14 text-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-success">{t("redeem.valid")}</p>
          <p className="truncate font-display text-3xl font-black uppercase leading-none">{data.customer_first_name} {data.customer_last_initial ? `${data.customer_last_initial}.` : ""}</p>
        </div>
      </Card>

      {done && (
        <div className="flex items-center gap-3 rounded-2xl border border-success/40 bg-success/10 p-4 text-success animate-pop" role="status">
          <CheckCircle2 className="size-7 shrink-0" /><p className="font-bold">{done}</p>
        </div>
      )}
      {error && <Alert>{error}</Alert>}

      <section>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">{t("staff.protein")}</p>
        {here.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line-2 p-4 text-sm text-muted">{t("staff.noPortionsHere")}</p>
        ) : (
          <div className="space-y-2">
            {here.map((p) => {
              const key = `p:${p.product_id}:${p.portions}`;
              const bonus = p.bonus_portions ?? 0;
              const jar = p.portions - bonus;
              const limited = !!p.next_at && bonus < 1 && jar > 0;
              const nextFromPoints = bonus > 0 && (jar < 1 || !!p.next_at);
              return (
                <Card key={p.product_id} className="flex items-center gap-3 p-3">
                  <div className="grid size-12 place-items-center rounded-xl bg-accent/12 text-accent"><CupSoda className="size-6" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-words font-display text-base font-black uppercase leading-tight">{p.name}</p>
                    <p className="text-sm text-muted">{t("staff.portionsLeft", { n: p.portions })}{bonus > 0 && ` · ${t("staff.bonusPortions", { n: bonus })}`}</p>
                    {limited && <p className="text-xs font-semibold text-warning">{t("staff.limitUntil", { time: time(p.next_at!) })}</p>}
                    {nextFromPoints && <p className="text-xs font-semibold text-accent">{t("staff.nextFromPoints")}</p>}
                  </div>
                  <Button className="h-14 shrink-0 px-3" disabled={!!busy || p.portions < 1 || limited} onClick={() => redeem(p.product_id, p.name)}>
                    {busy === key ? <Spinner /> : <><Minus className="size-4" /> {t("staff.give1")}</>}
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
        {elsewhere.length > 0 && (
          <p className="mt-2 text-xs text-muted">{t("staff.notHere", { list: elsewhere.map((p) => `${p.name} ×${p.portions}`).join(", ") })}</p>
        )}
      </section>

      <ButtonLink href="/staff/scan" size="lg" variant="secondary" className="w-full"><ScanLine className="size-5" /> {t("redeem.scanNext")}</ButtonLink>
    </div>
  );
}
