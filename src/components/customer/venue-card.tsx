"use client";
import Link from "next/link";
import { Gift, MapPin, Megaphone } from "lucide-react";
import { VenueCover, VenueLogo } from "@/components/brand";
import { RatingPill } from "@/components/reviews/stars";
import { useI18n } from "@/i18n/client";
import type { VenueWithPromos } from "@/lib/data";

export function VenueCard({ venue, distance, compact }: { venue: VenueWithPromos; distance?: number | null; compact?: boolean }) {
  const { t, category } = useI18n();
  return (
    <Link href={`/venues/${venue.id}`} className="group block overflow-hidden rounded-[var(--radius-card)] border border-line bg-card transition hover:border-line-2 active:scale-[0.99]">
      <div className="relative">
        <VenueCover url={venue.cover_url} category={venue.category} name={venue.name} label={category(venue.category)} className={compact ? "h-28 w-full" : "h-36 w-full"} />
        {venue.rewardCount > 0 && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-black uppercase text-accent-ink">
            <Gift className="size-3.5" /> {t("venue.rewardsCount", { n: venue.rewardCount })}
          </span>
        )}
      </div>
      <div className="flex gap-3 p-4">
        <VenueLogo url={venue.logo_url} category={venue.category} className="-mt-9 size-12 ring-4 ring-card" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-black uppercase leading-tight">{venue.name}</p>
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">{category(venue.category)}</p>
            <RatingPill avg={venue.rating_avg} count={venue.rating_count} label={t("reviews.ratingLabel", { avg: Number(venue.rating_avg).toFixed(1), n: venue.rating_count })} />
          </div>
          <p className="mt-1.5 flex items-center gap-1 truncate text-sm text-muted">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{venue.address}{venue.city ? `, ${venue.city}` : ""}</span>
            {distance != null && (
              <span className="ml-auto shrink-0 font-semibold text-text">
                {distance < 1000 ? t("unit.m", { n: Math.round(distance) }) : t("unit.km", { n: (distance / 1000).toFixed(1) })}
              </span>
            )}
          </p>
          {venue.campaignCount > 0 && (
            <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-warning">
              <Megaphone className="size-3.5" /> {t("venue.promosCount", { n: venue.campaignCount })}
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
