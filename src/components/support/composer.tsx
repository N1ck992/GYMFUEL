"use client";
import { useActionState } from "react";
import { Send } from "lucide-react";
import { replySupportAction, sendSupportAction } from "@/app/actions/support";
import type { FormState } from "@/lib/forms";
import { Alert, Button, Spinner, Textarea } from "@/components/ui";
import { useI18n } from "@/i18n/client";

/** Message box for the support chat: members write to the club, admins reply. */
export function SupportComposer({ userId }: { userId?: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(userId ? replySupportAction : sendSupportAction, undefined);
  return (
    <form action={action} className="space-y-3" key={state?.message ?? "composer"}>
      {userId && <input type="hidden" name="user_id" value={userId} />}
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      <Textarea name="body" rows={4} maxLength={2000} required aria-label={t("support.placeholder")}
        placeholder={userId ? t("support.replyPlaceholder") : t("support.placeholder")} aria-invalid={!!state?.fieldErrors?.body} />
      {state?.fieldErrors?.body && <p className="text-xs text-error">{state.fieldErrors.body}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Spinner /> : <><Send className="size-4" /> {userId ? t("support.reply") : t("support.send")}</>}
      </Button>
    </form>
  );
}
