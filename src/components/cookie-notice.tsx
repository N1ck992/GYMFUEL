"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cookie } from "lucide-react";
import { useI18n } from "@/i18n/client";

const KEY = "gf_cookie_notice";
// Pages with a bottom tab bar: keep the notice above it.
const WITH_NAV = /^\/(home|shop|wallet|scan|venues|discover|profile|bonus|rewards|activity|invite|notifications|trainers|support|staff)(\/|$)/;

/** One-time notice: the site only uses strictly necessary cookies. */
export function CookieNotice() {
  const { t } = useI18n();
  const path = usePathname();
  const [show, setShow] = useState(false);
  useEffect(() => {
    let seen = false;
    try { seen = localStorage.getItem(KEY) === "1"; } catch { /* private mode */ }
    if (!seen) setShow(true); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);
  if (!show || path.startsWith("/admin")) return null;
  const dismiss = () => { try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ } setShow(false); };
  return (
    <div role="region" aria-label="Cookies"
      className={`fixed inset-x-0 z-[45] mx-auto max-w-md px-3 ${WITH_NAV.test(path) ? "bottom-[calc(env(safe-area-inset-bottom)+5.75rem)]" : "bottom-[max(env(safe-area-inset-bottom),0.75rem)]"}`}>
      <div className="flex items-center gap-3 rounded-2xl border border-line-2 bg-bg-2/95 p-3 shadow-2xl backdrop-blur-xl">
        <Cookie className="size-5 shrink-0 text-accent" />
        <p className="min-w-0 flex-1 text-xs leading-snug text-muted">
          {t("cookie.text")} <Link href="/privacy" className="text-text underline">{t("cookie.more")}</Link>
        </p>
        <button type="button" onClick={dismiss} className="shrink-0 rounded-xl bg-accent px-3 py-2 text-xs font-black uppercase text-accent-ink">{t("cookie.ok")}</button>
      </div>
    </div>
  );
}
