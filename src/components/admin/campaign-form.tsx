"use client";
import { useActionState } from "react";
import { saveCampaignAction } from "@/app/actions/admin";
import type { FormState } from "@/lib/forms";
import { ImageField } from "./image-field";
import { toLocalInput } from "./reward-form";
import { Alert, Button, Field, Input, Label, Spinner, Textarea } from "@/components/ui";
import type { Campaign } from "@/lib/types";
import { useI18n } from "@/i18n/client";

export function CampaignForm({ campaign, venues, selected }: { campaign?: Campaign; venues: { id: string; name: string }[]; selected: string[] }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(saveCampaignAction, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      {campaign && <input type="hidden" name="id" value={campaign.id} />}
      {state?.error && <div className="md:col-span-2"><Alert>{state.error}</Alert></div>}
      <div className="md:col-span-2"><Field label={t("admin.campaignName")} htmlFor="name" error={fe.name}><Input id="name" name="name" defaultValue={campaign?.name} required /></Field></div>
      <div className="md:col-span-2"><Field label={t("f.description")} htmlFor="description"><Textarea id="description" name="description" defaultValue={campaign?.description} /></Field></div>
      <ImageField name="cover_url" label={t("f.cover")} defaultValue={campaign?.cover_url} folder="campaigns" />
      <div />
      <Field label={t("admin.startsBaku")} htmlFor="starts_at"><Input id="starts_at" name="starts_at" type="datetime-local" defaultValue={toLocalInput(campaign?.starts_at)} /></Field>
      <Field label={t("admin.endsBaku")} htmlFor="ends_at" hint={t("admin.noEndDate")}><Input id="ends_at" name="ends_at" type="datetime-local" defaultValue={toLocalInput(campaign?.ends_at)} /></Field>
      <Field label={t("admin.maxParticipants")} htmlFor="max_participants" hint={t("admin.emptyUnlimited")}><Input id="max_participants" name="max_participants" type="number" min={1} defaultValue={campaign?.max_participants ?? ""} /></Field>
      <Field label={t("admin.rewardsPerUser")} htmlFor="per_user_limit"><Input id="per_user_limit" name="per_user_limit" type="number" min={1} defaultValue={campaign?.per_user_limit ?? 1} /></Field>
      <div className="space-y-2 md:col-span-2">
        <Label>{t("admin.eligibilityRules")}</Label>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="first_platform_checkin_only" defaultChecked={campaign?.first_platform_checkin_only} className="size-5 accent-[#C6FF45]" /> {t("admin.ruleNewUsers")}</label>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="first_venue_visit_only" defaultChecked={campaign?.first_venue_visit_only} className="size-5 accent-[#C6FF45]" /> {t("admin.ruleFirstVisit")}</label>
      </div>
      <div className="md:col-span-2">
        <Label>{t("admin.participatingVenues")}</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {venues.map((v) => (
            <label key={v.id} className="flex items-center gap-3 rounded-xl border border-line-2 bg-bg-2 px-4 py-3 text-sm">
              <input type="checkbox" name="venue_ids" value={v.id} defaultChecked={selected.includes(v.id)} className="size-5 accent-[#C6FF45]" /> {v.name}
            </label>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-3 text-sm font-semibold md:col-span-2">
        <input type="checkbox" name="is_active" defaultChecked={campaign?.is_active ?? true} className="size-5 accent-[#C6FF45]" /> {t("common.active")}
      </label>
      <p className="text-xs text-muted md:col-span-2">{t("admin.attachRewardsHint")}</p>
      <div className="md:col-span-2"><Button type="submit" size="lg" disabled={pending}>{pending ? <Spinner /> : t("admin.saveCampaign")}</Button></div>
    </form>
  );
}
