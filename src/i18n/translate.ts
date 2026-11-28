import type { Locale } from "./config";
import type { MessageKey, Messages } from "./messages/en";
import type { RewardType, VenueCategory } from "@/lib/types";

export type { MessageKey, Messages };
export type Vars = Record<string, string | number>;

const TZ = "Asia/Baku";

// Numeric parts only — supported by every Intl implementation.
const PARTS_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

const NAMES: Record<Locale, { months: string[]; weekdays: string[]; group: string; decimal: string }> = {
  en: {
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    weekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    group: ",", decimal: ".",
  },
  ru: {
    months: ["янв.", "февр.", "мар.", "апр.", "мая", "июн.", "июл.", "авг.", "сент.", "окт.", "нояб.", "дек."],
    weekdays: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"],
    group: "\u00a0", decimal: ",",
  },
  az: {
    months: ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avq", "sen", "okt", "noy", "dek"],
    weekdays: ["B.", "B.e.", "Ç.a.", "Ç.", "C.a.", "C.", "Ş."],
    group: ".", decimal: ",",
  },
};

export function createI18n(locale: Locale, messages: Messages) {
  // Plural form index — ru: one|few|many, en: one|other, az: one form (no plural after numerals).
  const formIndex = (n: number) => {
    if (locale === "ru") {
      if (!Number.isInteger(n)) return 1;
      const m10 = n % 10, m100 = n % 100;
      if (m10 === 1 && m100 !== 11) return 0;
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 1;
      return 2;
    }
    if (locale === "en") return n === 1 ? 0 : 1;
    return 0;
  };

  /** Interpolates {name} and plural forms {name:one|few|many}. */
  const t = (key: MessageKey, vars?: Vars) => {
    let text = messages[key] ?? key;
    if (vars) {
      text = text.replace(/\{(\w+):([^}]+)\}/g, (_, name: string, forms: string) => {
        const list = forms.split("|");
        const n = Number(String(vars[name] ?? "").replace(/[^\d.-]/g, ""));
        return list[Math.min(formIndex(Number.isFinite(n) ? Math.abs(n) : 0), list.length - 1)];
      });
      for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
    }
    return text;
  };

  // Dates are composed from our own month/weekday names so server and every browser render
  // identical text (some browsers ship without Azerbaijani calendar data).
  const parts = (v: string | Date) => {
    const p = Object.fromEntries(
      PARTS_FMT.formatToParts(new Date(v)).filter((x) => x.type !== "literal").map((x) => [x.type, x.value]),
    ) as Record<string, string>;
    const y = Number(p.year), m = Number(p.month), d = Number(p.day);
    return { y, m, d, hh: p.hour === "24" ? "00" : p.hour, mm: p.minute, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
  };
  const names = NAMES[locale];
  const dayMonth = (d: number, m: number) => `${d} ${names.months[m - 1]}`;

  return {
    locale,
    t,
    /** "28 Nov 2026"; opts.year=false drops the year, opts.weekday=true prefixes the weekday. */
    date: (v: string | Date, opts: { year?: boolean; weekday?: boolean } = {}) => {
      const x = parts(v);
      const base = opts.year === false ? dayMonth(x.d, x.m) : `${dayMonth(x.d, x.m)} ${x.y}`;
      return opts.weekday ? `${names.weekdays[x.wd]}, ${base}` : base;
    },
    /** "28 Nov, 14:05" */
    dateTime: (v: string | Date) => {
      const x = parts(v);
      return `${dayMonth(x.d, x.m)}, ${x.hh}:${x.mm}`;
    },
    time: (v: string | Date) => {
      const x = parts(v);
      return `${x.hh}:${x.mm}`;
    },
    weekday: (v: string | Date) => names.weekdays[parts(v).wd],
    number: (n: number) => {
      const [int, frac] = Math.abs(n).toString().split(".");
      const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, names.group);
      return `${n < 0 ? "-" : ""}${grouped}${frac ? names.decimal + frac : ""}`;
    },
    timeLeft: (v: string | Date) => {
      const ms = new Date(v).getTime() - Date.now();
      if (ms <= 0) return t("time.expired");
      const h = Math.floor(ms / 3_600_000);
      if (h >= 48) return t("time.daysLeft", { n: Math.floor(h / 24) });
      if (h >= 1) return t("time.hoursLeft", { n: h });
      return t("time.minutesLeft", { n: Math.max(1, Math.floor(ms / 60_000)) });
    },
    category: (c: VenueCategory) => t(`category.${c}` as MessageKey),
    rewardType: (r: RewardType) => t(`rewardType.${r}` as MessageKey),
    error: (code: string | null | undefined) => {
      const key = `error.${code}` as MessageKey;
      return code && key in messages ? t(key) : t("error.generic");
    },
  };
}

export type I18n = ReturnType<typeof createI18n>;
