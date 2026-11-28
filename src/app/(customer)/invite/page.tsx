import { UserPlus } from "lucide-react";
import { InviteShare } from "@/components/customer/invite-share";
import { Card, PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("invite.title") };
}

export default async function InvitePage() {
  const { supabase, profile } = await requireUser("/invite");
  const { t } = await getI18n();
  const [{ data: settings }, { data: referrals }] = await Promise.all([
    supabase.from("platform_settings").select("referral_inviter_points, referral_invitee_points").single(),
    supabase.from("referrals").select("status, inviter_points, created_at").eq("inviter_id", profile.id),
  ]);
  const completed = (referrals ?? []).filter((r) => r.status === "completed");
  const earned = completed.reduce((s, r) => s + r.inviter_points, 0);
  const link = `${env.appUrl}/register?ref=${profile.referral_code}`;

  return (
    <>
      <PageTitle eyebrow={t("invite.eyebrow")} title={t("invite.title")} subtitle={t("invite.subtitle", { you: settings?.referral_inviter_points ?? 0, friend: settings?.referral_invitee_points ?? 0 })} />
      <Card className="p-6 text-center">
        <UserPlus className="mx-auto size-8 text-accent" />
        <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-muted">{t("invite.yourCode")}</p>
        <p className="font-mono text-4xl font-bold tracking-[0.25em] text-accent">{profile.referral_code}</p>
        <InviteShare link={link} code={profile.referral_code} />
      </Card>
      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        {[[t("invite.invited"), referrals?.length ?? 0], [t("invite.activated"), completed.length], [t("profile.points"), earned]].map(([l, v]) => (
          <Card key={l} className="p-4"><p className="text-[11px] font-bold uppercase tracking-wider text-muted">{l}</p><p className="font-display text-2xl font-black">{v}</p></Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">{t("invite.rules")}</p>
    </>
  );
}
