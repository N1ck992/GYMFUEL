"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Star, Trash2 } from "lucide-react";
import { clsx } from "clsx";
import { Avatar } from "@/components/brand";
import { Stars } from "./stars";
import { Alert, Button, Card, EmptyState, Spinner, Textarea } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";
import type { Review } from "@/lib/types";

/** Review list + write/edit form for a venue or a trainer. */
export function Reviews({ kind, targetId, reviews, canReview }: {
  kind: "venue" | "trainer"; targetId: string; reviews: Review[]; canReview: boolean;
}) {
  const { t, error: errorText, date } = useI18n();
  const router = useRouter();
  const mine = reviews.find((r) => r.is_mine);
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [comment, setComment] = useState(mine?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();

  async function submit() {
    if (rating < 1) return setError(t("reviews.pickRating"));
    setBusy(true);
    setError(null);
    const { data } = kind === "venue"
      ? await supabase.rpc("submit_venue_review", { p_venue_id: targetId, p_rating: rating, p_comment: comment })
      : await supabase.rpc("submit_trainer_review", { p_trainer_id: targetId, p_rating: rating, p_comment: comment });
    setBusy(false);
    const res = data as { ok: boolean; code?: string } | null;
    if (!res?.ok) return setError(errorText(res?.code));
    setEditing(false);
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    await supabase.rpc("delete_my_review", { p_kind: kind, p_target: targetId });
    setBusy(false);
    setRating(0);
    setComment("");
    router.refresh();
  }

  const showForm = canReview && (!mine || editing);

  return (
    <div className="space-y-3">
      {showForm && (
        <Card className="p-4">
          <p className="text-sm font-bold">{mine ? t("reviews.editYours") : kind === "venue" ? t("reviews.rateVenue") : t("reviews.rateTrainer")}</p>
          <div className="mt-3 flex gap-1" role="radiogroup" aria-label={t("reviews.rating")}>
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i}`} onClick={() => setRating(i)}
                className="grid size-11 place-items-center rounded-xl active:scale-90">
                <Star className={clsx("size-8", i <= rating ? "fill-accent text-accent" : "text-line-2")} strokeWidth={1.6} />
              </button>
            ))}
          </div>
          <Textarea className="mt-3" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000}
            placeholder={t("reviews.placeholder")} aria-label={t("reviews.comment")} />
          {error && <div className="mt-3"><Alert>{error}</Alert></div>}
          <div className="mt-3 flex gap-2">
            <Button onClick={submit} disabled={busy} className="flex-1">{busy ? <Spinner /> : t("reviews.publish")}</Button>
            {mine && <Button variant="ghost" onClick={() => setEditing(false)}>{t("common.cancel")}</Button>}
          </div>
        </Card>
      )}
      {!canReview && !mine && (
        <p className="rounded-2xl border border-dashed border-line-2 p-4 text-sm text-muted">{t("reviews.visitFirst")}</p>
      )}

      {reviews.length === 0 ? (
        <EmptyState title={t("reviews.emptyTitle")} body={t("reviews.emptyBody")} />
      ) : (
        <ul className="space-y-2">
          {reviews.map((r) => (
            <li key={r.id}>
              <Card className={clsx("p-4", r.is_mine && "border-accent/30")}>
                <div className="flex items-center gap-3">
                  <Avatar url={r.avatar_url} first={r.author} className="size-9 text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{r.author}{r.is_mine && <span className="ml-1.5 text-xs font-semibold text-accent">· {t("reviews.you")}</span>}</p>
                    <div className="flex items-center gap-2"><Stars value={r.rating} /><span className="text-xs text-muted">{date(r.updated_at)}</span></div>
                  </div>
                  {r.is_mine && !editing && (
                    <div className="flex gap-1">
                      <button onClick={() => { setEditing(true); setRating(r.rating); setComment(r.comment); }} className="grid size-9 place-items-center rounded-lg text-muted hover:text-text" aria-label={t("reviews.edit")}><Pencil className="size-4" /></button>
                      <button onClick={remove} disabled={busy} className="grid size-9 place-items-center rounded-lg text-muted hover:text-error" aria-label={t("reviews.delete")}><Trash2 className="size-4" /></button>
                    </div>
                  )}
                </div>
                {r.comment && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-text/90">{r.comment}</p>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
