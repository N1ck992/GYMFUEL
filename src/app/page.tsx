import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CupSoda, Dumbbell, Gift, MapPin, QrCode, ShoppingBag, Sparkles, UserPlus } from "lucide-react";
import { Logo, LogoMark } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { InstallGuide } from "@/components/install/install-guide";
import { ButtonLink } from "@/components/ui";
import { getSession, homeForRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getI18n } from "@/i18n/server";

export const dynamic = "force-dynamic";

export default async function LandingPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { profile } = await getSession();
  if (profile) redirect(homeForRole(profile.role));
  const { ref } = await searchParams;
  const { t, category, number } = await getI18n();
  const supabase = await createClient();
  const [{ data: levels }, { data: settings }, { data: venues }] = await Promise.all([
    supabase.from("membership_levels").select("code, name, color, min_points, points_per_scan").order("min_points"),
    supabase.from("platform_settings").select("points_per_portion, referral_inviter_points, referral_invitee_points, portion_limit_count, portion_limit_hours").maybeSingle(),
    supabase.from("venues").select("id, name, category, address, city").eq("status", "active").order("name").limit(6),
  ]);
  const price = settings?.points_per_portion ?? 100;
  const refPts = Math.min(settings?.referral_inviter_points ?? 0, settings?.referral_invitee_points ?? 0);
  const register = ref ? `/register?ref=${encodeURIComponent(ref)}` : "/register";

  const steps = [
    { icon: ShoppingBag, title: t("landing.s1"), body: t("landing.s1b") },
    { icon: MapPin, title: t("landing.s2"), body: t("landing.s2b") },
    { icon: QrCode, title: t("landing.s3"), body: t("landing.s3b") },
    { icon: Sparkles, title: t("landing.s4"), body: t("landing.s4b", { n: price }) },
  ];

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-24 size-[34rem] rounded-full opacity-60 blur-3xl"
        style={{ background: "radial-gradient(circle, rgb(198 255 69 / 0.22), transparent 65%)" }} />

      <header className="relative mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 pt-[max(env(safe-area-inset-top),1.25rem)]">
        <Logo size="sm" />
        <div className="flex items-center gap-2">
          <Link href="/login" className="rounded-full border border-line-2 px-4 py-2 text-xs font-bold uppercase tracking-wider">{t("auth.login")}</Link>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="relative mx-auto max-w-5xl px-5 pb-[max(env(safe-area-inset-bottom),2rem)]">
        {/* Hero */}
        <section className="grid items-center gap-10 py-12 md:grid-cols-[1.2fr_1fr] md:py-20 animate-rise">
          <div>
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.3em] text-accent">{t("landing.eyebrow")}</p>
            <h1 className="font-display text-[clamp(2.3rem,10vw,4.5rem)] font-black uppercase leading-[0.9]">
              {t("landing.h1a")}<br /><span className="text-accent">{t("landing.h1b")}</span>
            </h1>
            <p className="mt-5 max-w-md text-base text-muted md:text-lg">{t("landing.lead")}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href={register} size="lg" className="sm:w-auto">{t("auth.createAccount")} <ArrowRight className="size-5" /></ButtonLink>
              <ButtonLink href="#install" size="lg" variant="secondary" className="sm:w-auto">{t("install.cta")}</ButtonLink>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-xs rounded-[2rem] border border-line bg-card p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <LogoMark className="size-11" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("landing.cardLabel")}</p>
                <p className="font-display text-lg font-black uppercase">ON Gold Standard</p>
              </div>
            </div>
            <p className="mt-6 font-display text-6xl font-black tabular-nums text-accent">74</p>
            <p className="text-sm text-muted">{t("landing.cardPortions")}</p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-bg-2"><div className="h-full w-4/5 rounded-full bg-accent" /></div>
            <div className="mt-6 flex items-center gap-2 rounded-2xl bg-accent/12 p-3 text-sm font-semibold text-accent">
              <CupSoda className="size-5" /> {t("landing.cardScan")}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="py-10">
          <h2 className="font-display text-3xl font-black uppercase">{t("landing.howTitle")}</h2>
          <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="rounded-[var(--radius-card)] border border-line bg-card p-5">
                <div className="flex items-center justify-between">
                  <Icon className="size-6 text-accent" />
                  <span className="font-display text-sm font-black text-muted">{String(i + 1).padStart(2, "0")}</span>
                </div>
                <p className="mt-4 font-bold">{title}</p>
                <p className="mt-1 text-sm text-muted">{body}</p>
              </li>
            ))}
          </ol>
          {(settings?.portion_limit_count ?? 0) > 0 && (
            <p className="mt-4 text-xs text-muted">{t("bonus.how5", { n: settings!.portion_limit_count, h: settings!.portion_limit_hours })}</p>
          )}
        </section>

        {/* Points */}
        <section className="py-10">
          <h2 className="font-display text-3xl font-black uppercase">{t("landing.pointsTitle")}</h2>
          <p className="mt-2 max-w-xl text-muted">{t("landing.pointsLead", { n: price })}</p>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {(levels ?? []).map((l) => (
              <div key={l.code} className="rounded-2xl border border-line bg-card p-4">
                <p className="font-display text-lg font-black uppercase" style={{ color: l.color }}>{l.name}</p>
                <p className="mt-1 font-display text-3xl font-black">+{l.points_per_scan ?? 1}</p>
                <p className="text-xs text-muted">{t("landing.perPortion")}</p>
                <p className="mt-2 text-[11px] text-muted">{t("landing.from", { n: number(l.min_points) })}</p>
              </div>
            ))}
          </div>
          {refPts > 0 && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent/8 p-4 text-sm">
              <UserPlus className="size-5 shrink-0 text-accent" /> {t("landing.referral", { n: refPts })}
            </div>
          )}
        </section>

        {/* Venues */}
        <section className="py-10">
          <h2 className="font-display text-3xl font-black uppercase">{t("landing.venuesTitle")}</h2>
          {venues?.length ? (
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {venues.map((v) => (
                <li key={v.id} className="flex items-start gap-3 rounded-2xl border border-line bg-card p-4">
                  <Dumbbell className="mt-0.5 size-5 shrink-0 text-accent" />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{v.name}</p>
                    <p className="text-xs font-bold uppercase tracking-wider text-accent">{category(v.category)}</p>
                    <p className="truncate text-sm text-muted">{[v.address, v.city].filter(Boolean).join(", ")}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-muted">{t("landing.venuesSoon")}</p>
          )}
        </section>

        {/* Install */}
        <section id="install" className="scroll-mt-6 py-10">
          <div className="rounded-[2rem] border border-line bg-card p-6 md:p-10">
            <div className="flex items-center gap-3">
              <LogoMark className="size-12" />
              <div>
                <h2 className="font-display text-2xl font-black uppercase">{t("install.title")}</h2>
                <p className="text-sm text-muted">{t("install.lead")}</p>
              </div>
            </div>
            <div className="mt-6"><InstallGuide /></div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-10 text-center">
          <Gift className="mx-auto size-8 text-accent" />
          <h2 className="mt-3 font-display text-3xl font-black uppercase">{t("landing.finalTitle")}</h2>
          <div className="mx-auto mt-6 flex max-w-sm flex-col gap-3">
            <ButtonLink href={register} size="lg" className="w-full">{t("auth.createAccount")}</ButtonLink>
            <ButtonLink href="/login" size="lg" variant="secondary" className="w-full">{t("auth.login")}</ButtonLink>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-center gap-4 border-t border-line py-6 text-xs text-muted">
          <span>© GYMFUEL CLUB</span>
          <Link href="/terms">{t("landing.terms")}</Link>
          <Link href="/privacy">{t("landing.privacy")}</Link>
        </footer>
      </main>
    </div>
  );
}
