"use client";
import { useActionState, useState } from "react";
import { Camera } from "lucide-react";
import { updateProfileAction } from "@/app/actions/profile";
import type { FormState } from "@/lib/forms";
import { Avatar } from "@/components/brand";
import { Alert, Button, Field, Input, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { useI18n } from "@/i18n/client";

export function ProfileForm({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfileAction, undefined);
  const [avatar, setAvatar] = useState(profile.avatar_url ?? "");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fe = state?.fieldErrors ?? {};

  async function upload(file: File) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setUploadError(t("upload.type"));
    if (file.size > 2 * 1024 * 1024) return setUploadError(t("upload.size2"));
    setUploading(true);
    setUploadError(null);
    const supabase = createClient();
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${profile.id}/avatar-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
    setUploading(false);
    if (error) return setUploadError(t("upload.failed"));
    setAvatar(supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);
  }

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="avatar_url" value={avatar} />
      <div className="flex items-center gap-4">
        <Avatar url={avatar} first={profile.first_name} last={profile.last_name} className="size-20 text-2xl" />
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line-2 bg-card px-4 py-3 text-sm font-semibold">
          {uploading ? <Spinner className="size-4" /> : <Camera className="size-4" />} {t("profile.changePhoto")}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
      </div>
      {uploadError && <Alert>{uploadError}</Alert>}
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("f.firstName")} htmlFor="first_name" error={fe.first_name}><Input id="first_name" name="first_name" defaultValue={profile.first_name} required /></Field>
        <Field label={t("f.lastName")} htmlFor="last_name" error={fe.last_name}><Input id="last_name" name="last_name" defaultValue={profile.last_name} required /></Field>
      </div>
      <Field label={t("f.phone")} htmlFor="phone" error={fe.phone}><Input id="phone" name="phone" type="tel" defaultValue={profile.phone ?? ""} required /></Field>
      <Field label={t("f.email")} htmlFor="email" hint={t("profile.emailHint")}><Input id="email" value={profile.email} disabled /></Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending || uploading}>{pending ? <Spinner /> : t("common.saveChanges")}</Button>
    </form>
  );
}
