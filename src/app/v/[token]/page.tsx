import Link from "next/link";
import { AlertTriangle, ArrowLeft, Clock, Gift, MapPin } from "lucide-react";
import { Logo, VenueCover, VenueLogo } from "@/components/brand";
import { CheckInPanel } from "@/components/customer/check-in-panel";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { CATEGORY_LABELS, errorMessage, formatDateTime, REWARD_TYPE_LABELS } from "@/lib/format";
import type { RewardType, VenueCategory } from "@/lib/types";

export const metadata = { title: "Check in" };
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
  const { data } = await supabase.rpc("preview_venue", { p_code: decodeURIComponent(token) });
  const preview = data as Preview | null;
  const here = `/v/${token}`;
  const home = profile?.role === "staff" ? "/staff" : "/home";

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md px-5 pb-12 pt-[max(env(safe-area-inset-top),1rem)]">
      <div className="mb-5 flex items-center justify-between">
        <Link href={profile ? home : "/"} className="grid size-11 place-items-center rounded-full border border-line bg-card" aria-label="Back">
          <ArrowLeft className="size-5" />
        </Link>
        <Logo size="sm" />
        <span className="size-11" />
      </div>

      {!preview?.ok ? (
        <Card className="p-8 text-center">
          <AlertTriangle className="mx-auto size-10 text-warning" />
          <h1 className="mt-4 font-display text-2xl font-black uppercase">Code not recognised</h1>
          <p className="mt-2 text-sm text-muted">{errorMessage(preview?.code ?? "INVALID_QR")}</p>
          <ButtonLink href={profile ? "/scan" : "/"} className="mt-6 w-full">{profile ? "Scan again" : "Go to GYMFUEL CLUB"}</ButtonLink>
        </Card>
      ) : (
        <div className="space-y-5 animate-rise">
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
            <VenueCover url={preview.venue.cover_url} category={preview.venue.category} name={preview.venue.name} className="h-40 w-full" />
            <div className="flex gap-4 p-5">
              <VenueLogo url={preview.venue.logo_url} category={preview.venue.category} className="-mt-12 size-16 ring-4 ring-card" />
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-black uppercase leading-tight">{preview.venue.name}</h1>
                <p className="text-xs font-bold uppercase tracking-wider text-accent">{CATEGORY_LABELS[preview.venue.category]}</p>
                <p className="mt-2 flex items-center gap-1 text-sm text-muted"><MapPin className="size-4" />{preview.venue.address}, {preview.venue.city}</p>
                {preview.venue.opening_hours && <p className="mt-1 flex items-center gap-1 text-sm text-muted"><Clock className="size-4" />{preview.venue.opening_hours}</p>}
              </div>
            </div>
          </div>

          {preview.rewards.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">Rewards at this venue</p>
              <div className="space-y-2">
                {preview.rewards.map((r) => (
                  <Card key={r.id} className="flex items-center gap-3 border-accent/25 p-4">
                    <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent"><Gift className="size-5" /></div>
                    <div className="min-w-0">
                      <p className="font-display font-black uppercase leading-tight">{r.title}</p>
                      <p className="text-xs text-muted">{r.campaign_name ?? REWARD_TYPE_LABELS[r.reward_type]}</p>
                    </div>
                    <Badge tone="accent" className="ml-auto shrink-0">Unlock</Badge>
                  </Card>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Eligibility is confirmed when you check in.</p>
            </div>
          )}

          {!preview.authenticated ? (
            <Card className="p-5">
              <p className="font-display text-xl font-black uppercase">Earn {preview.points} points here</p>
              <p className="mt-1 text-sm text-muted">Create a free account or log in to check in and unlock rewards.</p>
              <div className="mt-5 space-y-3">
                <ButtonLink href={`/register?next=${encodeURIComponent(here)}`} size="lg" className="w-full">Create account</ButtonLink>
                <ButtonLink href={`/login?next=${encodeURIComponent(here)}`} size="lg" variant="secondary" className="w-full">Log in</ButtonLink>
              </div>
            </Card>
          ) : profile?.role === "staff" ? (
            <Card className="p-5 text-sm text-muted">Staff accounts can&apos;t check in. Use a customer account.</Card>
          ) : preview.block ? (
            <Card className="p-5">
              <p className="font-display text-xl font-black uppercase">Already checked in</p>
              <p className="mt-1 text-sm text-muted">
                {errorMessage(preview.block.code)}
                {preview.block.next_available_at && <> Next check-in: <span className="font-semibold text-text">{formatDateTime(preview.block.next_available_at)}</span>.</>}
              </p>
              <ButtonLink href="/home" variant="secondary" className="mt-5 w-full">Back to home</ButtonLink>
            </Card>
          ) : (
            <CheckInPanel code={decodeURIComponent(token)} points={preview.points} gpsRequired={preview.gps_required} venueName={preview.venue.name} />
          )}
        </div>
      )}
    </main>
  );
}
