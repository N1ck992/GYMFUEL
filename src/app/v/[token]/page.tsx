import Link from "next/link";
import { AlertTriangle, ArrowLeft, Clock, Gift, MapPin } from "lucide-react";
import { Logo, VenueCover, VenueLogo } from "@/components/brand";
import { CheckInPanel } from "@/components/customer/check-in-panel";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getI18n } from "@/i18n/server";
import type { RewardType, VenueCategory } from "@/lib/types";

export async function generateMetadata() {
  return { title: (await getI18n()).t("checkin.metaTitle") };
}
export const dynamic = "force-dynamic";

type Preview = {
  ok: boolean;
  code?: string;
  authenticated: boolean;
  venue: { id: string; name: string; category: VenueCategory; address: string; city: string; description: string;
    logo_url: string | null; cover_url: string | null; opening_hours: string };
  points: number;
  gps_required: boolean;
  can_check_in: boolean;
  block: { code: string; next_available_at?: string } | null;
  rewards: { id: string; title: string; description: string; reward_type: RewardType; campaign_name: string | null; ends_at: string | null }[];
};

export default async function VenueCheckInPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { supabase, profile } = await getSession();
  const { t, category, rewardType, error: errorText, dateTime } = await getI18n();
  const { data } = await supabase.rpc("preview_venue", { p_code: decodeURIComponent(token) });
  const preview = data as Preview | null;
  const here = `/v/${token}`;
  const home = profile?.role === "staff" ? "/staff" : "/home";

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md px-5 pb-12 pt-[max(env(safe-area-inset-top),1rem)]">
      <div className="mb-5 flex items-center justify-between">
        <Link href={profile ? home : "/"} className="grid size-11 place-items-center rounded-full border border-line bg-card" aria-label={t("common.back")}>
          <ArrowLeft className="size-5" />
        </Link>
        <Logo size="sm" />
        <LanguageSwitcher />
      </div>

      {!preview?.ok ? (
        <Card className="p-8 text-center">
          <AlertTriangle className="mx-auto size-10 text-warning" />
          <h1 className="mt-4 font-display text-2xl font-black uppercase">{t("checkin.notRecognised")}</h1>
          <p className="mt-2 text-sm text-muted">{errorText(preview?.code ?? "INVALID_QR")}</p>
          <ButtonLink href={profile ? "/scan" : "/"} className="mt-6 w-full">{profile ? t("scan.again") : t("checkin.goToClub")}</ButtonLink>
        </Card>
      ) : (
        <div className="space-y-5 animate-rise">
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
            <VenueCover url={preview.venue.cover_url} category={preview.venue.category} name={preview.venue.name} label={category(preview.venue.category)} className="h-40 w-full" />
            <div className="flex gap-4 p-5">
              <VenueLogo url={preview.venue.logo_url} category={preview.venue.category} className="-mt-12 size-16 ring-4 ring-card" />
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-black uppercase leading-tight">{preview.venue.name}</h1>
                <p className="text-xs font-bold uppercase tracking-wider text-accent">{category(preview.venue.category)}</p>
                <p className="mt-2 flex items-center gap-1 text-sm text-muted"><MapPin className="size-4" />{preview.venue.address}, {preview.venue.city}</p>
                {preview.venue.opening_hours && <p className="mt-1 flex items-center gap-1 text-sm text-muted"><Clock className="size-4" />{preview.venue.opening_hours}</p>}
              </div>
            </div>
          </div>

          {preview.rewards.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">{t("checkin.rewardsHere")}</p>
              <div className="space-y-2">
                {preview.rewards.map((r) => (
                  <Card key={r.id} className="flex items-center gap-3 border-accent/25 p-4">
                    <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent"><Gift className="size-5" /></div>
                    <div className="min-w-0">
                      <p className="font-display font-black uppercase leading-tight">{r.title}</p>
                      <p className="text-xs text-muted">{r.campaign_name ?? rewardType(r.reward_type)}</p>
                    </div>
                    <Badge tone="accent" className="ml-auto shrink-0">{t("checkin.unlock")}</Badge>
                  </Card>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">{t("checkin.eligibility")}</p>
            </div>
          )}

          {!preview.authenticated ? (
            <Card className="p-5">
              <p className="font-display text-xl font-black uppercase">{t("checkin.earnHere", { n: preview.points })}</p>
              <p className="mt-1 text-sm text-muted">{t("checkin.anonBody")}</p>
              <div className="mt-5 space-y-3">
                <ButtonLink href={`/register?next=${encodeURIComponent(here)}`} size="lg" className="w-full">{t("auth.createAccount")}</ButtonLink>
                <ButtonLink href={`/login?next=${encodeURIComponent(here)}`} size="lg" variant="secondary" className="w-full">{t("auth.login")}</ButtonLink>
              </div>
            </Card>
          ) : profile?.role === "staff" ? (
            <Card className="p-5 text-sm text-muted">{t("checkin.staffCant")}</Card>
          ) : preview.block ? (
            <Card className="p-5">
              <p className="font-display text-xl font-black uppercase">{t("checkin.already")}</p>
              <p className="mt-1 text-sm text-muted">
                {errorText(preview.block.code)}
                {preview.block.next_available_at && <> {t("checkin.nextAt")} <span className="font-semibold text-text">{dateTime(preview.block.next_available_at)}</span>.</>}
              </p>
              <ButtonLink href="/home" variant="secondary" className="mt-5 w-full">{t("common.backHome")}</ButtonLink>
            </Card>
          ) : (
            <CheckInPanel code={decodeURIComponent(token)} points={preview.points} gpsRequired={preview.gps_required} venueName={preview.venue.name} />
          )}
        </div>
      )}
    </main>
  );
}
