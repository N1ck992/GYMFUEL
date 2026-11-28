"use client";
import { useActionState } from "react";
import { saveLevelAction, saveSettingsAction } from "@/app/actions/admin";
import type { FormState } from "@/lib/forms";
import { Alert, Button, Field, Input, Select, Spinner, Textarea } from "@/components/ui";
import type { MembershipLevel, PlatformSettings } from "@/lib/types";

export function SettingsForm({ settings: s }: { settings: PlatformSettings }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettingsAction, undefined);
  const fe = state?.fieldErrors ?? {};
  const num = (name: keyof PlatformSettings, label: string, hint?: string) => (
    <Field label={label} htmlFor={name} hint={hint} error={fe[name]}>
      <Input id={name} name={name} type="number" defaultValue={String(s[name])} required />
    </Field>
  );
  return (
    <form action={action} className="grid gap-4 md:grid-cols-3">
      <div className="md:col-span-3">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.message && <Alert tone="success">{state.message}</Alert>}
      </div>
      {num("checkin_points", "Points per check-in")}
      {num("new_venue_bonus_points", "First-visit bonus points", "Extra points the first time a user visits a venue")}
      {num("reward_qr_ttl_minutes", "Reward QR lifetime (min)", "Customer QR codes rotate after this")}
      <Field label="Check-in rule" htmlFor="checkin_rule">
        <Select id="checkin_rule" name="checkin_rule" defaultValue={s.checkin_rule}>
          <option value="rolling_window">Once per venue per N hours</option>
          <option value="calendar_day">Once per venue per calendar day</option>
        </Select>
      </Field>
      {num("checkin_cooldown_hours", "Cooldown (hours)", "Used by the rolling rule (default 24)")}
      <div />
      {num("daily_checkin_limit", "Daily limit (all venues)")}
      {num("weekly_checkin_limit", "Weekly limit (all venues)")}
      <div />
      <label className="flex items-center gap-3 self-end pb-3 text-sm font-semibold">
        <input type="checkbox" name="gps_enabled" defaultChecked={s.gps_enabled} className="size-5 accent-[#C6FF45]" /> GPS validation
      </label>
      {num("gps_radius_m", "GPS radius (m)", "Only for venues with coordinates")}
      <div />
      {num("referral_inviter_points", "Referral: inviter points")}
      {num("referral_invitee_points", "Referral: new user points")}
      <div className="md:col-span-3"><Button type="submit" size="lg" disabled={pending}>{pending ? <Spinner /> : "Save settings"}</Button></div>
    </form>
  );
}

export function LevelForm({ level: l }: { level: MembershipLevel }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveLevelAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="code" value={l.code} />
      <div className="flex items-center gap-3">
        <input type="color" name="color" defaultValue={l.color} className="size-10 rounded-lg border border-line-2 bg-transparent" aria-label="Badge color" />
        <Input name="name" defaultValue={l.name} aria-label="Level name" />
      </div>
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Unlocks at (lifetime pts)" htmlFor={`min_${l.code}`}><Input id={`min_${l.code}`} name="min_points" type="number" min={0} defaultValue={l.min_points} /></Field>
        <Field label="Points multiplier" htmlFor={`mult_${l.code}`}><Input id={`mult_${l.code}`} name="points_multiplier" type="number" step="0.05" min={0.5} max={5} defaultValue={l.points_multiplier} /></Field>
      </div>
      <Field label="Perks (one per line)" htmlFor={`perks_${l.code}`}><Textarea id={`perks_${l.code}`} name="perks" defaultValue={l.perks.join("\n")} /></Field>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>{pending ? <Spinner className="size-4" /> : `Save ${l.name}`}</Button>
    </form>
  );
}
