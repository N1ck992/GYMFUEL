import { redirect } from "next/navigation";
import { QrCode, Gift, MapPin } from "lucide-react";
import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ButtonLink } from "@/components/ui";
import { getSession, homeForRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export default async function WelcomePage() {
  const { profile } = await getSession();
  if (profile) redirect(homeForRole(profile.role));
  const { t } = await getI18n();

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-hidden px-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),1.25rem)]">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-24 size-[30rem] rounded-full opacity-60 blur-3xl"
        style={{ background: "radial-gradient(circle, rgb(198 255 69 / 0.22), transparent 65%)" }}
      />
      <div className="relative mt-2 flex items-center justify-between">
        <Logo size="sm" />
        <LanguageSwitcher />
      </div>

      <section className="relative mt-auto animate-rise">
        <p className="mb-4 text-xs font-bold uppercase tracking-[0.3em] text-accent">{t("welcome.eyebrow")}</p>
        <h1 className="font-display text-[clamp(2.2rem,11vw,3.6rem)] font-black uppercase leading-[0.88]">
          {t("welcome.train")}<br />{t("welcome.scan")}<br /><span className="text-accent">{t("welcome.reward")}</span>
        </h1>
        <p className="mt-5 max-w-xs text-base text-muted">{t("welcome.subtitle")}</p>

        <ul className="mt-8 grid grid-cols-3 gap-2 text-[11px] font-bold uppercase tracking-wider text-muted">
          {[
            { icon: QrCode, label: t("welcome.f1") },
            { icon: MapPin, label: t("welcome.f2") },
            { icon: Gift, label: t("welcome.f3") },
          ].map(({ icon: Icon, label }) => (
            <li key={label} className="rounded-2xl border border-line bg-card/70 p-3">
              <Icon className="mb-2 size-5 text-accent" />
              {label}
            </li>
          ))}
        </ul>

        <div className="mt-8 space-y-3">
          <ButtonLink href="/register" size="lg" className="w-full">{t("auth.createAccount")}</ButtonLink>
          <ButtonLink href="/login" size="lg" variant="secondary" className="w-full">{t("auth.login")}</ButtonLink>
        </div>
      </section>
    </main>
  );
}
