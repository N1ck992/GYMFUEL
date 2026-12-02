"use server";
import { revalidatePath } from "next/cache";
import { requireRole, requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/forms";
import { getI18n } from "@/i18n/server";

type Res = { ok: boolean; code?: string } | null;

export async function sendSupportAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser("/support");
  const { t, error } = await getI18n();
  const body = String(formData.get("body") ?? "").trim();
  if (!body) return { fieldErrors: { body: t("v.required") } };
  if (body.length > 2000) return { fieldErrors: { body: t("support.tooLong") } };
  const { data, error: e } = await supabase.rpc("support_send", { p_body: body });
  const r = data as Res;
  if (e || !r?.ok) return { error: error(r?.code) };
  revalidatePath("/support");
  return { message: t("support.sent") };
}

export async function replySupportAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireRole(["super_admin"], "/admin/support");
  const { t, error } = await getI18n();
  const user = String(formData.get("user_id") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!body) return { fieldErrors: { body: t("v.required") } };
  if (body.length > 2000) return { fieldErrors: { body: t("support.tooLong") } };
  const { data, error: e } = await supabase.rpc("admin_support_reply", { p_user: user, p_body: body });
  const r = data as Res;
  if (e || !r?.ok) return { error: error(r?.code) };
  revalidatePath(`/admin/support/${user}`);
  revalidatePath("/admin/support");
  return { message: t("support.replySent") };
}

export async function supportStatusAction(formData: FormData) {
  const { supabase } = await requireRole(["super_admin"], "/admin/support");
  const user = String(formData.get("user_id") ?? "");
  await supabase.rpc("admin_support_set_status", { p_user: user, p_status: String(formData.get("status") ?? "") });
  revalidatePath(`/admin/support/${user}`);
  revalidatePath("/admin/support");
}
