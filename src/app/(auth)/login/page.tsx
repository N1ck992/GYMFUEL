import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleButton, LoginForm } from "@/components/auth-forms";
import { getSession, homeForRole } from "@/lib/auth";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/format";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("auth.login") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const { profile } = await getSession();
  if (profile) redirect(sp.next ? safeNext(sp.next) : homeForRole(profile.role));
  const { t } = await getI18n();
  const next = sp.next ? safeNext(sp.next) : "";
  const error = sp.error === "link" ? t("auth.linkExpired") : sp.error === "oauth" ? t("auth.googleFailed") : undefined;
  return (
    <>
      <h1 className="font-display text-4xl font-black uppercase leading-none">{t("auth.welcomeBack1")}<br />{t("auth.welcomeBack2")}</h1>
      <p className="mb-8 mt-3 text-muted">{t("auth.loginSubtitle")}</p>
      <LoginForm next={next} error={error} />
      {(env.googleAuth || env.phoneOtp) && (
        <div className="mt-6 space-y-3">
          <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-muted">
            <span className="h-px flex-1 bg-line" />{t("common.or")}<span className="h-px flex-1 bg-line" />
          </div>
          {env.googleAuth && <GoogleButton next={next || "/home"} />}
          {env.phoneOtp && (
            <Link href={`/login/phone${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="block text-center text-sm font-semibold text-accent">
              {t("auth.phoneLogin")}
            </Link>
          )}
        </div>
      )}
      <p className="mt-8 text-center text-sm text-muted">
        {t("auth.newHere")}{" "}
        <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-accent">{t("auth.createAccount")}</Link>
      </p>
    </>
  );
}
