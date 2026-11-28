"use client";
import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui";
import { useI18n } from "@/i18n/client";

export function InviteShare({ link, code }: { link: string; code: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const text = t("invite.shareText", { code });
  return (
    <div className="mt-6 grid gap-3">
      <Button size="lg" onClick={async () => {
        if (navigator.share) {
          try { await navigator.share({ title: "GYMFUEL CLUB", text, url: link }); } catch { /* cancelled */ }
        } else {
          await navigator.clipboard.writeText(`${text} ${link}`);
          setCopied(true);
        }
      }}>
        <Share2 className="size-5" /> {t("invite.share")}
      </Button>
      <Button variant="secondary" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? t("common.copied") : t("invite.copyLink")}
      </Button>
    </div>
  );
}
