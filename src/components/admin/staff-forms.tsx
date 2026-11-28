"use client";
import { useActionState } from "react";
import { assignStaffAction, createStaffAccountAction } from "@/app/actions/admin";
import type { FormState } from "@/lib/forms";
import { Alert, Button, Field, Input, Select, Spinner } from "@/components/ui";
import { useI18n } from "@/i18n/client";

function VenueSelect({ venues }: { venues: { id: string; name: string }[] }) {
  const { t } = useI18n();
  return (
    <Field label={t("admin.colVenue")} htmlFor="venue_id">
      <Select id="venue_id" name="venue_id" required>{venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select>
    </Field>
  );
}
function RoleSelect() {
  const { t } = useI18n();
  return (
    <Field label={t("admin.role")} htmlFor="staff_role">
      <Select id="staff_role" name="staff_role" defaultValue="staff"><option value="staff">{t("admin.roleStaffDesc")}</option><option value="manager">{t("admin.roleManagerDesc")}</option></Select>
    </Field>
  );
}

export function AssignStaffForm({ venues }: { venues: { id: string; name: string }[] }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(assignStaffAction, undefined);
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      <Field label={t("admin.accountEmail")} htmlFor="assign_email"><Input id="assign_email" name="email" type="email" required /></Field>
      <VenueSelect venues={venues} />
      <RoleSelect />
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="can_edit_promotions" className="size-5 accent-[#C6FF45]" /> {t("admin.canPausePromos")}</label>
      <Button type="submit" disabled={pending}>{pending ? <Spinner /> : t("admin.assign")}</Button>
    </form>
  );
}

export function CreateStaffForm({ venues }: { venues: { id: string; name: string }[] }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(createStaffAccountAction, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4">
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("f.firstName")} htmlFor="c_first" error={fe.first_name}><Input id="c_first" name="first_name" required /></Field>
        <Field label={t("f.lastName")} htmlFor="c_last"><Input id="c_last" name="last_name" /></Field>
      </div>
      <Field label={t("f.email")} htmlFor="c_email" error={fe.email}><Input id="c_email" name="email" type="email" required /></Field>
      <Field label={t("admin.tempPassword")} htmlFor="c_pass" error={fe.password} hint={t("admin.tempPasswordHint")}><Input id="c_pass" name="password" type="text" autoComplete="off" required /></Field>
      <VenueSelect venues={venues} />
      <RoleSelect />
      <Button type="submit" disabled={pending}>{pending ? <Spinner /> : t("auth.createAccount")}</Button>
    </form>
  );
}
