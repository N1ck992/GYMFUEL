"use client";
import { CheckCircle2, Download, ExternalLink, MoreVertical, PlusSquare, Share } from "lucide-react";
import { Button } from "@/components/ui";
import { QrImage } from "@/components/qr-image";
import { useI18n } from "@/i18n/client";
import { useInstall } from "./use-install";

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent font-display text-sm font-black text-accent-ink">{n}</span>
      <span className="pt-0.5 text-sm">{children}</span>
    </li>
  );
}

/** Step-by-step install help for the member app or the venue (bartender) app. */
export function InstallGuide({ app = "member" }: { app?: "member" | "venue" }) {
  const { t } = useI18n();
  const { ready, standalone, platform, inAppBrowser, canPrompt, prompt } = useInstall();
  const path = app === "venue" ? "/staff" : "/";

  if (!ready) return <div className="h-40" />;
  if (standalone) {
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-success">
        <CheckCircle2 className="size-5" /> {t("install.already")}
      </p>
    );
  }

  if (platform === "desktop") {
    const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    return (
      <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <QrImage value={url} className="w-40 shrink-0" label={t("install.qrLabel")} />
        <div className="space-y-3">
          <p className="text-sm">{t("install.desktop")}</p>
          {canPrompt && <Button onClick={() => void prompt()}><Download className="size-4" /> {t("install.desktopButton")}</Button>}
        </div>
      </div>
    );
  }

  if (inAppBrowser) {
    return (
      <ol className="space-y-3">
        <Step n={1}>{platform === "ios" ? t("install.inAppIos") : t("install.inAppAndroid")} <ExternalLink className="inline size-4 text-accent" /></Step>
        <Step n={2}>{t("install.thenFollow")}</Step>
      </ol>
    );
  }

  if (platform === "android" && canPrompt) {
    return (
      <div className="space-y-3">
        <Button size="lg" className="w-full" onClick={() => void prompt()}><Download className="size-5" /> {t("install.button")}</Button>
        <p className="text-center text-xs text-muted">{t("install.androidNote")}</p>
      </div>
    );
  }

  const venueNote = app === "venue" && <p className="mb-3 text-xs text-muted">{t("install.venueFirst")}</p>;
  return platform === "ios" ? (
    <ol className="space-y-3">
      {venueNote}
      <Step n={1}>{t("install.ios1")} <Share className="inline size-4 text-accent" /></Step>
      <Step n={2}>{t("install.ios2")} <PlusSquare className="inline size-4 text-accent" /></Step>
      <Step n={3}>{t("install.ios3")}</Step>
      <Step n={4}>{t("install.loginAfter")}</Step>
    </ol>
  ) : (
    <ol className="space-y-3">
      {venueNote}
      <Step n={1}>{t("install.android1")} <MoreVertical className="inline size-4 text-accent" /></Step>
      <Step n={2}>{t("install.android2")}</Step>
      <Step n={3}>{t("install.android3")}</Step>
      <Step n={4}>{t("install.loginAfter")}</Step>
    </ol>
  );
}
