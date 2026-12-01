"use client";
import { useActionState, useState } from "react";
import { saveProductAction } from "@/app/actions/admin-commerce";
import type { FormState } from "@/lib/forms";
import { ImageField } from "./image-field";
import { Alert, Button, Field, Input, Label, Spinner, Textarea } from "@/components/ui";
import type { Product } from "@/lib/types";
import { useI18n } from "@/i18n/client";

export function ProductForm({ product, venues, selected }: { product?: Product; venues: { id: string; name: string }[]; selected: string[] }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<FormState, FormData>(saveProductAction, undefined);
  const [allVenues, setAllVenues] = useState(product?.available_all_venues ?? true);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="md:col-span-2">
        {state?.error && <Alert>{state.error}</Alert>}
        {state?.message && <Alert tone="success">{state.message}</Alert>}
      </div>
      <Field label={t("f.name")} htmlFor="name"><Input id="name" name="name" defaultValue={product?.name} required maxLength={80} /></Field>
      <Field label={t("trainers.order")} htmlFor="sort_order"><Input id="sort_order" name="sort_order" type="number" min={0} defaultValue={product?.sort_order ?? 0} /></Field>
      <Field label={t("adminShop.jarPortions")} htmlFor="jar_portions" hint={t("adminShop.jarPortionsHint")}>
        <Input id="jar_portions" name="jar_portions" type="number" min={1} max={1000} defaultValue={product?.jar_portions ?? ""} />
      </Field>
      <div className="md:col-span-2"><Field label={t("f.description")} htmlFor="description"><Textarea id="description" name="description" defaultValue={product?.description} maxLength={1000} /></Field></div>
      <ImageField name="image_url" label={t("f.image")} defaultValue={product?.image_url} folder="products" />
      {!product && (
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-accent/30 bg-accent/5 p-4 md:col-span-2">
          <p className="col-span-2 text-sm font-semibold">{t("adminShop.firstPackage")}</p>
          <Field label={t("adminShop.portions")} htmlFor="first_portions"><Input id="first_portions" name="first_portions" type="number" min={1} defaultValue={1} /></Field>
          <Field label={t("adminShop.priceAzn")} htmlFor="first_price"><Input id="first_price" name="first_price" inputMode="decimal" placeholder="6" /></Field>
          <p className="col-span-2 text-xs text-muted">{t("adminShop.firstPackageHint")}</p>
        </div>
      )}
      <label className="flex items-center gap-3 self-end pb-3 text-sm font-semibold">
        <input type="checkbox" name="is_active" defaultChecked={product?.is_active ?? true} className="size-5 accent-[#C6FF45]" /> {t("common.active")}
      </label>
      <div className="md:col-span-2">
        <label className="flex items-center gap-3 text-sm font-semibold">
          <input type="checkbox" name="available_all_venues" checked={allVenues} onChange={(e) => setAllVenues(e.target.checked)} className="size-5 accent-[#C6FF45]" />
          {t("adminShop.availableAll")}
        </label>
        {!allVenues && (
          <div className="mt-3">
            <Label>{t("adminShop.chooseVenues")}</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {venues.map((v) => (
                <label key={v.id} className="flex items-center gap-3 rounded-xl border border-line-2 bg-bg-2 px-4 py-3 text-sm">
                  <input type="checkbox" name="venue_ids" value={v.id} defaultChecked={selected.includes(v.id)} className="size-5 accent-[#C6FF45]" /> {v.name}
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="md:col-span-2"><Button type="submit" size="lg" disabled={pending}>{pending ? <Spinner /> : t("adminShop.saveProduct")}</Button></div>
    </form>
  );
}
