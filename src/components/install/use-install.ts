"use client";
import { useCallback, useEffect, useState } from "react";

export type Platform = "ios" | "android" | "desktop";
export type InstallState = {
  ready: boolean;          // detection done (avoid hydration flicker)
  standalone: boolean;     // already running as the installed app
  platform: Platform;
  inAppBrowser: boolean;   // WhatsApp / Instagram / Facebook / Telegram webviews can't install
  canPrompt: boolean;      // Chrome/Edge native install prompt available
  prompt: () => Promise<boolean>;
};

function detect() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const standalone = window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const inAppBrowser = /FBAN|FBAV|Instagram|Line\/|WhatsApp|Telegram|TikTok|; wv\)/i.test(ua);
  return { standalone, platform: (ios ? "ios" : android ? "android" : "desktop") as Platform, inAppBrowser };
}

export function useInstall(): InstallState {
  const [state, setState] = useState({ ready: false, standalone: false, platform: "desktop" as Platform, inAppBrowser: false, canPrompt: false });
  useEffect(() => {
    const update = () => setState({ ready: true, ...detect(), canPrompt: !!window.__gfInstall });
    const timer = setTimeout(update, 0);
    window.addEventListener("gf-install-ready", update);
    return () => { clearTimeout(timer); window.removeEventListener("gf-install-ready", update); };
  }, []);
  const prompt = useCallback(async () => {
    const e = window.__gfInstall;
    if (!e) return false;
    await e.prompt();
    const { outcome } = await e.userChoice;
    window.__gfInstall = null;
    setState((s) => ({ ...s, canPrompt: false }));
    return outcome === "accepted";
  }, []);
  return { ...state, prompt };
}
