import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleButton, RegisterForm } from "@/components/auth-forms";
import { getSession, homeForRole } from "@/lib/auth";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/format";
import { resolveInvite } from "@/lib/referral";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("auth.createAccount") };
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string; ref?: string }> }) {
  const sp = await searchParams;
  const { profile } = await getSession();
  if (profile) redirect(homeForRole(profile.role));
  const { t } = await getI18n();
  const next = safeNext(sp.next);
  const invite = await resolveInvite(sp.ref);
  return (
    <>
      <h1 className="font-display text-4xl font-black uppercase leading-none">{t("auth.join1")}<br /><span className="text-accent">{t("auth.join2")}</span></h1>
      <p className="mb-8 mt-3 text-muted">{t("auth.registerSubtitle")}</p>
      {env.googleAuth && (
        <div className="mb-6">
          <GoogleButton next={next} />
        </div>
      )}
      <RegisterForm next={next} invite={invite} />
      <p className="mt-8 text-center text-sm text-muted">
        {t("auth.alreadyMember")}{" "}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-accent">{t("auth.login")}</Link>
      </p>
    </>
  );
}
