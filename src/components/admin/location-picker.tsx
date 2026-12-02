"use client";
import { useEffect, useRef, useState } from "react";
import { Crosshair, Link2, MapPin, X } from "lucide-react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { resolveMapsLinkAction } from "@/app/actions/maps";
import { Button, Input, Label, Spinner } from "@/components/ui";
import { parseMapsLink } from "@/lib/maps";
import { useI18n } from "@/i18n/client";

const BAKU: [number, number] = [40.4093, 49.8671];

/** Tap-to-place venue location (OpenStreetMap/CARTO tiles), Google Maps link import, current location. */
export function LocationPicker({ lat, lng }: { lat: number | null; lng: number | null }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(lat != null && lng != null ? { lat, lng } : null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<"link" | "gps" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [approx, setApprox] = useState(false);
  const placeRef = useRef<(p: { lat: number; lng: number }, fly?: boolean) => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current || map.current) return;
      const icon = L.divIcon({
        className: "",
        html: '<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#C6FF45;transform:rotate(-45deg);border:3px solid #0B0D0F;box-shadow:0 6px 16px rgba(0,0,0,.5)"></div>',
        iconSize: [28, 28],
        iconAnchor: [14, 28],
      });
      const start = point ?? { lat: BAKU[0], lng: BAKU[1] };
      const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([start.lat, start.lng], point ? 16 : 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        className: "gf-dark-tiles",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      const place = (p: { lat: number; lng: number }, fly = false) => {
        const rounded = { lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) };
        setPoint(rounded);
        if (!marker.current) {
          marker.current = L.marker([rounded.lat, rounded.lng], { icon, draggable: true }).addTo(m);
          marker.current.on("dragend", () => {
            const ll = marker.current!.getLatLng();
            setPoint({ lat: Number(ll.lat.toFixed(6)), lng: Number(ll.lng.toFixed(6)) });
          });
        } else {
          marker.current.setLatLng([rounded.lat, rounded.lng]);
        }
        if (fly) m.flyTo([rounded.lat, rounded.lng], 17, { duration: 0.6 });
      };
      placeRef.current = place;
      if (point) place(point);
      m.on("click", (e) => place({ lat: e.latlng.lat, lng: e.latlng.lng }));
      map.current = m;
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // The map is created once; later point changes go through placeRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function useLink() {
    setError(null);
    setApprox(false);
    const local = parseMapsLink(link);
    if (local) return placeRef.current(local, true);
    setBusy("link");
    const resolved = await resolveMapsLinkAction(link).catch(() => null);
    setBusy(null);
    if (resolved) {
      placeRef.current(resolved, true);
      setApprox(!!resolved.approximate);
    } else setError(t("map.linkNotRecognised"));
  }

  function useGps() {
    setError(null);
    if (!("geolocation" in navigator)) return setError(t("map.gpsFailed"));
    setBusy("gps");
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(null); placeRef.current({ lat: p.coords.latitude, lng: p.coords.longitude }, true); },
      () => { setBusy(null); setError(t("map.gpsFailed")); },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  function clear() {
    marker.current?.remove();
    marker.current = null;
    setPoint(null);
  }

  return (
    <div className="space-y-2">
      <Label>{t("map.title")}</Label>
      <p className="-mt-1 text-xs text-muted">{t("map.hint")}</p>
      <div ref={box} className="h-72 w-full overflow-hidden rounded-2xl border border-line-2 bg-bg-2" />
      <input type="hidden" name="latitude" value={point?.lat ?? ""} />
      <input type="hidden" name="longitude" value={point?.lng ?? ""} />
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 text-muted">
          <MapPin className="size-3.5 text-accent" />
          {point ? `${point.lat}, ${point.lng}` : t("map.noPoint")}
        </span>
        {point && (
          <button type="button" onClick={clear} className="inline-flex items-center gap-1 text-muted hover:text-error">
            <X className="size-3.5" /> {t("map.clear")}
          </button>
        )}
      </div>
      <div className="flex gap-2">
        <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder={t("map.linkPlaceholder")} aria-label={t("map.linkPlaceholder")} />
        <Button type="button" variant="secondary" className="shrink-0" disabled={!link.trim() || busy === "link"} onClick={useLink}>
          {busy === "link" ? <Spinner className="size-4" /> : <Link2 className="size-4" />} {t("map.useLink")}
        </Button>
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={useGps} disabled={busy === "gps"}>
        {busy === "gps" ? <Spinner className="size-4" /> : <Crosshair className="size-4" />} {t("map.myLocation")}
      </Button>
      {error && <p className="text-xs text-error">{error}</p>}
      {approx && !error && <p className="text-xs text-warning">{t("map.approximate")}</p>}
    </div>
  );
}
