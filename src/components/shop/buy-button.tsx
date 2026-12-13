"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { Alert, Button, ButtonLink, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";

type Target = { kind: "product"; packageId: string; title: string; subtitle: string; price: string };

/** Opens a confirmation sheet and performs the (test) purchase server-side. */
export function BuyButton({ target, testMode, children, variant = "primary", className, available = true }: {
  target: Target; testMode: boolean; children: React.ReactNode; variant?: "primary" | "secondary"; className?: string; available?: boolean;
}) {
  const { t, error: errorText } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [requestId, setRequestId] = useState<string | null>(null);

  function openSheet() {
    setRequestId(crypto.randomUUID()); // one id per attempt → double taps can't buy twice
    setError(null);
    setDone(false);
    setOpen(true);
  }

  async function pay() {
    setBusy(true);
    setError(null);
    const { data, error: rpcError } = await createClient().rpc("purchase_package", { p_package_id: target.packageId, p_request_id: requestId });
    setBusy(false);
    const res = data as { ok: boolean; code?: string } | null;
    if (rpcError || !res) return setError(errorText(null));
    if (!res.ok) return setError(errorText(res.code));
    try { navigator.vibrate?.([40, 60, 80]); } catch { /* ignore */ }
    setDone(true);
    router.refresh();
  }

  return (
    <>
      <Button variant={variant} className={className} onClick={openSheet} disabled={!available}>{children}</Button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg/80 backdrop-blur-sm sm:items-center" role="dialog" aria-modal>
          <div className="w-full max-w-md rounded-t-[1.75rem] border border-line-2 bg-bg-2 p-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] animate-rise sm:rounded-[1.75rem]">
            {done ? (
              <div className="text-center">
                <CheckCircle2 className="mx-auto size-16 text-success animate-pop" />
                <p className="mt-4 font-display text-2xl font-black uppercase">{t("shop.paid")}</p>
                <p className="mt-1 text-muted">{target.title}</p>
                <div className="mt-6 grid gap-2">
                  <ButtonLink href="/wallet" size="lg">{t("shop.toWallet")}</ButtonLink>
                  <Button variant="ghost" onClick={() => setOpen(false)}>{t("shop.continue")}</Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">{t("shop.confirm")}</p>
                    <p className="mt-1 font-display text-2xl font-black uppercase leading-tight">{target.title}</p>
                    <p className="text-sm text-muted">{target.subtitle}</p>
                  </div>
                  <button onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-full bg-card" aria-label={t("common.close")}><X className="size-5" /></button>
                </div>
                <div className="mt-6 flex items-center justify-between rounded-2xl border border-line bg-card p-4">
                  <span className="text-muted">{t("shop.total")}</span>
                  <span className="font-display text-3xl font-black text-accent">{target.price}</span>
                </div>
                {testMode && <p className="mt-3 text-xs text-warning">{t("shop.testMode")}</p>}
                {error && <div className="mt-4"><Alert>{error}</Alert></div>}
                <Button size="lg" className="mt-6 w-full" disabled={busy} onClick={pay}>
                  {busy ? <Spinner /> : t("shop.pay", { price: target.price })}
                </Button>
                <p className="mt-3 text-center text-xs text-muted">
                  {t("shop.offerNote")} <Link href="/terms" target="_blank" className="text-text underline">{t("shop.offerLink")}</Link>
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
