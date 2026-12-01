"use server";
import { requireRole } from "@/lib/auth";
import { parseMapsLink } from "@/lib/maps";

const SHORT_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "g.co"]);

/**
 * Resolves a short Google Maps share link (maps.app.goo.gl/…) to coordinates by following
 * its redirects. Only Google short-link hosts are fetched (no arbitrary URLs).
 */
export async function resolveMapsLinkAction(raw: string): Promise<{ lat: number; lng: number } | null> {
  await requireRole(["super_admin", "staff"], "/admin");
  const direct = parseMapsLink(raw);
  if (direct) return direct;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !SHORT_HOSTS.has(url.hostname)) return null;
  let current = url.toString();
  for (let i = 0; i < 5; i++) {
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(5000) });
    const next = res.headers.get("location");
    if (!next) break;
    const found = parseMapsLink(next);
    if (found) return found;
    const nextUrl = new URL(next, current);
    if (nextUrl.protocol !== "https:" || !(SHORT_HOSTS.has(nextUrl.hostname) || nextUrl.hostname.endsWith("google.com"))) break;
    current = nextUrl.toString();
  }
  return null;
}
