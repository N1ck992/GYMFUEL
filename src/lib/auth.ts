import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/lib/types";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null as Profile | null };
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  return { supabase, user, profile: profile ?? null };
});

export function homeForRole(role: UserRole | undefined | null) {
  if (role === "super_admin") return "/admin";
  if (role === "staff") return "/staff";
  return "/home";
}

export async function requireUser(next = "/home") {
  const session = await getSession();
  if (!session.user || !session.profile) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (session.profile.status !== "active") redirect("/suspended");
  return session as typeof session & { profile: Profile };
}

export async function requireRole(roles: UserRole[], next: string) {
  const session = await requireUser(next);
  if (!roles.includes(session.profile.role)) redirect(homeForRole(session.profile.role));
  return session;
}
