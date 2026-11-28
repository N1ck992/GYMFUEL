"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Avatar } from "@/components/brand";
import { ImageField } from "@/components/admin/image-field";
import { Alert, Button, Card, Field, Input, Spinner, Textarea } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";
import type { Trainer } from "@/lib/types";

type Draft = { id?: string; name: string; specialty: string; bio: string; instagram: string; photo_url: string; is_active: boolean; sort_order: number };
const empty: Draft = { name: "", specialty: "", bio: "", instagram: "", photo_url: "", is_active: true, sort_order: 0 };

/** Add / edit / remove trainers of a venue (super admins and venue managers; enforced by RLS). */
export function TrainersManager({ venueId, trainers }: { venueId: string; trainers: Trainer[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const supabase = createClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(form: FormData) {
    if (!draft) return;
    setBusy(true);
    setError(null);
    const row = {
      venue_id: venueId,
      name: String(form.get("name") ?? "").trim(),
      specialty: String(form.get("specialty") ?? "").trim(),
      bio: String(form.get("bio") ?? "").trim(),
      instagram: String(form.get("instagram") ?? "").trim().replace(/^@/, "") || null,
      photo_url: String(form.get("photo_url") ?? "").trim() || null,
      is_active: form.get("is_active") === "on",
      sort_order: Number(form.get("sort_order") ?? 0) || 0,
    };
    if (row.name.length < 2) { setBusy(false); return setError(t("v.required")); }
    const { error: dbError } = draft.id
      ? await supabase.from("trainers").update(row).eq("id", draft.id)
      : await supabase.from("trainers").insert(row);
    setBusy(false);
    if (dbError) return setError(dbError.message);
    setDraft(null);
    router.refresh();
  }

  async function remove(id: string) {
    if (!confirm(t("trainers.confirmDelete"))) return;
    await supabase.from("trainers").delete().eq("id", id);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {trainers.length > 0 && (
        <Card className="divide-y divide-line">
          {trainers.map((tr) => {
            const [first, ...rest] = tr.name.split(" ");
            return (
              <div key={tr.id} className="flex items-center gap-3 p-3">
                <Avatar url={tr.photo_url} first={first} last={rest.join(" ")} className="size-11 text-sm" />
                <div className="min-w-0 flex-1">
                  <p className={tr.is_active ? "truncate font-semibold" : "truncate font-semibold text-muted line-through"}>{tr.name}</p>
                  <p className="truncate text-xs text-muted">
                    {tr.specialty}{tr.rating_count > 0 && <> · <Star className="inline size-3 fill-accent text-accent" /> {Number(tr.rating_avg).toFixed(1)} ({tr.rating_count})</>}
                  </p>
                </div>
                <button onClick={() => setDraft({ id: tr.id, name: tr.name, specialty: tr.specialty, bio: tr.bio, instagram: tr.instagram ?? "", photo_url: tr.photo_url ?? "", is_active: tr.is_active, sort_order: tr.sort_order })}
                  className="grid size-10 place-items-center text-muted hover:text-text" aria-label={t("reviews.edit")}><Pencil className="size-4" /></button>
                <button onClick={() => remove(tr.id)} className="grid size-10 place-items-center text-muted hover:text-error" aria-label={t("admin.remove")}><Trash2 className="size-4" /></button>
              </div>
            );
          })}
        </Card>
      )}

      {draft ? (
        <Card className="p-4">
          <form action={save} className="space-y-3">
            {error && <Alert>{error}</Alert>}
            <Field label={t("f.name")} htmlFor="tr_name"><Input id="tr_name" name="name" defaultValue={draft.name} maxLength={80} required /></Field>
            <Field label={t("trainers.specialty")} htmlFor="tr_spec"><Input id="tr_spec" name="specialty" defaultValue={draft.specialty} maxLength={120} /></Field>
            <Field label={t("trainers.bio")} htmlFor="tr_bio"><Textarea id="tr_bio" name="bio" defaultValue={draft.bio} maxLength={1500} /></Field>
            <Field label="Instagram" htmlFor="tr_ig"><Input id="tr_ig" name="instagram" defaultValue={draft.instagram} maxLength={60} placeholder="@username" /></Field>
            <ImageField name="photo_url" label={t("trainers.photo")} defaultValue={draft.photo_url} folder="trainers" />
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="is_active" defaultChecked={draft.is_active} className="size-5 accent-[#C6FF45]" /> {t("common.active")}</label>
              <Input name="sort_order" type="number" defaultValue={draft.sort_order} className="w-24" aria-label={t("trainers.order")} />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy} className="flex-1">{busy ? <Spinner /> : t("common.saveChanges")}</Button>
              <Button type="button" variant="ghost" onClick={() => setDraft(null)}>{t("common.cancel")}</Button>
            </div>
          </form>
        </Card>
      ) : (
        <Button variant="secondary" className="w-full" onClick={() => { setError(null); setDraft({ ...empty, sort_order: trainers.length + 1 }); }}>
          <Plus className="size-4" /> {t("trainers.add")}
        </Button>
      )}
    </div>
  );
}
