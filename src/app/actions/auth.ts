"use server";
import { z } from "zod";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { REF_COOKIE, REMEMBER_COOKIE } from "@/lib/supabase/cookies";
import { resolveInvite } from "@/lib/referral";
import { homeForRole } from "@/lib/auth";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/format";
import { normalizePhone, type FormState } from "@/lib/forms";
import { getI18n } from "@/i18n/server";
import type { I18n } from "@/i18n/translate";

// Links in auth emails always point at the configured app URL in production
// (never at a Host header supplied by the request).
async function origin() {
  if (process.env.NODE_ENV === "production" && (process.env.NETLIFY_SITE_URL || process.env.NEXT_PUBLIC_APP_URL)) return env.appUrl;
  const h = await headers();
  const host = h.get("host");
  return host ? `http://${host}` : env.appUrl;
}

/** Client IP as seen by the hosting edge (Netlify sets x-nf-client-connection-ip). */
async function clientIp() {
  const h = await headers();
  return (h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64);
}

/** Seconds to wait before the next try (0 = allowed). Fails open only when the service key is missing. */
async function throttle(fn: "auth_login_check" | "auth_ip_action", args: Record<string, string>) {
  const admin = createAdminClient();
  if (!admin) return 0;
  const { data, error } = await admin.rpc(fn, args);
  if (error) return 0;
  return Number(data ?? 0);
}

function waitMinutes(seconds: number) {
  return Math.max(1, Math.ceil(seconds / 60));
}

const passwordSchema = (t: I18n["t"]) =>
  z
    .string()
    .min(8, t("v.passwordMin"))
    .max(72, t("v.tooLong"))
    .regex(/[A-Za-z]/, t("v.passwordLetter"))
    .regex(/[0-9]/, t("v.passwordNumber"));

function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

export async function registerAction(_: FormState, formData: FormData): Promise<FormState> {
  const { t } = await getI18n();
  const schema = z
    .object({
      first_name: z.string().trim().min(1, t("v.required")).max(60),
      last_name: z.string().trim().min(1, t("v.required")).max(60),
      phone: z.string().trim().transform(normalizePhone).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, t("v.phone"))),
      email: z.string().trim().toLowerCase().email(t("v.email")),
      password: passwordSchema(t),
      confirm: z.string(),
      terms: z.literal("on", { message: t("v.terms") }),
      privacy: z.literal("on", { message: t("v.privacy") }),
      referral_code: z.string().trim().max(16).optional(),
    })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], message: t("v.passwordMatch") });

  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const d = parsed.data;

  const signupWait = await throttle("auth_ip_action", { p_kind: "signup_ip", p_ip: await clientIp() });
  if (signupWait > 0) return { error: t("auth.tooManyAttempts", { n: waitMinutes(signupWait) }) };

  // Server-side uniqueness check for phone (email uniqueness is enforced by Supabase Auth).
  const admin = createAdminClient();
  if (admin) {
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("phone", d.phone);
    if (count) return { fieldErrors: { phone: t("v.phoneTaken") } };
  }

  // An invite link wins over anything typed in the form; it can't be swapped.
  const invite = await resolveInvite(null);
  const referralCode = invite?.code ?? (d.referral_code?.toUpperCase() || undefined);

  const supabase = await createClient();
  const next = safeNext(String(formData.get("next") ?? ""), "/home");
  const { data, error } = await supabase.auth.signUp({
    email: d.email,
    password: d.password,
    options: {
      emailRedirectTo: `${await origin()}/auth/confirm?next=${encodeURIComponent(next)}`,
      data: {
        first_name: d.first_name,
        last_name: d.last_name,
        phone: d.phone,
        terms_accepted: "true",
        personal_data_consent: "true",
        referral_code: referralCode,
      },
    },
  });

  if (error) {
    if (/already registered|already exists/i.test(error.message)) return { fieldErrors: { email: t("v.emailTaken") } };
    if (/database error/i.test(error.message)) return { error: t("auth.emailOrPhoneTaken") };
    return { error: error.message };
  }
  // With email confirmation on, Supabase returns a user with no identities for an existing email.
  if (data.user && (data.user.identities?.length ?? 0) === 0) {
    return { fieldErrors: { email: t("v.emailTaken") } };
  }
  (await cookies()).delete(REF_COOKIE);
  if (data.session) redirect(next);
  return { message: t("auth.confirmSent", { email: d.email }) };
}

export async function loginAction(_: FormState, formData: FormData): Promise<FormState> {
  const { t } = await getI18n();
  const login = String(formData.get("email") ?? "").trim().toLowerCase();
  const pass = String(formData.get("password") ?? "");
  if (!login || !pass) return { error: t("auth.enterEmailPassword") };
  // Venue bartenders (and anyone with a phone on their profile) can log in with the phone number.
  let email = login;
  if (!login.includes("@")) {
    const phone = normalizePhone(login);
    const service = createAdminClient();
    const { data: byPhone } = /^\+[1-9]\d{7,14}$/.test(phone) && service
      ? await service.from("profiles").select("email").eq("phone", phone).maybeSingle()
      : { data: null };
    email = byPhone?.email ?? `${phone.replace(/\D/g, "")}@unknown.invalid`;
  }

  const remember = formData.get("remember") === "on";
  const store = await cookies();
  store.set(REMEMBER_COOKIE, remember ? "1" : "0", {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
    ...(remember ? { maxAge: 60 * 60 * 24 * 400 } : {}),
  });

  const ip = await clientIp();
  const wait = await throttle("auth_login_check", { p_email: email, p_ip: ip });
  if (wait > 0) return { error: t("auth.tooManyAttempts", { n: waitMinutes(wait) }) };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass });
  const service = createAdminClient();
  if (error) {
    if (/confirm/i.test(error.message)) return { error: t("auth.confirmFirst") };
    await service?.rpc("auth_login_failed", { p_email: email, p_ip: ip });
    return { error: t("auth.wrongCredentials") };
  }
  await service?.rpc("auth_login_succeeded", { p_email: email });
  const { data: profile } = await supabase.from("profiles").select("role, status").eq("id", data.user.id).single();
  if (profile?.status === "suspended") {
    await supabase.auth.signOut();
    return { error: t("auth.suspended") };
  }
  const next = String(formData.get("next") ?? "");
  redirect(next ? safeNext(next) : homeForRole(profile?.role));
}

export async function forgotPasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const { t } = await getI18n();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!z.string().email().safeParse(email).success) return { error: t("v.email") };
  const resetWait = await throttle("auth_ip_action", { p_kind: "reset_ip", p_ip: await clientIp() });
  if (resetWait > 0) return { error: t("auth.tooManyAttempts", { n: waitMinutes(resetWait) }) };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origin()}/auth/confirm?next=/reset-password`,
  });
  // Same response whether or not the account exists (no account enumeration).
  return { message: t("auth.resetSent") };
}

export async function resetPasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const { t } = await getI18n();
  const parsed = z
    .object({ password: passwordSchema(t), confirm: z.string() })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], message: t("v.passwordMatch") })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: t("auth.resetExpired") };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message };
  // Invalidate other sessions after a password change.
  await supabase.auth.signOut({ scope: "others" });
  redirect("/home");
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
