import Link from "next/link";
import { ArrowRight, Coins, Compass, CupSoda, Gift, QrCode, ScanLine, ShoppingBag, Timer } from "lucide-react";
import { LevelBadge } from "@/components/brand";
import { NearbyVenues } from "@/components/customer/venue-list";
import { EmptyState, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLevels, getVenuesWithPromos, levelInfo } from "@/lib/data";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.home") };
}

export default async function HomePage() {
  const { supabase, profile } = await requireUser("/home");
  const { t, number, timeLeft } = await getI18n();
  const nowIso = new Date().toISOString();
  const [levels, { venues, campaigns, rewards }, { count: visits }, { count: readyRewards }, { data: mine }] = await Promise.all([
    getLevels(supabase),
    getVenuesWithPromos(supabase),
    supabase.from("check_ins").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
    supabase.from("user_rewards").select("id", { count: "exact", head: true })
      .eq("user_id", profile.id).eq("status", "available").gt("expires_at", nowIso),
    supabase.from("user_rewards").select("id, reward_id, status, expires_at").eq("user_id", profile.id),
  ]);
  const { data: balances } = await supabase.from("product_balances").select("portions, product:products(id, name)")
    .eq("user_id", profile.id).gt("portions", 0);
  const wallet = (balances ?? []).map((b) => ({ portions: b.portions, product: b.product as unknown as { id: string; name: string } }));
  const totalPortions = wallet.reduce((sum, w) => sum + w.portions, 0);
  const lvl = levelInfo(profile, levels);

  // Featured: prefer the protein-shake style first-visit campaign, else the newest live campaign.
  const featured = campaigns.find((c) => c.first_platform_checkin_only) ?? campaigns[0];
  const featuredReward = featured ? rewards.find((r) => r.campaign_id === featured.id) : undefined;
  const featuredVenue = featured ? venues.find((v) => featured.venueIds.includes(v.id)) : undefined;
  const featuredMine = featuredReward ? (mine ?? []).find((m) => m.reward_id === featuredReward.id) : undefined;
  const featuredStatus = !featuredMine
    ? t("home.unlockOnCheckin")
    : featuredMine.status === "redeemed"
      ? t("status.redeemed")
      : new Date(featuredMine.expires_at) < new Date()
        ? t("status.expired")
        : t("status.ready");

  return (
    <div className="space-y-8">
      <section className="animate-rise">
        <h1 className="font-display text-[2.6rem] font-black uppercase leading-[0.9]">
          {profile.first_name ? t("home.readyName", { name: profile.first_name }) : t("home.ready")}
        </h1>
        <p className="mt-2 text-muted">{t("home.waiting")}</p>
      </section>

      <section className="overflow-hidden rounded-[var(--radius-card)] border border-accent/30 bg-[#11150c]">
        <div className="grid grid-cols-2">
          <div className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("home.portions")}</p>
            <p className="font-display text-5xl font-black tabular-nums text-accent">{totalPortions}</p>
          </div>
          <div className="border-l border-line p-5">
            <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted"><Coins className="size-3.5" />{t("wallet.credits")}</p>
            <p className="font-display text-5xl font-black tabular-nums">{number(profile.credits_balance)}</p>
          </div>
        </div>
        {wallet.length > 0 && (
          <div className="flex flex-wrap gap-2 px-5 pb-4">
            {wallet.map((w) => (
              <Link key={w.product.id} href={`/shop/${w.product.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-card px-3 py-1.5 text-xs font-semibold">
                <CupSoda className="size-3.5 text-accent" />{w.product.name} <span className="font-black text-accent">×{w.portions}</span>
              </Link>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 border-t border-line p-3">
          <Link href="/wallet" className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-accent font-display text-base font-black uppercase text-accent-ink animate-glow active:scale-[0.98]">
            <QrCode className="size-6" strokeWidth={2.5} /> {t("nav.myQr")}
          </Link>
          <Link href="/shop" className="flex h-16 items-center justify-center gap-2 rounded-2xl border border-line-2 bg-card font-display text-base font-black uppercase active:scale-[0.98]">
            <ShoppingBag className="size-5" /> {t("home.buy")}
          </Link>
        </div>
      </section>

      <section className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
        <div className="flex items-start justify-between p-5 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("home.bonusBalance")}</p>
            <p className="font-display text-4xl font-black tabular-nums">{number(profile.points_balance)}</p>
          </div>
          <LevelBadge name={lvl.current.name} color={lvl.current.color} />
        </div>
        <div className="px-5 pb-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-bg-2" role="progressbar" aria-valuenow={Math.round(lvl.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={t("home.progress")}>
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${lvl.progress * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted">
            {lvl.next ? t("home.toNext", { n: number(lvl.toNext), level: lvl.next.name.toUpperCase() }) : t("home.topLevel")}
          </p>
        </div>
        <div className="grid grid-cols-2 border-t border-line">
          <div className="border-r border-line p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("home.visits")}</p>
            <p className="font-display text-2xl font-black tabular-nums">{visits ?? 0}</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("home.rewardsReady")}</p>
            <p className="font-display text-2xl font-black tabular-nums">{readyRewards ?? 0}</p>
          </div>
        </div>
      </section>

      <section>
        <div className="grid grid-cols-3 gap-2">
          {[
            { href: "/discover", label: t("home.findVenues"), icon: Compass },
            { href: "/scan", label: t("home.checkIn"), icon: ScanLine },
            { href: "/rewards", label: t("home.myRewards"), icon: Gift },
          ].map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-card px-2 py-4 text-center text-[11px] font-bold uppercase tracking-wider active:scale-[0.98]">
              <Icon className="size-6 text-accent" />
              {label}
            </Link>
          ))}
        </div>
      </section>

      {featured && (
        <section>
          <SectionTitle>{t("home.featured")}</SectionTitle>
          <Link href={featuredVenue ? `/venues/${featuredVenue.id}` : "/rewards"} className="relative block overflow-hidden rounded-[var(--radius-card)] border border-accent/30 bg-[#11150c] p-6">
            <div aria-hidden className="absolute -right-16 -top-16 size-56 rounded-full bg-accent/20 blur-3xl" />
            <div aria-hidden className="absolute inset-y-0 right-0 w-1/2 opacity-[0.07]" style={{ backgroundImage: "repeating-linear-gradient(135deg,#C6FF45 0 3px,transparent 3px 16px)" }} />
            <div className="relative">
              <p className="text-[11px] font-black uppercase tracking-[0.25em] text-accent">{featuredVenue?.name ?? t("home.partnerVenues")}</p>
              <h3 className="mt-3 font-display text-4xl font-black uppercase leading-[0.9]">{featuredReward?.title ?? featured.name}</h3>
              <p className="mt-3 max-w-[16rem] text-sm text-text/75">
                {featured.first_platform_checkin_only ? t("home.featuredBody") : featured.description}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-wider">
                <span className="rounded-full bg-accent px-3 py-1.5 text-accent-ink">{featuredStatus}</span>
                {featured.ends_at && (
                  <span className="inline-flex items-center gap-1 text-muted"><Timer className="size-3.5" /> {timeLeft(featured.ends_at)}</span>
                )}
              </div>
              <span className="mt-6 inline-flex items-center gap-2 font-display text-sm font-black uppercase text-accent">
                {t("home.viewOffer")} <ArrowRight className="size-4" />
              </span>
            </div>
          </Link>
        </section>
      )}

      <section>
        <SectionTitle action={<Link href="/discover" className="text-xs font-bold uppercase tracking-wider text-accent">{t("common.seeAll")}</Link>}>
          {t("home.nearYou")}
        </SectionTitle>
        {venues.length ? (
          <NearbyVenues venues={venues} />
        ) : (
          <EmptyState title={t("home.venuesSoonTitle")} body={t("home.venuesSoonBody")} />
        )}
      </section>
    </div>
  );
}
