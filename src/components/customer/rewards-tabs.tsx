"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Gift, PartyPopper, QrCode } from "lucide-react";
import { clsx } from "clsx";
import { RewardCard, type RewardDisplayStatus } from "./reward-card";
import { Alert, Button, ButtonLink, EmptyState, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import type { RewardType } from "@/lib/types";

export type OwnedItem = {
  id: string; title: string; description: string; type: RewardType; imageUrl: string | null;
  venueName: string; expiresAt: string; redeemedAt: string | null; status: RewardDisplayStatus;
};
export type CatalogItem = {
  id: string; title: string; description: string; type: RewardType; imageUrl: string | null;
  pointsCost: number; claimable: boolean; status: RewardDisplayStatus; hint: string; expiresInfo: string | null;
};

const TABS = ["Ready", "Unlock", "Redeemed", "Expired"] as const;
const TAB_LABEL: Record<(typeof TABS)[number], MessageKey> = {
  Ready: "rewards.tabReady", Unlock: "rewards.tabUnlock", Redeemed: "rewards.tabRedeemed", Expired: "rewards.tabExpired",
};

export function RewardsTabs({ owned, catalog }: { owned: OwnedItem[]; catalog: CatalogItem[] }) {
  const router = useRouter();
  const { t, error: errorText, date, timeLeft } = useI18n();
  const [tab, setTab] = useState<(typeof TABS)[number]>(owned.some((o) => o.status === "READY TO REDEEM") ? "Ready" : "Unlock");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState<{ id: string; title: string } | null>(null);

  const ready = owned.filter((o) => o.status === "READY TO REDEEM");
  const redeemed = owned.filter((o) => o.status === "REDEEMED");
  const expired = owned.filter((o) => o.status === "EXPIRED");
  const counts = { Ready: ready.length, Unlock: catalog.length, Redeemed: redeemed.length, Expired: expired.length };

  async function claim(item: CatalogItem) {
    setBusy(item.id);
    setError(null);
    const { data } = await createClient().rpc("claim_points_reward", { p_reward_id: item.id });
    setBusy(null);
    const res = data as { ok: boolean; code?: string; user_reward_id?: string } | null;
    if (!res?.ok) return setError(errorText(res?.code));
    setUnlocked({ id: res.user_reward_id!, title: item.title });
    router.refresh();
  }

  return (
    <div>
      <div className="-mx-5 mb-5 flex gap-2 overflow-x-auto px-5 no-scrollbar" role="tablist">
        {TABS.map((tb) => (
          <button key={tb} role="tab" aria-selected={tab === tb} onClick={() => setTab(tb)}
            className={clsx("h-10 shrink-0 rounded-full border px-4 text-xs font-bold uppercase tracking-wider transition",
              tab === tb ? "border-accent bg-accent text-accent-ink" : "border-line-2 bg-card text-muted")}>
            {t(TAB_LABEL[tb])} <span className="ml-1 opacity-70">{counts[tb]}</span>
          </button>
        ))}
      </div>

      {error && <div className="mb-4"><Alert>{error}</Alert></div>}

      <div className="space-y-3">
        {tab === "Ready" && (ready.length ? ready.map((o) => (
          <Link key={o.id} href={`/rewards/${o.id}`} className="block active:scale-[0.99]">
            <RewardCard title={o.title} description={o.description} type={o.type} status={o.status} imageUrl={o.imageUrl}
              meta={<>{o.venueName} · <span className="font-semibold text-warning">{timeLeft(o.expiresAt)}</span></>}
              footer={<span className="flex items-center justify-between font-display text-sm font-black uppercase text-accent"><span className="flex items-center gap-2"><QrCode className="size-4" />{t("rewards.showQr")}</span><ChevronRight className="size-4" /></span>} />
          </Link>
        )) : (
          <EmptyState icon={<Gift className="size-7" />} title={t("rewards.emptyTitle")}
            body={t("rewards.emptyBody")}
            action={<ButtonLink href="/wallet">{t("nav.myQr")}</ButtonLink>} />
        ))}

        {tab === "Unlock" && (catalog.length ? catalog.map((c) => (
          <RewardCard key={c.id} title={c.title} description={c.description} type={c.type} status={c.status} imageUrl={c.imageUrl}
            meta={<>{c.hint}{c.expiresInfo && <> · {t("rewards.ends", { date: date(c.expiresInfo) })}</>}</>}
            footer={c.pointsCost > 0 && (
              <Button className="w-full" size="md" disabled={!c.claimable || busy === c.id} onClick={() => claim(c)}
                variant={c.claimable ? "primary" : "secondary"}>
                {busy === c.id ? <Spinner /> : t("rewards.unlockFor", { n: c.pointsCost })}
              </Button>
            )} />
        )) : <EmptyState title={t("rewards.nothingTitle")} body={t("rewards.nothingBody")} />)}

        {tab === "Redeemed" && (redeemed.length ? redeemed.map((o) => (
          <Link key={o.id} href={`/rewards/${o.id}`} className="block">
            <RewardCard title={o.title} type={o.type} status={o.status} imageUrl={o.imageUrl}
              meta={<>{t("rewards.redeemedOn", { date: o.redeemedAt ? date(o.redeemedAt) : "" })} · {o.venueName}</>} />
          </Link>
        )) : <EmptyState title={t("rewards.noRedeemedTitle")} body={t("rewards.noRedeemedBody")} />)}

        {tab === "Expired" && (expired.length ? expired.map((o) => (
          <RewardCard key={o.id} title={o.title} type={o.type} status={o.status} imageUrl={o.imageUrl}
            meta={<>{t("rewards.expiredOn", { date: date(o.expiresAt) })}</>} />
        )) : <EmptyState title={t("rewards.noExpiredTitle")} body={t("rewards.noExpiredBody")} />)}
      </div>

      {unlocked && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-bg/90 px-6 backdrop-blur" role="dialog" aria-modal>
          <div className="w-full max-w-sm rounded-[var(--radius-card)] border border-accent/40 bg-card p-8 text-center animate-pop">
            <div className="mx-auto grid size-20 place-items-center rounded-full bg-accent text-accent-ink"><PartyPopper className="size-10" /></div>
            <p className="mt-6 text-xs font-black uppercase tracking-[0.25em] text-accent">{t("rewards.unlocked")}</p>
            <p className="mt-2 font-display text-3xl font-black uppercase leading-none">{unlocked.title}</p>
            <div className="mt-8 space-y-3">
              <ButtonLink href={`/rewards/${unlocked.id}`} className="w-full" size="lg">{t("rewards.showQrCode")}</ButtonLink>
              <Button variant="ghost" className="w-full" onClick={() => { setUnlocked(null); setTab("Ready"); }}>{t("common.later")}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
