"use client";
import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { LogoMark } from "@/components/brand";
import { useI18n } from "@/i18n/client";
import { InstallGuide } from "./install-guide";
import { useInstall } from "./use-install";

const KEY = "gf_install_dismissed";
const DAYS = 7;

/** Slim "install the app" bar for people using the site in a browser tab. */
export function InstallBanner({ app = "member" }: { app?: "member" | "venue" }) {
  const { t } = useI18n();
  const { ready, standalone, platform, canPrompt, prompt } = useInstall();
  const [dismissed, setDismissed] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const at = Number(localStorage.getItem(`${KEY}_${app}`) ?? 0);
        setDismissed(Date.now() - at < DAYS * 864e5);
      } catch { setDismissed(false); }
    }, 0);
    return () => clearTimeout(timer);
  }, [app]);

  if (!ready || standalone || dismissed || platform === "desktop") return null;

  const dismiss = () => {
    try { localStorage.setItem(`${KEY}_${app}`, String(Date.now())); } catch { /* private mode */ }
    setDismissed(true);
    setOpen(false);
  };

  return (
    <>
      <div className="mx-5 mb-3 flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-3">
        <LogoMark className="size-9" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-tight">{app === "venue" ? t("install.bannerVenue") : t("install.bannerTitle")}</p>
          <p className="text-xs text-muted">{t("install.bannerBody")}</p>
        </div>
        <button type="button" onClick={() => (canPrompt ? void prompt() : setOpen(true))}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-3 py-2 text-xs font-black uppercase text-accent-ink">
          <Download className="size-3.5" /> {t("install.short")}
        </button>
        <button type="button" onClick={dismiss} aria-label={t("install.later")} className="grid size-8 shrink-0 place-items-center rounded-full text-muted">
          <X className="size-4" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm" role="dialog" aria-modal aria-label={t("install.title")} onClick={() => setOpen(false)}>
          <div className="mx-auto w-full max-w-md rounded-t-3xl border border-line bg-bg-2 p-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] animate-rise" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <p className="font-display text-xl font-black uppercase">{t("install.title")}</p>
              <button type="button" onClick={() => setOpen(false)} aria-label={t("common.close")} className="grid size-9 place-items-center rounded-full border border-line"><X className="size-4" /></button>
            </div>
            <InstallGuide app={app} />
            <button type="button" onClick={dismiss} className="mt-5 w-full text-center text-xs font-bold uppercase tracking-wider text-muted">{t("install.later")}</button>
          </div>
        </div>
      )}
    </>
  );
}
