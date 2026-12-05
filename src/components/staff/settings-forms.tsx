"use client";
import { useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";
import { useI18n } from "@/i18n/client";

const KEY = "gf_staff_prefs";

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between p-4 text-sm font-semibold">
      {label}
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[#C6FF45]" />
    </label>
  );
}
type Prefs = { vibrate: boolean; sound: boolean };

/** Per-device preferences — stored locally on the venue phone. */
export function ScannerPrefs() {
  const { t } = useI18n();
  const [prefs, setPrefs] = useState<Prefs>({ vibrate: true, sound: false });
  const [notif, setNotif] = useState<string>("default");
  useEffect(() => {
    // Browser-only storage: read after mount to avoid a hydration mismatch.
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setPrefs(JSON.parse(raw));
    } catch { /* storage unavailable */ }
    if ("Notification" in window) setNotif(Notification.permission);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  const update = (p: Partial<Prefs>) => {
    const next = { ...prefs, ...p };
    setPrefs(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  return (
    <Card className="divide-y divide-line">
      <Toggle label={t("staff.vibrate")} value={prefs.vibrate} onChange={(v) => update({ vibrate: v })} />
      <Toggle label={t("staff.sound")} value={prefs.sound} onChange={(v) => update({ sound: v })} />
      <div className="flex items-center justify-between p-4 text-sm font-semibold">
        {t("staff.browserNotif")}
        {notif === "granted" ? <span className="text-success">{t("common.on")}</span> : notif === "denied" ? <span className="text-muted">{t("common.blocked")}</span> : (
          <Button size="sm" variant="secondary" onClick={async () => setNotif(await Notification.requestPermission())}>{t("common.enable")}</Button>
        )}
      </div>
    </Card>
  );
}
