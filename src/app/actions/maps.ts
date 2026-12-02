"use server";
import { requireRole } from "@/lib/auth";
import { parseMapsLink } from "@/lib/maps";

const SHORT_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "g.co"]);

/**
 * Resolves a short Google Maps share link (maps.app.goo.gl/…) to coordinates by following
 * its redirects. Only Google short-link hosts are fetched (no arbitrary URLs).
 */
type Resolved = { lat: number; lng: number; approximate?: boolean };

/** "/maps/place/Gazelli+House+Baku,+93+Nizami+St,+Baku+1000/data=…" → "Gazelli House Baku, 93 Nizami St, Baku 1000" */
function placeText(url: string) {
  const m = url.match(/\/maps\/place\/([^/?]+)/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, " ")).trim().slice(0, 200) || null;
  } catch {
    return null;
  }
}

/**
 * Some share links carry only the place name and address, no coordinates. Look the
 * address up on OpenStreetMap (Nominatim), dropping leading parts (business name)
 * until something matches. Accurate to roughly a building; the admin can drag the pin.
 */
async function geocodePlace(text: string): Promise<Resolved | null> {
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  for (let i = 0; i < Math.min(parts.length, 3); i++) {
    const q = parts.slice(i).join(", ");
    if (q.length < 4) break;
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "venue-location-lookup/1.0", "Accept-Language": "en" },
      signal: AbortSignal.timeout(6000),
    }).catch(() => null);
    if (!res?.ok) continue;
    const data = (await res.json().catch(() => [])) as { lat: string; lon: string }[];
    const hit = data[0];
    const lat = Number(hit?.lat), lng = Number(hit?.lon);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng, approximate: true };
  }
  return null;
}

export async function resolveMapsLinkAction(raw: string): Promise<Resolved | null> {
  await requireRole(["super_admin", "staff"], "/admin");
  const direct = parseMapsLink(raw);
  if (direct) return direct;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol === "https:" && /(^|\.)google\.[a-z.]+$/.test(url.hostname)) {
    const text = placeText(url.pathname);
    return text ? geocodePlace(text) : null;
  }
  if (url.protocol !== "https:" || !SHORT_HOSTS.has(url.hostname)) return null;
  let current = url.toString();
  let place: string | null = null;
  for (let i = 0; i < 5; i++) {
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(5000) });
    const next = res.headers.get("location");
    if (!next) break;
    const found = parseMapsLink(next);
    if (found) return found;
    place = placeText(next) ?? place;
    const nextUrl = new URL(next, current);
    if (nextUrl.protocol !== "https:" || !(SHORT_HOSTS.has(nextUrl.hostname) || nextUrl.hostname.endsWith("google.com"))) break;
    current = nextUrl.toString();
  }
  return place ? geocodePlace(place) : null;
}
