"use client";
import { useActionState, useState } from "react";
import { saveRewardAction } from "@/app/actions/admin";
import type { FormState } from "@/lib/forms";
import { ImageField } from "./image-field";
import { Alert, Button, Field, Input, Select, Spinner, Textarea } from "@/components/ui";
import { REWARD_TYPE_LABELS } from "@/lib/format";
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
  const [state, action, pending] = useActionState<FormState, FormData>(saveRewardAction, undefined);
  const [method, setMethod] = useState(reward?.unlock_method ?? "checkin");
  const [type, setType] = useState(reward?.reward_type ?? "free_product");
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      {reward && <input type="hidden" name="id" value={reward.id} />}
      {state?.error && <div className="md:col-span-2"><Alert>{state.error}</Alert></div>}
      <Field label="Title" htmlFor="title" error={fe.title}><Input id="title" name="title" defaultValue={reward?.title} required /></Field>
      <Field label="Type" htmlFor="reward_type">
        <Select id="reward_type" name="reward_type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          {Object.entries(REWARD_TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
      </Field>
      <div className="md:col-span-2"><Field label="Description" htmlFor="description"><Textarea id="description" name="description" defaultValue={reward?.description} /></Field></div>
      <ImageField name="image_url" label="Image" defaultValue={reward?.image_url} folder="rewards" />
      <Field label="How is it unlocked?" htmlFor="unlock_method">
        <Select id="unlock_method" name="unlock_method" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
          <option value="checkin">Automatically on check-in (campaign/venue)</option>
          <option value="points">Customer spends points</option>
          <option value="manual">Manual (not auto-granted)</option>
        </Select>
      </Field>
      <Field label="Points cost" htmlFor="points_cost" error={fe.points_cost}><Input id="points_cost" name="points_cost" type="number" min={0} defaultValue={reward?.points_cost ?? 0} disabled={method !== "points"} /></Field>
      <Field label="Bonus points granted" htmlFor="bonus_points" error={fe.bonus_points} hint="Only for 'Bonus points' rewards"><Input id="bonus_points" name="bonus_points" type="number" min={0} defaultValue={reward?.bonus_points ?? 0} disabled={type !== "bonus_points"} /></Field>
      <Field label="Campaign" htmlFor="campaign_id">
        <Select id="campaign_id" name="campaign_id" defaultValue={reward?.campaign_id ?? ""}>
          <option value="">— None —</option>
          {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Field label="Venue restriction" htmlFor="venue_id" error={fe.venue_id} hint="Where it can be redeemed. Empty = campaign venue / any venue">
        <Select id="venue_id" name="venue_id" defaultValue={reward?.venue_id ?? ""}>
          <option value="">— Any participating venue —</option>
          {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
      </Field>
      <Field label="Minimum level" htmlFor="min_level">
        <Select id="min_level" name="min_level" defaultValue={reward?.min_level ?? ""}>
          <option value="">— Any level —</option>
          {levels.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </Select>
      </Field>
      <Field label="Eligibility note (shown to customers)" htmlFor="eligibility_note"><Input id="eligibility_note" name="eligibility_note" defaultValue={reward?.eligibility_note} maxLength={300} /></Field>
      <Field label="Valid for (days after unlock)" htmlFor="valid_days"><Input id="valid_days" name="valid_days" type="number" min={1} max={365} defaultValue={reward?.valid_days ?? 7} /></Field>
      <Field label="Per-user limit" htmlFor="per_user_limit"><Input id="per_user_limit" name="per_user_limit" type="number" min={1} defaultValue={reward?.per_user_limit ?? 1} /></Field>
      <Field label="Total quantity" htmlFor="total_quantity" hint={reward ? `${reward.claimed_count} claimed so far · empty = unlimited` : "Empty = unlimited"}><Input id="total_quantity" name="total_quantity" type="number" min={0} defaultValue={reward?.total_quantity ?? ""} /></Field>
      <Field label="Starts (Baku time)" htmlFor="starts_at"><Input id="starts_at" name="starts_at" type="datetime-local" defaultValue={toLocalInput(reward?.starts_at)} /></Field>
      <Field label="Ends (Baku time)" htmlFor="ends_at" error={fe.ends_at}><Input id="ends_at" name="ends_at" type="datetime-local" defaultValue={toLocalInput(reward?.ends_at)} /></Field>
      <label className="flex items-center gap-3 text-sm font-semibold md:col-span-2">
        <input type="checkbox" name="is_active" defaultChecked={reward?.is_active ?? true} className="size-5 accent-[#C6FF45]" /> Active
      </label>
      {method !== "points" && <input type="hidden" name="points_cost" value="0" />}
      {type !== "bonus_points" && <input type="hidden" name="bonus_points" value="0" />}
      <div className="md:col-span-2"><Button type="submit" size="lg" disabled={pending}>{pending ? <Spinner /> : "Save reward"}</Button></div>
    </form>
  );
}
