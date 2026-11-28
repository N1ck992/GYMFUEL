"use client";
import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui";

export function InviteShare({ link, code }: { link: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const text = `Join me on GYMFUEL CLUB — check in at partner gyms and get free rewards. Use my code ${code}:`;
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
        <Share2 className="size-5" /> Share invite
      </Button>
      <Button variant="secondary" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}
