"use server";
import { z } from "zod";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { REMEMBER_COOKIE } from "@/lib/supabase/cookies";
import { homeForRole } from "@/lib/auth";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/format";
import { normalizePhone, type FormState } from "@/lib/forms";

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : env.appUrl;
}

const password = z
  .string()
  .min(8, "At least 8 characters")
  .max(72, "Too long")
  .regex(/[A-Za-z]/, "Add at least one letter")
  .regex(/[0-9]/, "Add at least one number");

const registerSchema = z
  .object({
    first_name: z.string().trim().min(1, "Required").max(60),
    last_name: z.string().trim().min(1, "Required").max(60),
    phone: z
      .string()
      .trim()
      .transform(normalizePhone)
      .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "Use international format, e.g. +994 50 123 45 67")),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    password,
    confirm: z.string(),
    terms: z.literal("on", { message: "You must accept the Terms of Service" }),
    privacy: z.literal("on", { message: "You must accept the Privacy Policy" }),
    referral_code: z.string().trim().max(16).optional(),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords don't match" });

function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

export async function registerAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const d = parsed.data;

  // Server-side uniqueness check for phone (email uniqueness is enforced by Supabase Auth).
  const admin = createAdminClient();
  if (admin) {
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("phone", d.phone);
    if (count) return { fieldErrors: { phone: "This phone number is already registered" } };
  }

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
        referral_code: d.referral_code?.toUpperCase() || undefined,
      },
    },
  });

  if (error) {
    if (/already registered|already exists/i.test(error.message)) return { fieldErrors: { email: "This email is already registered" } };
    if (/database error/i.test(error.message)) return { error: "This email or phone number is already registered." };
    return { error: error.message };
  }
  // With email confirmation on, Supabase returns a user with no identities for an existing email.
  if (data.user && (data.user.identities?.length ?? 0) === 0) {
    return { fieldErrors: { email: "This email is already registered" } };
  }
  if (data.session) redirect(next);
  return { message: `We sent a confirmation link to ${d.email}. Open it on this phone to activate your account.` };
}

export async function loginAction(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const pass = String(formData.get("password") ?? "");
  if (!email || !pass) return { error: "Enter your email and password." };

  const remember = formData.get("remember") === "on";
  const store = await cookies();
  store.set(REMEMBER_COOKIE, remember ? "1" : "0", {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
    ...(remember ? { maxAge: 60 * 60 * 24 * 400 } : {}),
  });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass });
  if (error) {
    if (/confirm/i.test(error.message)) return { error: "Please confirm your email first — check your inbox." };
    return { error: "Wrong email or password." };
  }
  const { data: profile } = await supabase.from("profiles").select("role, status").eq("id", data.user.id).single();
  if (profile?.status === "suspended") {
    await supabase.auth.signOut();
    return { error: "This account is suspended. Contact support." };
  }
  const next = String(formData.get("next") ?? "");
  redirect(next ? safeNext(next) : homeForRole(profile?.role));
}

export async function forgotPasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!z.string().email().safeParse(email).success) return { error: "Enter a valid email." };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origin()}/auth/confirm?next=/reset-password`,
  });
  // Same response whether or not the account exists (no account enumeration).
  return { message: "If an account exists for this email, a reset link is on its way." };
}

export async function resetPasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ password, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwords don't match" })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your reset link has expired. Request a new one." };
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
