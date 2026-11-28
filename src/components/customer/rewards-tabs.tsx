"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Gift, PartyPopper, QrCode } from "lucide-react";
import { clsx } from "clsx";
import { RewardCard, type RewardDisplayStatus } from "./reward-card";
import { Alert, Button, ButtonLink, EmptyState, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { errorMessage, formatDate, timeLeft } from "@/lib/format";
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

export function RewardsTabs({ owned, catalog }: { owned: OwnedItem[]; catalog: CatalogItem[] }) {
  const router = useRouter();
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
    if (!res?.ok) return setError(errorMessage(res?.code));
    setUnlocked({ id: res.user_reward_id!, title: item.title });
    router.refresh();
  }

  return (
    <div>
      <div className="-mx-5 mb-5 flex gap-2 overflow-x-auto px-5 no-scrollbar" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={clsx("h-10 shrink-0 rounded-full border px-4 text-xs font-bold uppercase tracking-wider transition",
              tab === t ? "border-accent bg-accent text-accent-ink" : "border-line-2 bg-card text-muted")}>
            {t} <span className="ml-1 opacity-70">{counts[t]}</span>
          </button>
        ))}
      </div>

      {error && <div className="mb-4"><Alert>{error}</Alert></div>}

      <div className="space-y-3">
        {tab === "Ready" && (ready.length ? ready.map((o) => (
          <Link key={o.id} href={`/rewards/${o.id}`} className="block active:scale-[0.99]">
            <RewardCard title={o.title} description={o.description} type={o.type} status={o.status} imageUrl={o.imageUrl}
              meta={<>{o.venueName} · <span className="font-semibold text-warning">{timeLeft(o.expiresAt)}</span></>}
              footer={<span className="flex items-center justify-between font-display text-sm font-black uppercase text-accent"><span className="flex items-center gap-2"><QrCode className="size-4" />Show QR to redeem</span><ChevronRight className="size-4" /></span>} />
          </Link>
        )) : (
          <EmptyState icon={<Gift className="size-7" />} title="Your rewards are waiting"
            body="Check in at a partner venue or spend your points to unlock your first reward."
            action={<ButtonLink href="/scan">Scan QR code</ButtonLink>} />
        ))}

        {tab === "Unlock" && (catalog.length ? catalog.map((c) => (
          <RewardCard key={c.id} title={c.title} description={c.description} type={c.type} status={c.status} imageUrl={c.imageUrl}
            meta={<>{c.hint}{c.expiresInfo && <> · Ends {formatDate(c.expiresInfo)}</>}</>}
            footer={c.pointsCost > 0 && (
              <Button className="w-full" size="md" disabled={!c.claimable || busy === c.id} onClick={() => claim(c)}
                variant={c.claimable ? "primary" : "secondary"}>
                {busy === c.id ? <Spinner /> : `Unlock for ${c.pointsCost} pts`}
              </Button>
            )} />
        )) : <EmptyState title="Nothing to unlock" body="New rewards and campaigns land here. Keep checking in." />)}

        {tab === "Redeemed" && (redeemed.length ? redeemed.map((o) => (
          <Link key={o.id} href={`/rewards/${o.id}`} className="block">
            <RewardCard title={o.title} type={o.type} status={o.status} imageUrl={o.imageUrl}
              meta={<>Redeemed {o.redeemedAt ? formatDate(o.redeemedAt) : ""} · {o.venueName}</>} />
          </Link>
        )) : <EmptyState title="No redeemed rewards yet" body="Rewards you redeem at the counter appear here." />)}

        {tab === "Expired" && (expired.length ? expired.map((o) => (
          <RewardCard key={o.id} title={o.title} type={o.type} status={o.status} imageUrl={o.imageUrl}
            meta={<>Expired {formatDate(o.expiresAt)}</>} />
        )) : <EmptyState title="Nothing expired" body="Nice — you're using your rewards in time." />)}
      </div>

      {unlocked && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-bg/90 px-6 backdrop-blur" role="dialog" aria-modal>
          <div className="w-full max-w-sm rounded-[var(--radius-card)] border border-accent/40 bg-card p-8 text-center animate-pop">
            <div className="mx-auto grid size-20 place-items-center rounded-full bg-accent text-accent-ink"><PartyPopper className="size-10" /></div>
            <p className="mt-6 text-xs font-black uppercase tracking-[0.25em] text-accent">Reward unlocked</p>
            <p className="mt-2 font-display text-3xl font-black uppercase leading-none">{unlocked.title}</p>
            <div className="mt-8 space-y-3">
              <ButtonLink href={`/rewards/${unlocked.id}`} className="w-full" size="lg">Show QR code</ButtonLink>
              <Button variant="ghost" className="w-full" onClick={() => { setUnlocked(null); setTab("Ready"); }}>Later</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
