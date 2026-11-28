import Link from "next/link";
import { Activity, ArrowRight, Compass, Gift, ScanLine, Timer } from "lucide-react";
import { LevelBadge } from "@/components/brand";
import { NearbyVenues } from "@/components/customer/venue-list";
import { EmptyState, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLevels, getVenuesWithPromos, levelInfo } from "@/lib/data";
import { formatNumber, timeLeft } from "@/lib/format";

export const metadata = { title: "Home" };

export default async function HomePage() {
  const { supabase, profile } = await requireUser("/home");
  const nowIso = new Date().toISOString();
  const [levels, { venues, campaigns, rewards }, { count: visits }, { count: readyRewards }, { data: mine }] = await Promise.all([
    getLevels(supabase),
    getVenuesWithPromos(supabase),
    supabase.from("check_ins").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
    supabase.from("user_rewards").select("id", { count: "exact", head: true })
      .eq("user_id", profile.id).eq("status", "available").gt("expires_at", nowIso),
    supabase.from("user_rewards").select("id, reward_id, status, expires_at").eq("user_id", profile.id),
  ]);
  const lvl = levelInfo(profile, levels);

  // Featured: prefer the protein-shake style first-visit campaign, else the newest live campaign.
  const featured = campaigns.find((c) => c.first_platform_checkin_only) ?? campaigns[0];
  const featuredReward = featured ? rewards.find((r) => r.campaign_id === featured.id) : undefined;
  const featuredVenue = featured ? venues.find((v) => featured.venueIds.includes(v.id)) : undefined;
  const featuredMine = featuredReward ? (mine ?? []).find((m) => m.reward_id === featuredReward.id) : undefined;
  const featuredStatus = !featuredMine
    ? "Unlock on check-in"
    : featuredMine.status === "redeemed"
      ? "Redeemed"
      : new Date(featuredMine.expires_at) < new Date()
        ? "Expired"
        : "Ready to redeem";

  return (
    <div className="space-y-8">
      <section className="animate-rise">
        <h1 className="font-display text-[2.6rem] font-black uppercase leading-[0.9]">Ready to<br />train{profile.first_name ? `, ${profile.first_name}` : ""}?</h1>
        <p className="mt-2 text-muted">Your rewards are waiting.</p>
      </section>

      <section className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
        <div className="flex items-start justify-between p-5 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Points balance</p>
            <p className="font-display text-5xl font-black tabular-nums text-accent">{formatNumber(profile.points_balance)}</p>
          </div>
          <LevelBadge name={lvl.current.name} color={lvl.current.color} />
        </div>
        <div className="px-5 pb-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-bg-2" role="progressbar" aria-valuenow={Math.round(lvl.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to next level">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${lvl.progress * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted">
            {lvl.next ? <>{formatNumber(lvl.toNext)} pts to <span className="font-bold text-text">{lvl.next.name.toUpperCase()}</span></> : "Top level reached"}
          </p>
        </div>
        <div className="grid grid-cols-2 border-t border-line">
          <div className="border-r border-line p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Total visits</p>
            <p className="font-display text-2xl font-black tabular-nums">{visits ?? 0}</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Rewards ready</p>
            <p className="font-display text-2xl font-black tabular-nums">{readyRewards ?? 0}</p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <Link href="/scan" className="flex h-20 items-center justify-center gap-3 rounded-[var(--radius-card)] bg-accent font-display text-xl font-black uppercase tracking-wide text-accent-ink animate-glow active:scale-[0.98]">
          <ScanLine className="size-7" strokeWidth={2.5} /> Scan QR code
        </Link>
        <div className="grid grid-cols-3 gap-2">
          {[
            { href: "/discover", label: "Find venues", icon: Compass },
            { href: "/rewards", label: "My rewards", icon: Gift },
            { href: "/activity", label: "My activity", icon: Activity },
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
          <SectionTitle>Featured offer</SectionTitle>
          <Link href={featuredVenue ? `/venues/${featuredVenue.id}` : "/rewards"} className="relative block overflow-hidden rounded-[var(--radius-card)] border border-accent/30 bg-[#11150c] p-6">
            <div aria-hidden className="absolute -right-16 -top-16 size-56 rounded-full bg-accent/20 blur-3xl" />
            <div aria-hidden className="absolute inset-y-0 right-0 w-1/2 opacity-[0.07]" style={{ backgroundImage: "repeating-linear-gradient(135deg,#C6FF45 0 3px,transparent 3px 16px)" }} />
            <div className="relative">
              <p className="text-[11px] font-black uppercase tracking-[0.25em] text-accent">{featuredVenue?.name ?? "Partner venues"}</p>
              <h3 className="mt-3 font-display text-4xl font-black uppercase leading-[0.9]">{featuredReward?.title ?? featured.name}</h3>
              <p className="mt-3 max-w-[16rem] text-sm text-text/75">
                {featured.first_platform_checkin_only ? "Check in at a participating fitness bar and unlock your reward." : featured.description}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-wider">
                <span className="rounded-full bg-accent px-3 py-1.5 text-accent-ink">{featuredStatus}</span>
                {featured.ends_at && (
                  <span className="inline-flex items-center gap-1 text-muted"><Timer className="size-3.5" /> {timeLeft(featured.ends_at)}</span>
                )}
              </div>
              <span className="mt-6 inline-flex items-center gap-2 font-display text-sm font-black uppercase text-accent">
                View offer <ArrowRight className="size-4" />
              </span>
            </div>
          </Link>
        </section>
      )}

      <section>
        <SectionTitle action={<Link href="/discover" className="text-xs font-bold uppercase tracking-wider text-accent">See all</Link>}>
          Available near you
        </SectionTitle>
        {venues.length ? (
          <NearbyVenues venues={venues} />
        ) : (
          <EmptyState title="Venues coming soon" body="Partner venues will appear here as they join GYMFUEL CLUB." />
        )}
      </section>
    </div>
  );
}
