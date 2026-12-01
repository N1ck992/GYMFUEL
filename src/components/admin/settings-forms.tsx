"use client";
import { useActionState } from "react";
import { saveLevelAction, saveSettingsAction } from "@/app/actions/admin";
import { saveCommerceSettingsAction } from "@/app/actions/admin-commerce";
import type { FormState } from "@/lib/forms";
import { Alert, Button, Field, Input, Select, Spinner, Textarea } from "@/components/ui";
import type { MembershipLevel, PlatformSettings } from "@/lib/types";
import { useI18n } from "@/i18n/client";

export function SettingsForm({ settings: s }: { settings: PlatformSettings }) {
  const { t } = useI18n();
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
      {num("checkin_points", t("set.checkinPoints"))}
      {num("new_venue_bonus_points", t("set.firstVisit"), t("set.firstVisitHint"))}
      {num("reward_qr_ttl_minutes", t("set.qrTtl"), t("set.qrTtlHint"))}
      <Field label={t("set.rule")} htmlFor="checkin_rule">
        <Select id="checkin_rule" name="checkin_rule" defaultValue={s.checkin_rule}>
          <option value="rolling_window">{t("set.ruleRolling")}</option>
          <option value="calendar_day">{t("set.ruleDay")}</option>
        </Select>
      </Field>
      {num("checkin_cooldown_hours", t("set.cooldown"), t("set.cooldownHint"))}
      <div />
      {num("daily_checkin_limit", t("set.daily"))}
      {num("weekly_checkin_limit", t("set.weekly"))}
      <div />
      <label className="flex items-center gap-3 self-end pb-3 text-sm font-semibold">
        <input type="checkbox" name="gps_enabled" defaultChecked={s.gps_enabled} className="size-5 accent-[#C6FF45]" /> {t("set.gps")}
      </label>
      {num("gps_radius_m", t("set.gpsRadius"), t("set.gpsRadiusHint"))}
      <div />
      {num("referral_inviter_points", t("set.refInviter"))}
      {num("referral_invitee_points", t("set.refInvitee"))}
      <div className="md:col-span-3"><Button type="submit" size="lg" disabled={pending}>{pending ? <Spinner /> : t("set.save")}</Button></div>
    </form>
  );
}

export function CommerceSettingsForm({ settings: s }: { settings: PlatformSettings }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(saveCommerceSettingsAction, undefined);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-3">
      <div className="md:col-span-3">
        <p className="font-display text-lg font-black uppercase">{t("adminShop.paymentsTitle")}</p>
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.message && <Alert tone="success">{state.message}</Alert>}
      </div>
      <label className="flex items-start gap-3 text-sm font-semibold md:col-span-2">
        <input type="checkbox" name="test_payments_enabled" defaultChecked={s.test_payments_enabled} className="mt-0.5 size-5 accent-[#C6FF45]" />
        <span>{t("adminShop.testPayments")}<span className="mt-1 block text-xs font-normal text-muted">{t("adminShop.testPaymentsHint")}</span></span>
      </label>
      <Field label={t("adminShop.walletTtl")} htmlFor="wallet_qr_ttl_minutes" hint={t("adminShop.walletTtlHint")}>
        <Input id="wallet_qr_ttl_minutes" name="wallet_qr_ttl_minutes" type="number" min={1} max={120} defaultValue={s.wallet_qr_ttl_minutes} />
      </Field>
      <div className="md:col-span-3"><Button type="submit" disabled={pending}>{pending ? <Spinner /> : t("set.save")}</Button></div>
    </form>
  );
}

export function LevelForm({ level: l }: { level: MembershipLevel }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(saveLevelAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="code" value={l.code} />
      <div className="flex items-center gap-3">
        <input type="color" name="color" defaultValue={l.color} className="size-10 rounded-lg border border-line-2 bg-transparent" aria-label={t("set.badgeColor")} />
        <Input name="name" defaultValue={l.name} aria-label={t("set.levelName")} />
      </div>
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("set.unlocksAt")} htmlFor={`min_${l.code}`}><Input id={`min_${l.code}`} name="min_points" type="number" min={0} defaultValue={l.min_points} /></Field>
        <Field label={t("set.multiplier")} htmlFor={`mult_${l.code}`}><Input id={`mult_${l.code}`} name="points_multiplier" type="number" step="0.05" min={0.5} max={5} defaultValue={l.points_multiplier} /></Field>
      </div>
      <Field label={t("set.perks")} htmlFor={`perks_${l.code}`}><Textarea id={`perks_${l.code}`} name="perks" defaultValue={l.perks.join("\n")} /></Field>
      <details className="rounded-xl border border-line-2 p-3">
        <summary className="cursor-pointer text-xs font-bold text-muted">{t("set.perksTranslations")}</summary>
        <div className="mt-3 space-y-3">
          <Field label={t("set.perksAz")} htmlFor={`perks_az_${l.code}`}><Textarea id={`perks_az_${l.code}`} name="perks_az" defaultValue={(l.perks_az ?? []).join("\n")} /></Field>
          <Field label={t("set.perksEn")} htmlFor={`perks_en_${l.code}`}><Textarea id={`perks_en_${l.code}`} name="perks_en" defaultValue={(l.perks_en ?? []).join("\n")} /></Field>
        </div>
      </details>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>{pending ? <Spinner className="size-4" /> : t("set.saveLevel", { level: l.name })}</Button>
    </form>
  );
}
