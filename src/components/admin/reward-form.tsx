"use client";
import { useActionState, useState } from "react";
import { saveRewardAction } from "@/app/actions/admin";
import type { FormState } from "@/lib/forms";
import { ImageField } from "./image-field";
import { Alert, Button, Field, Input, Select, Spinner, Textarea } from "@/components/ui";
import { REWARD_TYPES } from "@/lib/types";
import { useI18n } from "@/i18n/client";
import type { Reward } from "@/lib/types";

export const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return "";
  // Display in Asia/Baku (UTC+4) to match how the server parses it.
  const d = new Date(new Date(iso).getTime() + 4 * 3600_000);
  return d.toISOString().slice(0, 16);
};

export function RewardForm({ reward, venues, campaigns, levels }: {
  reward?: Reward;
  venues: { id: string; name: string }[];
  campaigns: { id: string; name: string }[];
  levels: { code: string; name: string }[];
}) {
  const { t, rewardType } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(saveRewardAction, undefined);
  const [method, setMethod] = useState(reward?.unlock_method ?? "checkin");
  const [type, setType] = useState(reward?.reward_type ?? "free_product");
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      {reward && <input type="hidden" name="id" value={reward.id} />}
      {state?.error && <div className="md:col-span-2"><Alert>{state.error}</Alert></div>}
      <Field label={t("f.title")} htmlFor="title" error={fe.title}><Input id="title" name="title" defaultValue={reward?.title} required /></Field>
      <Field label={t("admin.colType")} htmlFor="reward_type">
        <Select id="reward_type" name="reward_type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          {REWARD_TYPES.map((k) => <option key={k} value={k}>{rewardType(k)}</option>)}
        </Select>
      </Field>
      <div className="md:col-span-2"><Field label={t("f.description")} htmlFor="description"><Textarea id="description" name="description" defaultValue={reward?.description} /></Field></div>
      <ImageField name="image_url" label={t("f.image")} defaultValue={reward?.image_url} folder="rewards" />
      <Field label={t("admin.howUnlocked")} htmlFor="unlock_method">
        <Select id="unlock_method" name="unlock_method" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
          <option value="checkin">{t("admin.unlockCheckin")}</option>
          <option value="points">{t("admin.unlockPoints")}</option>
          <option value="manual">{t("admin.unlockManual")}</option>
        </Select>
      </Field>
      <Field label={t("admin.pointsCost")} htmlFor="points_cost" error={fe.points_cost}><Input id="points_cost" name="points_cost" type="number" min={0} defaultValue={reward?.points_cost ?? 0} disabled={method !== "points"} /></Field>
      <Field label={t("admin.bonusGranted")} htmlFor="bonus_points" error={fe.bonus_points} hint={t("admin.bonusHint")}><Input id="bonus_points" name="bonus_points" type="number" min={0} defaultValue={reward?.bonus_points ?? 0} disabled={type !== "bonus_points"} /></Field>
      <Field label={t("admin.colCampaign")} htmlFor="campaign_id">
        <Select id="campaign_id" name="campaign_id" defaultValue={reward?.campaign_id ?? ""}>
          <option value="">{t("admin.none")}</option>
          {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Field label={t("admin.venueRestriction")} htmlFor="venue_id" error={fe.venue_id} hint={t("admin.venueRestrictionHint")}>
        <Select id="venue_id" name="venue_id" defaultValue={reward?.venue_id ?? ""}>
          <option value="">{t("admin.anyVenueOption")}</option>
          {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
      </Field>
      <Field label={t("admin.minLevel")} htmlFor="min_level">
        <Select id="min_level" name="min_level" defaultValue={reward?.min_level ?? ""}>
          <option value="">{t("admin.anyLevel")}</option>
          {levels.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </Select>
      </Field>
      <Field label={t("admin.eligibilityNote")} htmlFor="eligibility_note"><Input id="eligibility_note" name="eligibility_note" defaultValue={reward?.eligibility_note} maxLength={300} /></Field>
      <Field label={t("admin.validDays")} htmlFor="valid_days"><Input id="valid_days" name="valid_days" type="number" min={1} max={365} defaultValue={reward?.valid_days ?? 7} /></Field>
      <Field label={t("admin.perUserLimit")} htmlFor="per_user_limit"><Input id="per_user_limit" name="per_user_limit" type="number" min={1} defaultValue={reward?.per_user_limit ?? 1} /></Field>
      <Field label={t("admin.totalQuantity")} htmlFor="total_quantity" hint={reward ? t("admin.claimedSoFar", { n: reward.claimed_count }) : t("admin.emptyUnlimited")}><Input id="total_quantity" name="total_quantity" type="number" min={0} defaultValue={reward?.total_quantity ?? ""} /></Field>
      <Field label={t("admin.startsBaku")} htmlFor="starts_at"><Input id="starts_at" name="starts_at" type="datetime-local" defaultValue={toLocalInput(reward?.starts_at)} /></Field>
      <Field label={t("admin.endsBaku")} htmlFor="ends_at" error={fe.ends_at}><Input id="ends_at" name="ends_at" type="datetime-local" defaultValue={toLocalInput(reward?.ends_at)} /></Field>
      <label className="flex items-center gap-3 text-sm font-semibold md:col-span-2">
        <input type="checkbox" name="is_active" defaultChecked={reward?.is_active ?? true} className="size-5 accent-[#C6FF45]" /> {t("common.active")}
      </label>
      {method !== "points" && <input type="hidden" name="points_cost" value="0" />}
      {type !== "bonus_points" && <input type="hidden" name="bonus_points" value="0" />}
      <div className="md:col-span-2"><Button type="submit" size="lg" disabled={pending}>{pending ? <Spinner /> : t("admin.saveReward")}</Button></div>
    </form>
  );
}
