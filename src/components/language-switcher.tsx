"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { clsx } from "clsx";
import { LOCALES, LOCALE_COOKIE, LOCALE_NAMES, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";

// 8-pointed star for the Azerbaijani flag.
const AZ_STAR = Array.from({ length: 16 }, (_, i) => {
  const r = i % 2 === 0 ? 1.55 : 0.66;
  const a = (Math.PI / 8) * i - Math.PI / 2;
  return `${(17.7 + r * Math.cos(a)).toFixed(2)},${(10 + r * Math.sin(a)).toFixed(2)}`;
}).join(" ");

export function Flag({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <span className={clsx("inline-block overflow-hidden rounded-[3px] ring-1 ring-black/20", className)} aria-hidden>
      {locale === "ru" && (
        <svg viewBox="0 0 30 20" className="block size-full" preserveAspectRatio="none">
          <rect width="30" height="20" fill="#fff" />
          <rect y="6.67" width="30" height="6.67" fill="#0039A6" />
          <rect y="13.33" width="30" height="6.67" fill="#D52B1E" />
        </svg>
      )}
      {locale === "az" && (
        <svg viewBox="0 0 30 20" className="block size-full" preserveAspectRatio="none">
          <rect width="30" height="20" fill="#EF3340" />
          <rect width="30" height="6.67" fill="#00B5E2" />
          <rect y="13.33" width="30" height="6.67" fill="#509E2F" />
          <circle cx="14.4" cy="10" r="2.9" fill="#fff" />
          <circle cx="15.2" cy="10" r="2.35" fill="#EF3340" />
          <polygon points={AZ_STAR} fill="#fff" />
        </svg>
      )}
      {locale === "en" && (
        <svg viewBox="0 0 60 40" className="block size-full" preserveAspectRatio="none">
          <rect width="60" height="40" fill="#012169" />
          <path d="M0,0 60,40 M60,0 0,40" stroke="#fff" strokeWidth="8" />
          <path d="M0,0 60,40 M60,0 0,40" stroke="#C8102E" strokeWidth="3" />
          <path d="M30,0 V40 M0,20 H60" stroke="#fff" strokeWidth="12" />
          <path d="M30,0 V40 M0,20 H60" stroke="#C8102E" strokeWidth="7" />
        </svg>
      )}
    </span>
  );
}

function persistLocale(next: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = next;
}

/** Small flag button that opens a 3-language menu. The choice is stored in a cookie. */
export function LanguageSwitcher({ align = "right", className }: { align?: "left" | "right"; className?: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function choose(next: Locale) {
    setOpen(false);
    if (next === locale) return;
    persistLocale(next);
    startTransition(() => router.refresh());
  }

  return (
    <div ref={ref} className={clsx("relative z-50", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("lang.switch")}
        className={clsx("grid size-11 place-items-center rounded-full border border-line bg-card transition active:scale-95", pending && "opacity-60")}
      >
        <Flag locale={locale} className="h-[14px] w-[21px]" />
      </button>
      {open && (
        <div
          role="menu"
          className={clsx(
            "absolute top-full z-50 mt-2 w-52 overflow-hidden rounded-2xl border border-line-2 bg-bg-2 p-1 shadow-2xl animate-rise",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {LOCALES.map((l) => (
            <button
              key={l}
              role="menuitemradio"
              aria-checked={l === locale}
              onClick={() => choose(l)}
              className={clsx("flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition",
                l === locale ? "bg-card text-text" : "text-muted hover:bg-card hover:text-text")}
            >
              <Flag locale={l} className="h-4 w-6" />
              <span className="flex-1">{LOCALE_NAMES[l]}</span>
              {l === locale && <Check className="size-4 text-accent" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
