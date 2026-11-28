import type { RewardType, VenueCategory } from "./types";

export const CATEGORY_LABELS: Record<VenueCategory, string> = {
  fitness_club: "Fitness club",
  gym: "Gym",
  fitness_bar: "Fitness bar",
  supplement_store: "Supplement store",
  sports_recovery: "Sports recovery",
  wellness: "Wellness",
  other: "Other",
};

export const REWARD_TYPE_LABELS: Record<RewardType, string> = {
  free_product: "Free product",
  discount: "Discount",
  bonus_points: "Bonus points",
  special_offer: "Special offer",
  sample: "Product sample",
};

const ERRORS: Record<string, string> = {
  NOT_AUTHENTICATED: "Please log in to continue.",
  ACCOUNT_SUSPENDED: "Your account is suspended. Contact support.",
  RATE_LIMITED: "Too many attempts. Wait a minute and try again.",
  INVALID_QR: "This QR code is not valid or has been replaced.",
  VENUE_INACTIVE: "This venue is not accepting check-ins right now.",
  ALREADY_CHECKED_IN: "You've already checked in here recently.",
  DAILY_LIMIT: "Daily check-in limit reached. Come back tomorrow.",
  WEEKLY_LIMIT: "Weekly check-in limit reached.",
  LOCATION_REQUIRED: "Allow location access to check in at this venue.",
  TOO_FAR: "You need to be at the venue to check in.",
  REWARD_UNAVAILABLE: "This reward is not available right now.",
  OUT_OF_STOCK: "This reward is out of stock.",
  LEVEL_REQUIRED: "Your membership level is too low for this reward.",
  LIMIT_REACHED: "You've already claimed this reward.",
  INSUFFICIENT_POINTS: "Not enough points yet.",
  NOT_FOUND: "Not found.",
  REDEEMED: "This reward has already been redeemed.",
  EXPIRED: "This reward has expired.",
  QR_EXPIRED: "This QR code has timed out. Ask the customer to refresh it.",
  WRONG_VENUE: "This reward can't be redeemed at this venue.",
  INVALID: "Invalid reward code.",
  FORBIDDEN: "You don't have permission to do that.",
  USER_NOT_FOUND: "No account with that email.",
  CANNOT_CHANGE_SELF: "You can't change your own account here.",
  UNAVAILABLE: "This reward is no longer available.",
};

export function errorMessage(code: string | undefined | null) {
  return (code && ERRORS[code]) || "Something went wrong. Please try again.";
}

const TZ = "Asia/Baku";

export function formatDate(value: string | Date, opts: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ, ...opts }).format(
    new Date(value),
  );
}

export function formatDateTime(value: string | Date) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ,
  }).format(new Date(value));
}

export function formatTime(value: string | Date) {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(value));
}

export function timeLeft(value: string | Date) {
  const ms = new Date(value).getTime() - Date.now();
  if (ms <= 0) return "Expired";
  const h = Math.floor(ms / 3_600_000);
  if (h >= 48) return `${Math.floor(h / 24)} days left`;
  if (h >= 1) return `${h}h left`;
  return `${Math.max(1, Math.floor(ms / 60_000))} min left`;
}

export function formatNumber(n: number) {
  return new Intl.NumberFormat("en-US").format(n);
}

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
