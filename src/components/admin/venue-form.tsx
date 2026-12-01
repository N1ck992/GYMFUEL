"use client";
import { useActionState } from "react";
import { saveVenueAction } from "@/app/actions/admin";
import type { FormState } from "@/lib/forms";
import { ImageField } from "./image-field";
import { LocationPicker } from "./location-picker";
import { Alert, Button, Field, Input, Select, Spinner, Textarea } from "@/components/ui";
import { VENUE_CATEGORIES } from "@/lib/types";
import { useI18n } from "@/i18n/client";
import type { Venue } from "@/lib/types";

export function VenueForm({ venue }: { venue?: Venue }) {
  const { t, category } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(saveVenueAction, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      {venue && <input type="hidden" name="id" value={venue.id} />}
      <div className="md:col-span-2">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.message && <Alert tone="success">{state.message}</Alert>}
      </div>
      <Field label={t("f.name")} htmlFor="name" error={fe.name}><Input id="name" name="name" defaultValue={venue?.name} required /></Field>
      <Field label={t("admin.colCategory")} htmlFor="category">
        <Select id="category" name="category" defaultValue={venue?.category ?? "gym"}>
          {VENUE_CATEGORIES.map((k) => <option key={k} value={k}>{category(k)}</option>)}
        </Select>
      </Field>
      <div className="md:col-span-2"><Field label={t("f.description")} htmlFor="description" error={fe.description}><Textarea id="description" name="description" defaultValue={venue?.description} /></Field></div>
      <Field label={t("f.address")} htmlFor="address" error={fe.address}><Input id="address" name="address" defaultValue={venue?.address} /></Field>
      <Field label={t("f.city")} htmlFor="city"><Input id="city" name="city" defaultValue={venue?.city ?? "Baku"} /></Field>
      <Field label={t("f.phone")} htmlFor="phone"><Input id="phone" name="phone" defaultValue={venue?.phone ?? ""} /></Field>
      <Field label={t("f.openingHours")} htmlFor="opening_hours"><Input id="opening_hours" name="opening_hours" defaultValue={venue?.opening_hours} placeholder="Mon–Sun 08:00–23:00" /></Field>
      <div className="md:col-span-2"><LocationPicker lat={venue?.latitude ?? null} lng={venue?.longitude ?? null} /></div>
      <ImageField name="logo_url" label={t("f.logo")} defaultValue={venue?.logo_url} folder="venues" />
      <ImageField name="cover_url" label={t("f.cover")} defaultValue={venue?.cover_url} folder="venues" />
      <Field label={t("admin.colStatus")} htmlFor="status">
        <Select id="status" name="status" defaultValue={venue?.status ?? "active"}><option value="active">{t("common.active")}</option><option value="disabled">{t("common.disabled")}</option></Select>
      </Field>
      <details className="group rounded-2xl border border-line-2 bg-bg-2 p-4 md:col-span-2">
        <summary className="cursor-pointer list-none text-sm font-bold">
          {t("admin.bonusSection")} <span className="font-normal text-muted">· {t("admin.optional")}</span>
        </summary>
        <p className="mt-2 text-xs text-muted">{t("admin.bonusSectionHint")}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label={t("admin.pointsOverride")} htmlFor="checkin_points_override" hint={t("admin.pointsOverrideHint")} error={fe.checkin_points_override}>
            <Input id="checkin_points_override" name="checkin_points_override" inputMode="numeric" defaultValue={venue?.checkin_points_override ?? ""} />
          </Field>
          <label className="flex items-center gap-3 self-end pb-3 text-sm font-semibold">
            <input type="checkbox" name="checkin_enabled" defaultChecked={venue?.checkin_enabled ?? true} className="size-5 accent-[#C6FF45]" /> {t("admin.acceptCheckins")}
          </label>
        </div>
      </details>
      <div className="md:col-span-2"><Button type="submit" size="lg" disabled={pending}>{pending ? <Spinner /> : venue ? t("admin.saveVenue") : t("admin.createVenue")}</Button></div>
    </form>
  );
}
