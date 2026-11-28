"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff, VENUE_COOKIE } from "@/lib/staff";
import type { FormState } from "@/lib/forms";

export async function selectVenueAction(formData: FormData) {
  const id = String(formData.get("venue_id") ?? "");
  const { assignments } = await requireStaff();
  if (!assignments.some((a) => a.venue.id === id)) return;
  (await cookies()).set(VENUE_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365, secure: process.env.NODE_ENV === "production" });
  revalidatePath("/staff", "layout");
  redirect("/staff");
}

export async function updateVenueInfoAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, current } = await requireStaff();
  if (!current) return { error: "No venue selected." };
  const { data } = await supabase.rpc("staff_update_venue", {
    p_venue_id: current.venue.id,
    p_description: String(formData.get("description") ?? ""),
    p_phone: String(formData.get("phone") ?? ""),
    p_opening_hours: String(formData.get("opening_hours") ?? ""),
  });
  if (!data?.ok) return { error: "You don't have permission to edit this venue." };
  revalidatePath("/staff/settings");
  return { message: "Venue info saved." };
}

export async function toggleRewardAction(formData: FormData) {
  const { supabase } = await requireStaff();
  await supabase.rpc("staff_set_reward_active", {
    p_reward_id: String(formData.get("reward_id")),
    p_active: formData.get("active") === "true",
  });
  revalidatePath("/staff/promotions");
}
