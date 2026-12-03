"use client";
import { useEffect } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global { interface Window { __gfInstall?: InstallEvent | null } }

export function PwaRegister() {
  useEffect(() => {
    // Keep Chrome's install prompt so the "Install" buttons can show it later.
    const onPrompt = (e: Event) => {
      e.preventDefault();
      window.__gfInstall = e as InstallEvent;
      window.dispatchEvent(new Event("gf-install-ready"));
    };
    const onInstalled = () => {
      window.__gfInstall = null;
      window.dispatchEvent(new Event("gf-install-ready"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}
