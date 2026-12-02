"use client";
import { useActionState, useState } from "react";
import { CupSoda } from "lucide-react";
import { exchangePointsAction } from "@/app/actions/points";
import type { FormState } from "@/lib/forms";
import { Alert, Button, Select, Spinner } from "@/components/ui";
import { useI18n } from "@/i18n/client";

/** Spend points on a portion. A fresh request id per successful exchange keeps double taps safe. */
export function ExchangePoints({ products, price, balance }: { products: { id: string; name: string }[]; price: number; balance: number }) {
  const { t, number } = useI18n();
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const res = await exchangePointsAction(prev, fd);
    if (res?.message) setRequestId(crypto.randomUUID());
    return res;
  }, undefined);
  const enough = balance >= price;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="request_id" value={requestId} />
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="success">{state.message}</Alert>}
      {products.length > 1 ? (
        <Select name="product_id" aria-label={t("exchange.product")}>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      ) : products[0] ? <input type="hidden" name="product_id" value={products[0].id} /> : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending || !enough || !products.length}>
        {pending ? <Spinner /> : <><CupSoda className="size-5" /> {t("exchange.button", { n: number(price) })}</>}
      </Button>
      {!enough && <p className="text-center text-xs text-muted">{t("exchange.needMore", { n: number(price - balance) })}</p>}
    </form>
  );
}
