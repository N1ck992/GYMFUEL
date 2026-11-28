"use client";
import { useEffect, useMemo, useState } from "react";
import { LocateFixed, Search } from "lucide-react";
import { clsx } from "clsx";
import { VenueCard } from "./venue-card";
import { EmptyState, Input } from "@/components/ui";
import type { VenueWithPromos } from "@/lib/data";
import { VENUE_CATEGORIES, type VenueCategory } from "@/lib/types";
import { useI18n } from "@/i18n/client";

function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

type Pos = { lat: number; lng: number };

function useLocation(auto: boolean) {
  const [pos, setPos] = useState<Pos | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "denied" | "ok">("idle");
  const request = () => {
    if (!("geolocation" in navigator)) return setState("denied");
    setState("loading");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setState("ok"); },
      () => setState("denied"),
      { maximumAge: 300_000, timeout: 8000 },
    );
  };
  useEffect(() => {
    // Only auto-locate when permission was already granted — never prompt on page load.
    if (!auto || !navigator.permissions) return;
    navigator.permissions.query({ name: "geolocation" as PermissionName }).then((p) => { if (p.state === "granted") request(); }).catch(() => {});
  }, [auto]);
  return { pos, state, request };
}

/** Home: "Available near you" — sorted by distance when location is available, else newest first. */
export function NearbyVenues({ venues }: { venues: VenueWithPromos[] }) {
  const { t } = useI18n();
  const { pos, state, request } = useLocation(true);
  const sorted = useMemo(() => {
    if (!pos) return venues.map((v) => ({ v, d: null as number | null }));
    return venues
      .map((v) => ({ v, d: v.latitude != null && v.longitude != null ? distanceM(pos, { lat: v.latitude, lng: v.longitude }) : null }))
      .sort((a, b) => (a.d ?? Infinity) - (b.d ?? Infinity));
  }, [venues, pos]);

  return (
    <div>
      {state !== "ok" && (
        <button onClick={request} className="mb-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent">
          <LocateFixed className="size-4" />
          {state === "loading" ? t("loc.locating") : state === "denied" ? t("loc.offAll") : t("loc.use")}
        </button>
      )}
      <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 no-scrollbar">
        {sorted.slice(0, 8).map(({ v, d }) => (
          <div key={v.id} className="w-[78%] shrink-0 snap-start">
            <VenueCard venue={v} distance={d} compact />
          </div>
        ))}
      </div>
    </div>
  );
}

const CATS = VENUE_CATEGORIES;

/** Discover page: search + category + rewards + location filters. */
export function DiscoverList({ venues }: { venues: VenueWithPromos[] }) {
  const { t, category } = useI18n();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<VenueCategory | "all">("all");
  const [withRewards, setWithRewards] = useState(false);
  const [nearMe, setNearMe] = useState(false);
  const { pos, state, request } = useLocation(false);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let rows = venues
      .filter((v) => cat === "all" || v.category === cat)
      .filter((v) => !withRewards || v.rewardCount > 0)
      .filter((v) => !needle || `${v.name} ${v.address} ${v.city}`.toLowerCase().includes(needle))
      .map((v) => ({ v, d: pos && v.latitude != null && v.longitude != null ? distanceM(pos, { lat: v.latitude, lng: v.longitude }) : null }));
    if (nearMe && pos) rows = rows.sort((a, b) => (a.d ?? Infinity) - (b.d ?? Infinity));
    return rows;
  }, [venues, q, cat, withRewards, nearMe, pos]);

  const chip = (active: boolean) =>
    clsx("h-9 shrink-0 rounded-full border px-4 text-xs font-bold uppercase tracking-wider transition",
      active ? "border-accent bg-accent text-accent-ink" : "border-line-2 bg-card text-muted");

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("discover.search")} className="pl-12" aria-label={t("discover.search")} />
      </div>
      <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 no-scrollbar">
        <button className={chip(withRewards)} onClick={() => setWithRewards((s) => !s)}>{t("discover.withRewards")}</button>
        <button
          className={chip(nearMe && state === "ok")}
          onClick={() => { if (!pos) request(); setNearMe((s) => !s); }}
        >
          {state === "loading" ? t("loc.locating") : state === "denied" ? t("loc.off") : t("discover.nearMe")}
        </button>
        <span className="mx-1 w-px shrink-0 bg-line" />
        <button className={chip(cat === "all")} onClick={() => setCat("all")}>{t("common.all")}</button>
        {CATS.map((c) => (
          <button key={c} className={chip(cat === c)} onClick={() => setCat(c)}>{category(c)}</button>
        ))}
      </div>
      <div className="mt-5 space-y-4">
        {list.length === 0 ? (
          <EmptyState title={t("discover.emptyTitle")} body={t("discover.emptyBody")} />
        ) : (
          list.map(({ v, d }) => <VenueCard key={v.id} venue={v} distance={d} />)
        )}
      </div>
    </div>
  );
}
