import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, ExternalLink, Gift, MapPin, Phone, ScanLine } from "lucide-react";
import { VenueCover, VenueLogo } from "@/components/brand";
import { RewardCard } from "@/components/customer/reward-card";
import { ButtonLink, Card, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getVenuesWithPromos } from "@/lib/data";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("venue.metaTitle") };
}

export default async function VenuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser(`/venues/${id}`);
  const { t, category, date } = await getI18n();
  const { venues, campaigns, rewards } = await getVenuesWithPromos(supabase);
  const venue = venues.find((v) => v.id === id);
  if (!venue) notFound();
  const { data: settings } = await supabase.from("platform_settings").select("checkin_points, checkin_cooldown_hours, checkin_rule").single();
  const venueCampaigns = campaigns.filter((c) => c.venueIds.includes(venue.id));
  const venueRewards = rewards.filter((r) =>
    r.unlock_method === "checkin"
      ? r.campaign_id ? venueCampaigns.some((c) => c.id === r.campaign_id) : r.venue_id === venue.id
      : r.venue_id === venue.id,
  );
  const points = venue.checkin_points_override ?? settings?.checkin_points ?? 10;
  const mapUrl = venue.latitude != null && venue.longitude != null
    ? `https://www.google.com/maps/search/?api=1&query=${venue.latitude},${venue.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venue.address}, ${venue.city}`)}`;

  return (
    <div className="space-y-6">
      <Link href="/discover" className="inline-flex items-center gap-2 text-sm font-semibold text-muted"><ArrowLeft className="size-4" /> {t("nav.discover")}</Link>
      <div className="-mx-5 overflow-hidden">
        <VenueCover url={venue.cover_url} category={venue.category} name={venue.name} label={category(venue.category)} className="h-56 w-full" />
      </div>
      <div className="-mt-14 flex items-end gap-4">
        <VenueLogo url={venue.logo_url} category={venue.category} className="size-20 ring-4 ring-bg" />
        <div className="min-w-0 pb-1">
          <p className="text-xs font-bold uppercase tracking-wider text-accent">{category(venue.category)}</p>
          <h1 className="font-display text-3xl font-black uppercase leading-none">{venue.name}</h1>
        </div>
      </div>
      {venue.description && <p className="text-muted">{venue.description}</p>}

      <Card className="divide-y divide-line text-sm">
        <a href={mapUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-4">
          <MapPin className="size-5 text-accent" /><span className="flex-1">{venue.address}, {venue.city}</span><ExternalLink className="size-4 text-muted" />
        </a>
        {venue.opening_hours && <div className="flex items-center gap-3 p-4"><Clock className="size-5 text-accent" />{venue.opening_hours}</div>}
        {venue.phone && <a href={`tel:${venue.phone.replace(/\s/g, "")}`} className="flex items-center gap-3 p-4"><Phone className="size-5 text-accent" />{venue.phone}</a>}
      </Card>

      {venueCampaigns.length > 0 && (
        <section>
          <SectionTitle>{t("venue.campaigns")}</SectionTitle>
          <div className="space-y-3">
            {venueCampaigns.map((c) => (
              <div key={c.id} className="relative overflow-hidden rounded-[var(--radius-card)] border border-accent/30 bg-[#11150c] p-5">
                <div aria-hidden className="absolute -right-10 -top-10 size-36 rounded-full bg-accent/15 blur-2xl" />
                <p className="relative font-display text-2xl font-black uppercase leading-none">{c.name}</p>
                <p className="relative mt-2 text-sm text-text/75">{c.description}</p>
                {c.ends_at && <p className="relative mt-3 text-xs font-bold uppercase tracking-wider text-warning">{t("rewards.ends", { date: date(c.ends_at) })}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionTitle>{t("nav.rewards")}</SectionTitle>
        {venueRewards.length ? (
          <div className="space-y-3">
            {venueRewards.map((r) => (
              <RewardCard key={r.id} title={r.title} description={r.description} type={r.reward_type} imageUrl={r.image_url}
                status={r.unlock_method === "points" ? "AVAILABLE" : "LOCKED"}
                meta={r.unlock_method === "points" ? t("venue.costPoints", { n: r.points_cost }) : r.eligibility_note || t("venue.unlockCheckin")} />
            ))}
          </div>
        ) : (
          <Card className="flex items-center gap-3 p-4 text-sm text-muted"><Gift className="size-5" />{t("venue.noRewards")}</Card>
        )}
      </section>

      <section>
        <SectionTitle>{t("venue.howTo")}</SectionTitle>
        <Card className="p-5">
          <ol className="space-y-3 text-sm">
            <li><span className="mr-2 font-display font-black text-accent">01</span>{t("venue.step1")}</li>
            <li><span className="mr-2 font-display font-black text-accent">02</span>{t("venue.step2")}</li>
            <li><span className="mr-2 font-display font-black text-accent">03</span>{t("venue.step3", { n: points })}</li>
          </ol>
          <p className="mt-4 text-xs text-muted">
            {settings?.checkin_rule === "calendar_day" ? t("venue.rulePerDay") : t("venue.rulePerHours", { n: settings?.checkin_cooldown_hours ?? 24 })}
          </p>
          <ButtonLink href="/scan" size="lg" className="mt-5 w-full"><ScanLine className="size-5" /> {t("home.scan")}</ButtonLink>
        </Card>
      </section>
    </div>
  );
}
