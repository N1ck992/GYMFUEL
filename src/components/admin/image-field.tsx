"use client";
import { useState } from "react";
import { ImageUp, X } from "lucide-react";
import { Input, Label, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";

/** URL field with optional upload to the public `media` bucket (super admin only via storage policy). */
export function ImageField({ name, label, defaultValue, folder }: { name: string; label: string; defaultValue?: string | null; folder: string }) {
  const { t } = useI18n();
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return setError(t("upload.typeSvg"));
    if (file.size > 5 * 1024 * 1024) return setError(t("upload.size5"));
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("media").upload(path, file, { contentType: file.type });
    setBusy(false);
    if (error) return setError(t("upload.failed"));
    setUrl(supabase.storage.from("media").getPublicUrl(path).data.publicUrl);
  }

  return (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <div className="flex gap-2">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="size-12 shrink-0 rounded-xl border border-line-2 object-cover" />
        )}
        <Input id={name} name={name} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        {url && (
          <button type="button" onClick={() => setUrl("")} className="grid size-12 shrink-0 place-items-center rounded-xl border border-line-2 text-muted" aria-label={t("upload.remove")}><X className="size-4" /></button>
        )}
        <label className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-xl border border-line-2 bg-card-2" aria-label={t("upload.upload", { label })}>
          {busy ? <Spinner className="size-4" /> : <ImageUp className="size-5" />}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
      </div>
      {error && <p className="mt-1.5 text-xs text-error">{error}</p>}
    </div>
  );
}
