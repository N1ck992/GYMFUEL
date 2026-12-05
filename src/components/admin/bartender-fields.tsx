"use client";
import { useActionState, useState } from "react";
import { KeyRound } from "lucide-react";
import { addBartenderAction } from "@/app/actions/admin";
import type { FormState } from "@/lib/forms";
import { Alert, Button, Field, Input, Spinner } from "@/components/ui";
import { useI18n } from "@/i18n/client";

function newPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** Venue work-phone account: phone number (= login) and password. Always a plain staff account. */
export function BartenderFields({ fe = {}, required = false, compact = false }: { fe?: Record<string, string>; required?: boolean; compact?: boolean }) {
  const { t } = useI18n();
  const [password, setPassword] = useState("");
  return (
    <div className={compact ? "grid gap-3" : "grid gap-4 md:grid-cols-2"}>
      <Field label={t("admin.bartenderPhone")} htmlFor="bartender_phone" hint={t("admin.bartenderPhoneHint")} error={fe.bartender_phone}>
        <Input id="bartender_phone" name="bartender_phone" type="tel" inputMode="tel" placeholder="+994 50 123 45 67" required={required} autoComplete="off" />
      </Field>
      <Field label={t("admin.bartenderPassword")} htmlFor="bartender_password" hint={t("admin.bartenderPasswordHint")} error={fe.bartender_password}>
        <div className="flex gap-2">
          <Input id="bartender_password" name="bartender_password" value={password} onChange={(e) => setPassword(e.target.value)}
            minLength={10} required={required} autoComplete="new-password" />
          <Button type="button" variant="secondary" className="shrink-0" onClick={() => setPassword(newPassword())} aria-label={t("admin.generatePassword")}>
            <KeyRound className="size-4" />
          </Button>
        </div>
      </Field>
    </div>
  );
}

/** Admin venue page: add another bartender to an existing venue. */
export function AddBartenderForm({ venueId }: { venueId: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(addBartenderAction, undefined);
  return (
    <form action={action} className="space-y-4" key={state?.message ?? "form"}>
      <input type="hidden" name="venue_id" value={venueId} />
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      <BartenderFields fe={state?.fieldErrors} required compact />
      <Button type="submit" disabled={pending}>{pending ? <Spinner /> : t("admin.addBartender")}</Button>
    </form>
  );
}
