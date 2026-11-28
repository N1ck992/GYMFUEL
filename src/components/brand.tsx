import { clsx } from "clsx";
import { CATEGORY_LABELS } from "@/lib/format";
import type { VenueCategory } from "@/lib/types";
import { Dumbbell, CupSoda, Pill, HeartPulse, Sparkles, Building2, MapPin } from "lucide-react";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={clsx("shrink-0", className)} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#C6FF45" />
      <path d="M27.5 7 13 27h9.5L19 41l15.5-21H25l2.5-13Z" fill="#0B0D0F" />
    </svg>
  );
}

export function Logo({ className, size = "md" }: { className?: string; size?: "sm" | "md" | "lg" }) {
  const s = { sm: "text-base", md: "text-xl", lg: "text-4xl" }[size];
  const m = { sm: "size-7", md: "size-9", lg: "size-14" }[size];
  return (
    <span className={clsx("inline-flex items-center gap-2.5", className)}>
      <LogoMark className={m} />
      <span className={clsx("font-display font-black uppercase leading-none tracking-tight", s)}>
        GYMFUEL <span className="text-accent">CLUB</span>
      </span>
    </span>
  );
}

export const CATEGORY_ICONS: Record<VenueCategory, typeof Dumbbell> = {
  gym: Dumbbell,
  fitness_club: Building2,
  fitness_bar: CupSoda,
  supplement_store: Pill,
  sports_recovery: HeartPulse,
  wellness: Sparkles,
  other: MapPin,
};

/** Venue cover with a branded fallback when no photo was uploaded. */
export function VenueCover({ url, category, name, className }: {
  url: string | null; category: VenueCategory; name: string; className?: string;
}) {
  const Icon = CATEGORY_ICONS[category] ?? MapPin;
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={name} className={clsx("object-cover", className)} />;
  }
  return (
    <div
      className={clsx("relative overflow-hidden bg-bg-2", className)}
      role="img"
      aria-label={`${name} — ${CATEGORY_LABELS[category]}`}
      style={{
        backgroundImage:
          "radial-gradient(120% 90% at 100% 0%, rgb(198 255 69 / 0.18), transparent 60%), repeating-linear-gradient(135deg, rgb(255 255 255 / 0.035) 0 2px, transparent 2px 14px)",
      }}
    >
      <Icon className="absolute -bottom-4 -right-3 size-28 text-accent/25" strokeWidth={1.25} />
      <span className="absolute left-4 top-4 font-display text-[10px] font-black uppercase tracking-[0.25em] text-accent/80">
        {CATEGORY_LABELS[category]}
      </span>
    </div>
  );
}

export function VenueLogo({ url, category, className }: { url: string | null; category: VenueCategory; className?: string }) {
  const Icon = CATEGORY_ICONS[category] ?? MapPin;
  return (
    <div className={clsx("grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line-2 bg-card-2", className)}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <Icon className="size-1/2 text-accent" />
      )}
    </div>
  );
}

export function Avatar({ url, first, last, className }: { url?: string | null; first?: string; last?: string; className?: string }) {
  return (
    <div className={clsx("grid shrink-0 place-items-center overflow-hidden rounded-full bg-card-2 font-display font-black text-accent ring-2 ring-line-2", className)}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <span>{`${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase() || "GF"}</span>
      )}
    </div>
  );
}

export function LevelBadge({ name, color, size = "md" }: { name: string; color: string; size?: "sm" | "md" }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border font-display font-black uppercase tracking-widest",
        size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-xs",
      )}
      style={{ color, borderColor: `${color}55`, background: `${color}14` }}
    >
      <svg viewBox="0 0 12 12" className={size === "sm" ? "size-2.5" : "size-3"} aria-hidden>
        <path d="M6 0 7.6 4.1 12 4.4 8.6 7.2 9.7 11.5 6 9.1 2.3 11.5 3.4 7.2 0 4.4 4.4 4.1Z" fill="currentColor" />
      </svg>
      {name}
    </span>
  );
}
