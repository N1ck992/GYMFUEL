import "server-only";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { REF_COOKIE } from "@/lib/supabase/cookies";

export type Invite = { code: string; inviter: string };

/** The referral code this visitor arrived with (link param first, then the remembered cookie), if it is real. */
export async function resolveInvite(param?: string | null): Promise<Invite | null> {
  const store = await cookies();
  const candidates = [param, store.get(REF_COOKIE)?.value]
    .map((c) => c?.trim().toUpperCase())
    .filter((c): c is string => !!c && /^[A-Z0-9]{4,16}$/.test(c));
  const admin = createAdminClient();
  if (!admin) return null;
  for (const code of candidates) {
    const { data } = await admin.from("profiles").select("first_name, last_name, status").eq("referral_code", code).maybeSingle();
    if (data && data.status === "active") return { code, inviter: `${data.first_name} ${data.last_name ? `${data.last_name[0]}.` : ""}`.trim() };
  }
  return null;
}
