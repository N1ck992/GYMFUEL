"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Gift, Minus, Plus, Search } from "lucide-react";
import { findRecipientAction, sharePortionsAction, type Recipient } from "@/app/actions/share";
import { Avatar } from "@/components/brand";
import { Alert, Button, Card, Field, Input, Spinner } from "@/components/ui";
import { useI18n } from "@/i18n/client";

const stepBtn = "grid size-11 shrink-0 place-items-center rounded-2xl border border-line-2 bg-card-2 text-text transition active:scale-95 disabled:opacity-40";

/** Give part of a jar to another member, found by phone number. */
export function SharePortions({ productId, productName, available }: { productId: string; productName: string; available: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState(1);
  const [who, setWho] = useState<Recipient | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [pending, start] = useTransition();

  if (available < 1) return null;
  const max = available;

  const find = () => start(async () => {
    setError(null); setDone(null); setWho(null);
    const r = await findRecipientAction(phone);
    if (!r.ok) setError(r.error ?? null); else setWho(r);
  });
  const send = () => start(async () => {
    if (!who?.phone) return;
    setError(null);
    const r = await sharePortionsAction({ productId, phone: who.phone, amount, requestId });
    if (!r.ok) return setError(r.error ?? null);
    setDone(r.message ?? null); setWho(null); setPhone(""); setAmount(1); setRequestId(crypto.randomUUID());
    router.refresh();
  });

  if (!open) {
    return (
      <div className="space-y-3">
        {done && <Alert tone="success">{done}</Alert>}
        <Button variant="secondary" size="lg" className="w-full" onClick={() => { setOpen(true); setDone(null); }}>
          <Gift className="size-5" /> {t("share.button")}
        </Button>
      </div>
    );
  }

  return (
    <Card className="space-y-4 p-5">
      <div>
        <p className="font-display text-lg font-black uppercase">{t("share.title")}</p>
        <p className="text-xs text-muted">{t("share.hint", { n: max })}</p>
      </div>
      {error && <Alert>{error}</Alert>}
      {done && <Alert tone="success">{done}</Alert>}

      <Field label={t("share.phone")} htmlFor="share-phone">
        <div className="flex gap-2">
          <Input id="share-phone" type="tel" inputMode="tel" autoComplete="off" placeholder="+994 50 123 45 67" value={phone}
            onChange={(e) => { setPhone(e.target.value); setWho(null); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); find(); } }} />
          <Button type="button" variant="secondary" className="shrink-0" disabled={pending || phone.trim().length < 7} onClick={find} aria-label={t("share.find")}>
            {pending && !who ? <Spinner /> : <Search className="size-4" />}
          </Button>
        </div>
      </Field>

      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <p className="text-sm font-semibold">{t("share.amount")}</p>
          <p className="font-display text-3xl font-black tabular-nums text-accent">
            {amount} <span className="text-sm font-bold text-muted">{t("share.of", { n: max })}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" className={stepBtn} onClick={() => setAmount((a) => Math.max(1, a - 1))} disabled={amount <= 1} aria-label="-1"><Minus className="size-5" /></button>
          <input type="range" min={1} max={max} step={1} value={Math.min(amount, max)} disabled={max <= 1}
            onChange={(e) => setAmount(Number(e.target.value))} aria-label={t("share.amount")}
            aria-valuetext={`${amount} / ${max}`}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-card-2 accent-[var(--color-accent)]"
            style={{ background: `linear-gradient(to right, var(--color-accent) ${max > 1 ? ((amount - 1) / (max - 1)) * 100 : 100}%, var(--color-card-2) 0)` }} />
          <button type="button" className={stepBtn} onClick={() => setAmount((a) => Math.min(max, a + 1))} disabled={amount >= max} aria-label="+1"><Plus className="size-5" /></button>
        </div>
        <div className="mt-1 flex justify-between px-[3.75rem] text-xs tabular-nums text-muted"><span>1</span><span>{max}</span></div>
      </div>

      {who && (
        <div className="space-y-3 rounded-2xl border border-accent/40 bg-accent/8 p-4">
          <div className="flex items-center gap-3">
            <Avatar url={who.avatar_url ?? null} first={who.first_name} last={who.last_initial} className="size-11" />
            <p className="text-sm">{t("share.confirm", { n: amount, product: productName, name: `${who.first_name} ${who.last_initial ? `${who.last_initial}.` : ""}` })}</p>
          </div>
          <Button size="lg" className="w-full" disabled={pending} onClick={send}>
            {pending ? <Spinner /> : <><Gift className="size-5" /> {t("share.send", { n: amount })}</>}
          </Button>
        </div>
      )}
      <button type="button" className="w-full text-center text-xs font-bold uppercase tracking-wider text-muted" onClick={() => { setOpen(false); setWho(null); setError(null); }}>
        {t("common.cancel")}
      </button>
    </Card>
  );
}
