import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, AtSign, MapPin } from "lucide-react";
import { Avatar } from "@/components/brand";
import { Reviews } from "@/components/reviews/reviews";
import { Stars } from "@/components/reviews/stars";
import { Card, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import type { Review, Trainer } from "@/lib/types";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("trainers.one") };
}

export default async function TrainerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser(`/trainers/${id}`);
  const { t } = await getI18n();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: trainer } = await supabase.from("trainers").select("*, venue:venues(id, name, address)").eq("id", id).maybeSingle();
  if (!trainer) notFound();
  const tr = trainer as Trainer & { venue: { id: string; name: string; address: string } | null };
  const [{ data: reviews }, { data: canReview }] = await Promise.all([
    supabase.rpc("get_trainer_reviews", { p_trainer_id: tr.id, p_limit: 30 }),
    supabase.rpc("can_review_venue", { p_venue: tr.venue_id }),
  ]);
  const [first, ...rest] = tr.name.split(" ");

  return (
    <div className="space-y-6">
      {tr.venue && <Link href={`/venues/${tr.venue.id}`} className="inline-flex items-center gap-2 text-sm font-semibold text-muted"><ArrowLeft className="size-4" /> {tr.venue.name}</Link>}
      <section className="flex flex-col items-center text-center">
        <Avatar url={tr.photo_url} first={first} last={rest.join(" ")} className="size-28 text-3xl ring-4 ring-accent/30" />
        <h1 className="mt-4 font-display text-3xl font-black uppercase leading-none">{tr.name}</h1>
        {tr.specialty && <p className="mt-2 text-sm font-bold uppercase tracking-wider text-accent">{tr.specialty}</p>}
        <div className="mt-3 flex items-center gap-2">
          <Stars value={tr.rating_avg} size="md" />
          <span className="text-sm font-bold">{tr.rating_count > 0 ? Number(tr.rating_avg).toFixed(1) : "—"}</span>
          <span className="text-sm text-muted">· {t("reviews.count", { n: tr.rating_count })}</span>
        </div>
      </section>

      {(tr.bio || tr.venue || tr.instagram) && (
        <Card className="divide-y divide-line text-sm">
          {tr.bio && <p className="whitespace-pre-line p-4 leading-relaxed text-text/90">{tr.bio}</p>}
          {tr.venue && (
            <Link href={`/venues/${tr.venue.id}`} className="flex items-center gap-3 p-4"><MapPin className="size-5 text-accent" />{tr.venue.name} · {tr.venue.address}</Link>
          )}
          {tr.instagram && (
            <a href={`https://instagram.com/${tr.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-4">
              <AtSign className="size-5 text-accent" />{tr.instagram.replace(/^@/, "")}
            </a>
          )}
        </Card>
      )}

      <section>
        <SectionTitle>{t("reviews.titleCount", { n: tr.rating_count })}</SectionTitle>
        <Reviews kind="trainer" targetId={tr.id} reviews={(reviews ?? []) as Review[]} canReview={!!canReview} />
      </section>
    </div>
  );
}
