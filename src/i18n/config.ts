export const LOCALES = ["ru", "az", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "az";
export const LOCALE_COOKIE = "gf_lang";

export const LOCALE_NAMES: Record<Locale, string> = {
  ru: "Русский",
  az: "Azərbaycanca",
  en: "English",
};

/** BCP-47 tags for Intl date/number formatting. */
export const INTL_LOCALE: Record<Locale, string> = {
  ru: "ru-RU",
  az: "az-Latn-AZ",
  en: "en-GB",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Picks the best supported locale from an Accept-Language header. */
export function matchLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const prefs = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { lang: tag.toLowerCase().split("-")[0], q: q ? Number(q) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  for (const { lang } of prefs) if (isLocale(lang)) return lang;
  return DEFAULT_LOCALE;
}
