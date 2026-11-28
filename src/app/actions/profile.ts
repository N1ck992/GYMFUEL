"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhone, type FormState } from "@/lib/forms";

const schema = z.object({
  first_name: z.string().trim().min(1, "Required").max(60),
  last_name: z.string().trim().min(1, "Required").max(60),
  phone: z.string().trim().transform(normalizePhone).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "Use international format")),
  avatar_url: z.string().trim().max(1024).optional(),
});

export async function updateProfileAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    parsed.error.issues.forEach((i) => (fe[String(i.path[0])] ??= i.message));
    return { fieldErrors: fe };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };

  // Avatars must live in this user's own storage folder.
  let avatar = parsed.data.avatar_url || null;
  if (avatar && !avatar.includes(`/storage/v1/object/public/avatars/${user.id}/`)) avatar = null;

  const admin = createAdminClient();
  if (admin) {
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true })
      .eq("phone", parsed.data.phone).neq("id", user.id);
    if (count) return { fieldErrors: { phone: "This phone number is already used by another account" } };
  }

  const { error } = await supabase.from("profiles").update({
    first_name: parsed.data.first_name,
    last_name: parsed.data.last_name,
    phone: parsed.data.phone,
    avatar_url: avatar,
  }).eq("id", user.id);
  if (error) return { error: error.code === "23505" ? "This phone number is already used by another account." : "Could not save your profile." };
  revalidatePath("/profile");
  return { message: "Profile updated." };
}
