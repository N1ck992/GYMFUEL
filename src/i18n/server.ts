import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, isLocale, matchLocale, type Locale } from "./config";
import { createI18n } from "./translate";
import { getMessages } from "./messages";

export const getLocale = cache(async (): Promise<Locale> => {
  const store = await cookies();
  const fromCookie = store.get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  return matchLocale((await headers()).get("accept-language"));
});

/** Translator + locale-aware formatters for Server Components and Server Actions. */
export const getI18n = cache(async () => {
  const locale = await getLocale();
  return createI18n(locale, getMessages(locale));
});
