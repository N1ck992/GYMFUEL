"use client";
import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Eye, EyeOff, Gift, Lock } from "lucide-react";
import { forgotPasswordAction, loginAction, registerAction, resetPasswordAction } from "@/app/actions/auth";
import type { FormState } from "@/lib/forms";
import { Alert, Button, Field, Input, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";

function PasswordInput(props: React.ComponentProps<"input">) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className="pr-12" />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted"
        aria-label={show ? t("auth.hidePassword") : t("auth.showPassword")}
      >
        {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending}>
      {pending ? <Spinner /> : children}
    </Button>
  );
}

/** Submit without React's automatic form reset, so a validation error never wipes what was typed. */
function keepValues(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}

export function GoogleButton({ next }: { next: string }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      size="lg"
      className="w-full normal-case"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await createClient().auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
        });
      }}
    >
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
        <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.8-5.4 3.8-3.3 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12Z" />
      </svg>
      {t("auth.google")}
    </Button>
  );
}

export function LoginForm({ next, error }: { next: string; error?: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, undefined);
  return (
    <form onSubmit={keepValues(action)} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {error && <Alert>{error}</Alert>}
      {state?.error && <Alert>{state.error}</Alert>}
      <Field label={t("f.emailOrPhone")} htmlFor="email">
        <Input id="email" name="email" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      </Field>
      <Field label={t("f.password")} htmlFor="password">
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
      </Field>
      <div className="flex items-center justify-between text-sm">
        <label className="flex items-center gap-2 text-muted">
          <input type="checkbox" name="remember" defaultChecked className="size-4 accent-[#C6FF45]" />
          {t("auth.rememberMe")}
        </label>
        <Link href="/forgot-password" className="font-semibold text-accent">{t("auth.forgot")}</Link>
      </div>
      <Submit pending={pending}>{t("auth.login")}</Submit>
    </form>
  );
}

export function RegisterForm({ next, invite }: { next: string; invite?: { code: string; inviter: string } | null }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, undefined);
  const fe = state?.fieldErrors ?? {};
  if (state?.message) {
    return (
      <div className="space-y-4">
        <Alert tone="success">{state.message}</Alert>
        <Link href="/login" className="block text-center text-sm font-semibold text-accent">{t("auth.backToLogin")}</Link>
      </div>
    );
  }
  return (
    <form onSubmit={keepValues(action)} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state?.error && <Alert>{state.error}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("f.firstName")} htmlFor="first_name" error={fe.first_name}>
          <Input id="first_name" name="first_name" autoComplete="given-name" required />
        </Field>
        <Field label={t("f.lastName")} htmlFor="last_name" error={fe.last_name}>
          <Input id="last_name" name="last_name" autoComplete="family-name" required />
        </Field>
      </div>
      <Field label={t("f.phone")} htmlFor="phone" error={fe.phone}>
        <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+994 50 123 45 67" inputMode="tel" required />
      </Field>
      <Field label={t("f.email")} htmlFor="email" error={fe.email}>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
      </Field>
      <Field label={t("f.password")} htmlFor="password" error={fe.password} hint={t("v.passwordHint")}>
        <PasswordInput id="password" name="password" autoComplete="new-password" required />
      </Field>
      <Field label={t("f.confirmPassword")} htmlFor="confirm" error={fe.confirm}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required />
      </Field>
      {invite ? (
        // Arrived by an invite link: the code is applied and locked.
        <div className="flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-4">
          <Gift className="size-6 shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{t("auth.invitedBy", { name: invite.inviter })}</p>
            <p className="flex items-center gap-2 text-xs text-muted">
              <Lock className="size-3.5" /> {t("auth.inviteCode")}:
              <span aria-hidden className="select-none font-mono tracking-widest blur-[3px]">{invite.code}</span>
            </p>
          </div>
          <input type="hidden" name="referral_code" value={invite.code} />
        </div>
      ) : (
        <Field label={t("f.referralCode")} htmlFor="referral_code">
          <Input id="referral_code" name="referral_code" className="uppercase" maxLength={16} />
        </Field>
      )}
      <div className="space-y-2 text-sm text-muted">
        <label className="flex items-start gap-3">
          <input type="checkbox" name="terms" className="mt-0.5 size-4 accent-[#C6FF45]" />
          <span>{t("auth.acceptOffer")} <Link href="/terms" target="_blank" className="text-text underline">{t("auth.offerLink")}</Link></span>
        </label>
        {fe.terms && <p className="text-xs text-error">{fe.terms}</p>}
        <label className="flex items-start gap-3">
          <input type="checkbox" name="privacy" className="mt-0.5 size-4 accent-[#C6FF45]" />
          <span>{t("auth.pdConsent")} <Link href="/privacy" target="_blank" className="text-text underline">{t("auth.privacyLink")}</Link></span>
        </label>
        {fe.privacy && <p className="text-xs text-error">{fe.privacy}</p>}
      </div>
      <Submit pending={pending}>{t("auth.createAccount")}</Submit>
    </form>
  );
}

export function ForgotForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(forgotPasswordAction, undefined);
  return (
    <form onSubmit={keepValues(action)} className="space-y-4">
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      <Field label={t("f.email")} htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Submit pending={pending}>{t("auth.sendReset")}</Submit>
    </form>
  );
}

export function ResetForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(resetPasswordAction, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form onSubmit={keepValues(action)} className="space-y-4">
      {state?.error && <Alert>{state.error}</Alert>}
      <Field label={t("f.newPassword")} htmlFor="password" error={fe.password} hint={t("v.passwordHint")}>
        <PasswordInput id="password" name="password" autoComplete="new-password" required />
      </Field>
      <Field label={t("f.confirmPassword")} htmlFor="confirm" error={fe.confirm}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required />
      </Field>
      <Submit pending={pending}>{t("auth.updatePassword")}</Submit>
    </form>
  );
}

export function PhoneOtpForm({ next }: { next: string }) {
  const { t } = useI18n();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const supabase = createClient();
  const normalized = phone.replace(/[^\d+]/g, "").replace(/^(?!\+)/, "+");

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        if (step === "phone") {
          const { error } = await supabase.auth.signInWithOtp({ phone: normalized, options: { shouldCreateUser: false } });
          if (error) setError(error.message);
          else setStep("code");
        } else {
          const { error } = await supabase.auth.verifyOtp({ phone: normalized, token: code, type: "sms" });
          if (error) setError(t("auth.invalidCode"));
          else location.href = next;
        }
        setBusy(false);
      }}
    >
      {error && <Alert>{error}</Alert>}
      {step === "phone" ? (
        <Field label={t("f.phone")} htmlFor="phone" hint={t("auth.smsHint")}>
          <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+994 50 123 45 67" required />
        </Field>
      ) : (
        <Field label={t("auth.smsCode")} htmlFor="code">
          <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required />
        </Field>
      )}
      <Submit pending={busy}>{step === "phone" ? t("auth.sendCode") : t("auth.verifyLogin")}</Submit>
    </form>
  );
}
