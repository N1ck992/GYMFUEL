"use client";
import { useActionState, useEffect, useState } from "react";
import { updateVenueInfoAction } from "@/app/actions/staff";
import type { FormState } from "@/lib/forms";
import { Alert, Button, Card, Field, Input, Spinner, Textarea } from "@/components/ui";
import type { Venue } from "@/lib/types";

export function VenueInfoForm({ venue }: { venue: Venue }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateVenueInfoAction, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      <Field label="Description" htmlFor="description"><Textarea id="description" name="description" defaultValue={venue.description} maxLength={2000} /></Field>
      <Field label="Opening hours" htmlFor="opening_hours"><Input id="opening_hours" name="opening_hours" defaultValue={venue.opening_hours} maxLength={200} /></Field>
      <Field label="Phone" htmlFor="phone"><Input id="phone" name="phone" defaultValue={venue.phone ?? ""} maxLength={30} /></Field>
      <Button type="submit" disabled={pending} className="w-full">{pending ? <Spinner /> : "Save venue info"}</Button>
    </form>
  );
}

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
      <Toggle label="Vibrate on scan" value={prefs.vibrate} onChange={(v) => update({ vibrate: v })} />
      <Toggle label="Sound on redemption" value={prefs.sound} onChange={(v) => update({ sound: v })} />
      <div className="flex items-center justify-between p-4 text-sm font-semibold">
        Browser notifications
        {notif === "granted" ? <span className="text-success">On</span> : notif === "denied" ? <span className="text-muted">Blocked</span> : (
          <Button size="sm" variant="secondary" onClick={async () => setNotif(await Notification.requestPermission())}>Enable</Button>
        )}
      </div>
    </Card>
  );
}
