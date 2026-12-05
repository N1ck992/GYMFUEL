"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff, VENUE_COOKIE } from "@/lib/staff";

export async function selectVenueAction(formData: FormData) {
  const id = String(formData.get("venue_id") ?? "");
  const { assignments } = await requireStaff();
  if (!assignments.some((a) => a.venue.id === id)) return;
  (await cookies()).set(VENUE_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365, secure: process.env.NODE_ENV === "production" });
  revalidatePath("/staff", "layout");
  redirect("/staff");
}
