"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhone, type FormState } from "@/lib/forms";
import { getI18n } from "@/i18n/server";

export async function updateProfileAction(_: FormState, formData: FormData): Promise<FormState> {
  const { t } = await getI18n();
  const schema = z.object({
    first_name: z.string().trim().min(1, t("v.required")).max(60),
    last_name: z.string().trim().min(1, t("v.required")).max(60),
    phone: z.string().trim().transform(normalizePhone).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, t("v.phone"))),
    avatar_url: z.string().trim().max(1024).optional(),
  });
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    parsed.error.issues.forEach((i) => (fe[String(i.path[0])] ??= i.message));
    return { fieldErrors: fe };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: t("auth.loginAgain") };

  // Avatars must live in this user's own storage folder.
  let avatar = parsed.data.avatar_url || null;
  if (avatar && !avatar.includes(`/storage/v1/object/public/avatars/${user.id}/`)) avatar = null;

  const admin = createAdminClient();
  if (admin) {
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true })
      .eq("phone", parsed.data.phone).neq("id", user.id);
    if (count) return { fieldErrors: { phone: t("v.phoneTaken") } };
  }

  const { error } = await supabase.from("profiles").update({
    first_name: parsed.data.first_name,
    last_name: parsed.data.last_name,
    phone: parsed.data.phone,
    avatar_url: avatar,
  }).eq("id", user.id);
  if (error) return { error: error.code === "23505" ? t("v.phoneTaken") : t("profile.saveFailed") };
  revalidatePath("/profile");
  return { message: t("profile.updated") };
}
