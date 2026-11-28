"use client";
import { Gift, Lock, Percent, Sparkles, Zap, FlaskConical } from "lucide-react";
import { clsx } from "clsx";
import type { RewardType } from "@/lib/types";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";

export type RewardDisplayStatus = "AVAILABLE" | "LOCKED" | "READY TO REDEEM" | "REDEEMED" | "EXPIRED";

const ICONS: Record<RewardType, typeof Gift> = {
  free_product: Gift,
  discount: Percent,
  bonus_points: Zap,
  special_offer: Sparkles,
  sample: FlaskConical,
};

const STATUS_LABEL: Record<RewardDisplayStatus, MessageKey> = {
  AVAILABLE: "rstatus.available",
  "READY TO REDEEM": "rstatus.ready",
  LOCKED: "rstatus.locked",
  REDEEMED: "rstatus.redeemed",
  EXPIRED: "rstatus.expired",
};

const STATUS_STYLE: Record<RewardDisplayStatus, string> = {
  AVAILABLE: "bg-accent text-accent-ink",
  "READY TO REDEEM": "bg-success text-accent-ink",
  LOCKED: "bg-card-2 text-muted border border-line-2",
  REDEEMED: "bg-card-2 text-text border border-line-2",
  EXPIRED: "bg-error/15 text-error border border-error/30",
};

export function RewardCard({
  title, description, type, status, meta, imageUrl, footer,
}: {
  title: string; description?: string; type: RewardType; status: RewardDisplayStatus;
  meta?: React.ReactNode; imageUrl?: string | null; footer?: React.ReactNode;
}) {
  const { t } = useI18n();
  const Icon = status === "LOCKED" ? Lock : ICONS[type] ?? Gift;
  const live = status === "READY TO REDEEM" || status === "AVAILABLE";
  return (
    <div className={clsx(
      "relative overflow-hidden rounded-[var(--radius-card)] border p-5 transition",
      live ? "border-accent/35 bg-[#12160d]" : "border-line bg-card",
      (status === "REDEEMED" || status === "EXPIRED") && "opacity-75",
    )}>
      {live && <div aria-hidden className="absolute -right-12 -top-12 size-40 rounded-full bg-accent/15 blur-2xl" />}
      <div className="relative flex gap-4">
        <div className={clsx("grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl", live ? "bg-accent text-accent-ink" : "bg-card-2 text-muted")}>
          {imageUrl && status !== "LOCKED" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <Icon className="size-7" strokeWidth={2.2} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <span className={clsx("inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider", STATUS_STYLE[status])}>{t(STATUS_LABEL[status])}</span>
          <p className="mt-2 font-display text-lg font-black uppercase leading-tight">{title}</p>
          {description && <p className="mt-1 line-clamp-2 text-sm text-muted">{description}</p>}
          {meta && <div className="mt-2 text-xs text-muted">{meta}</div>}
        </div>
      </div>
      {footer && <div className="relative mt-4">{footer}</div>}
    </div>
  );
}
