import Link from "next/link";
import { ChevronRight, Gift, History, MapPin, UserPlus } from "lucide-react";
import { LevelBadge } from "@/components/brand";
import { Card, PageTitle, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLevels, levelInfo, levelPerks } from "@/lib/data";
import { getI18n } from "@/i18n/server";
import { ExchangePoints } from "@/components/exchange-points";

export async function generateMetadata() {
  return { title: (await getI18n()).t("bonus.title") };
}

export default async function BonusPage() {
  const { supabase, profile } = await requireUser("/bonus");
  const { t, number, date, locale } = await getI18n();
  const [levels, { data: settings }, { data: visits }, { data: products }] = await Promise.all([
    getLevels(supabase),
    supabase.from("platform_settings").select("referral_inviter_points, referral_invitee_points, points_per_portion, portion_limit_count, portion_limit_hours").single(),
    supabase.from("check_ins").select("id, created_at, points_earned, venue:venues(id, name)")
      .eq("user_id", profile.id).order("created_at", { ascending: false }).limit(30),
    supabase.from("products").select("id, name").eq("is_active", true).order("sort_order").order("name"),
  ]);
  const price = settings?.points_per_portion ?? 100;
  const lvl = levelInfo(profile, levels);
  const perks = levelPerks(lvl.current, locale);
  const ladder = levels.map((l) => `${l.name} +${l.points_per_scan ?? 1}`).join(" · ");
  const refPoints = Math.min(settings?.referral_inviter_points ?? 0, settings?.referral_invitee_points ?? 0);

  return (
    <div className="space-y-6">
      <PageTitle title={t("bonus.title")} />

      <section className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
        <div className="flex items-start justify-between p-5 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("home.bonusBalance")}</p>
            <p className="font-display text-5xl font-black tabular-nums text-accent">{number(profile.points_balance)}</p>
          </div>
          <LevelBadge name={lvl.current.name} color={lvl.current.color} />
        </div>
        <div className="px-5 pb-5">
          <div className="h-1.5 overflow-hidden rounded-full bg-bg-2" role="progressbar" aria-valuenow={Math.round(lvl.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={t("home.progress")}>
            <div className="h-full rounded-full bg-accent" style={{ width: `${lvl.progress * 100}%` }} />
          </div>
          <p className="mt-3 text-sm font-semibold">{t("bonus.yourRate", { level: lvl.current.name, n: lvl.current.points_per_scan ?? 1 })}</p>
          <p className="mt-1 text-xs text-muted">
            {lvl.next ? t("home.toNext", { n: number(lvl.toNext), level: lvl.next.name.toUpperCase() }) : t("home.topLevel")}
          </p>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {levels.map((l) => (
              <div key={l.code} className={`rounded-xl border p-2 text-center ${l.code === lvl.current.code ? "border-accent/50 bg-accent/8" : "border-line"}`}>
                <p className="font-display text-[11px] font-black uppercase" style={{ color: l.color }}>{l.name}</p>
                <p className="text-[10px] text-muted">{number(l.min_points)}+</p>
              </div>
            ))}
          </div>
          {perks.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm text-muted">
              {perks.map((p) => <li key={p}>• {p}</li>)}
            </ul>
          )}
        </div>
      </section>

      <section>
        <SectionTitle>{t("exchange.title")}</SectionTitle>
        <Card className="space-y-3 p-5">
          <p className="text-sm">{t("exchange.rate", { n: number(price) })}</p>
          <p className="text-xs text-muted">{t("exchange.noLimit")}</p>
          <ExchangePoints products={products ?? []} price={price} balance={profile.points_balance} />
        </Card>
      </section>

      <section>
        <SectionTitle>{t("bonus.howTitle")}</SectionTitle>
        <Card className="p-5">
          <ol className="space-y-3 text-sm">
            {[
              t("bonus.how1"),
              t("bonus.how2", { list: ladder }),
              ...(refPoints > 0 ? [t("bonus.how3", { n: refPoints })] : []),
              t("bonus.how4", { n: price }),
              ...((settings?.portion_limit_count ?? 0) > 0 ? [t("bonus.how5", { n: settings!.portion_limit_count, h: settings!.portion_limit_hours })] : []),
            ].map((line, i) => (
              <li key={i} className="flex gap-3">
                <span className="font-display font-black text-accent">{String(i + 1).padStart(2, "0")}</span>
                <span>{line}</span>
              </li>
            ))}
          </ol>
        </Card>
      </section>

      <section>
        <SectionTitle action={visits?.length ? <Link href="/activity" className="text-xs font-bold uppercase tracking-wider text-accent">{t("bonus.allHistory")}</Link> : undefined}>
          {t("bonus.visitsTitle")}
        </SectionTitle>
        {visits?.length ? (
          <Card className="divide-y divide-line">
            {visits.map((v) => {
              const venue = v.venue as unknown as { id: string; name: string } | null;
              return (
                <Link key={v.id} href={venue ? `/venues/${venue.id}` : "/discover"} className="flex items-center gap-3 p-4">
                  <MapPin className="size-5 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{venue?.name ?? "—"}</span>
                    <span className="block text-xs text-muted">{date(v.created_at)}</span>
                  </span>
                  {v.points_earned > 0 && <span className="text-sm font-bold text-accent">+{t("bonus.pts", { n: v.points_earned })}</span>}
                </Link>
              );
            })}
          </Card>
        ) : (
          <Card className="p-4 text-sm text-muted">{t("bonus.visitsEmpty")}</Card>
        )}
      </section>

      <Card className="divide-y divide-line">
        {[
          { href: "/rewards", label: t("home.myRewards"), icon: Gift },
          { href: "/activity", label: t("home.myActivity"), icon: History },
          { href: "/invite", label: t("invite.title"), icon: UserPlus },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex items-center gap-3 p-4 font-semibold">
            <Icon className="size-5 text-accent" /> <span className="flex-1">{label}</span> <ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
      </Card>
    </div>
  );
}
