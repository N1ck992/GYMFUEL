import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import type { Venue } from "@/lib/types";

export const VENUE_COOKIE = "gf_venue";

export type StaffAssignment = { venue: Venue; staff_role: "manager" | "staff"; can_edit_promotions: boolean };

/** Resolves the staff member's venues and the one currently selected on this device. */
export async function requireStaff(next = "/staff") {
  const session = await requireUser(next);
  const { supabase, profile } = session;
  let assignments: StaffAssignment[] = [];

  if (profile.role === "super_admin") {
    const { data } = await supabase.from("venues").select("*").order("name");
    assignments = (data ?? []).map((venue) => ({ venue: venue as Venue, staff_role: "manager", can_edit_promotions: true }));
  } else if (profile.role === "staff") {
    const { data } = await supabase.from("venue_staff").select("staff_role, can_edit_promotions, venue:venues(*)").eq("user_id", profile.id);
    assignments = (data ?? [])
      .filter((a) => a.venue)
      .map((a) => ({ venue: a.venue as unknown as Venue, staff_role: a.staff_role, can_edit_promotions: a.can_edit_promotions }));
  } else {
    redirect("/home");
  }

  const store = await cookies();
  const selectedId = store.get(VENUE_COOKIE)?.value;
  const current = assignments.find((a) => a.venue.id === selectedId) ?? assignments[0] ?? null;
  return { ...session, assignments, current };
}
