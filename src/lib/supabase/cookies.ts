import type { CookieOptions } from "@supabase/ssr";

export const REMEMBER_COOKIE = "gf_remember";

/** When the user un-ticks "Remember me", auth cookies become browser-session cookies. */
export function applyRememberPolicy(options: CookieOptions, remember: boolean): CookieOptions {
  if (remember) return options;
  const { maxAge, expires, ...rest } = options;
  // A deletion (maxAge 0 / past expiry) must still go through.
  if (maxAge === 0 || (expires && new Date(expires).getTime() < Date.now())) return options;
  return rest;
}

/** Referral code from an invite link, kept until the visitor registers. */
export const REF_COOKIE = "gf_ref";
