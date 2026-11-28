import type { Locale } from "../config";
import { en, type Messages } from "./en";
import { ru } from "./ru";
import { az } from "./az";

const ALL: Record<Locale, Messages> = { en, ru, az };

export function getMessages(locale: Locale): Messages {
  return ALL[locale];
}
