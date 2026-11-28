// Locale-independent helpers. Locale-aware formatting lives in src/i18n (createI18n).

export function initials(first?: string | null, last?: string | null) {
  return `${(first ?? "").charAt(0)}${(last ?? "").charAt(0)}`.toUpperCase() || "GF";
}

/** Only allow same-origin relative redirects. */
export function safeNext(next: string | null | undefined, fallback = "/home") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

/** Current time in ms (kept out of components so render stays pure). */
export const nowMs = () => Date.now();
