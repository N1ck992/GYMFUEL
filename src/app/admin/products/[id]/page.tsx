import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { deletePackageAction, savePackageAction } from "@/app/actions/admin-commerce";
import { ProductForm } from "@/components/admin/product-form";
import { AdminHeader } from "@/components/admin/ui";
import { Button, Card, Input, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { Product, ProductPackage } from "@/lib/types";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminShop.product") };
}
export const dynamic = "force-dynamic";

export default async function AdminProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireRole(["super_admin"], `/admin/products/${id}`);
  const { t } = await getI18n();
  const isNew = id === "new";
  const [{ data: product }, { data: packages }, { data: venues }, { data: links }] = await Promise.all([
    isNew ? Promise.resolve({ data: null }) : supabase.from("products").select("*").eq("id", id).maybeSingle(),
    isNew ? Promise.resolve({ data: [] }) : supabase.from("product_packages").select("*").eq("product_id", id).order("sort_order").order("portions"),
    supabase.from("venues").select("id, name").order("name"),
    isNew ? Promise.resolve({ data: [] }) : supabase.from("product_venues").select("venue_id").eq("product_id", id),
  ]);
  if (!isNew && !product) notFound();
  const p = product as Product | null;

  return (
    <>
      <AdminHeader title={p ? p.name : t("adminShop.newProduct")} subtitle={t("adminShop.productSubtitle")} />
      <Card className="p-6">
        <ProductForm product={p ?? undefined} venues={venues ?? []} selected={(links ?? []).map((l) => l.venue_id as string)} />
      </Card>

      {p && (
        <section className="mt-8">
          <SectionTitle>{t("adminShop.packages")}</SectionTitle>
          <div className="space-y-2">
            {((packages ?? []) as ProductPackage[]).map((pk) => (
              <Card key={pk.id} className="p-3">
                <form action={savePackageAction} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[repeat(5,minmax(0,1fr))_auto_auto]">
                  <input type="hidden" name="id" value={pk.id} />
                  <input type="hidden" name="product_id" value={p.id} />
                  <label className="text-xs text-muted">{t("adminShop.portions")}<Input name="portions" type="number" min={1} defaultValue={pk.portions} required /></label>
                  <label className="text-xs text-muted">{t("adminShop.priceAzn")}<Input name="price_azn" inputMode="decimal" defaultValue={Number(pk.price_azn)} required /></label>
                  <label className="text-xs text-muted">{t("adminShop.label")}<Input name="label" defaultValue={pk.label} maxLength={60} placeholder="-10%" /></label>
                  <label className="text-xs text-muted">{t("trainers.order")}<Input name="sort_order" type="number" min={0} defaultValue={pk.sort_order} /></label>
                  <label className="flex items-center gap-2 pb-3 text-xs text-muted"><input type="checkbox" name="is_active" defaultChecked={pk.is_active} className="size-5 accent-[#C6FF45]" />{t("common.active")}</label>
                  <Button size="sm" variant="secondary">{t("common.saveChanges")}</Button>
                  <Button size="sm" variant="danger" formAction={deletePackageAction}>{t("admin.remove")}</Button>
                </form>
              </Card>
            ))}
            <Card className="border-dashed p-3">
              <form action={savePackageAction} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
                <input type="hidden" name="product_id" value={p.id} />
                <label className="text-xs text-muted">{t("adminShop.portions")}<Input name="portions" type="number" min={1} required /></label>
                <label className="text-xs text-muted">{t("adminShop.priceAzn")}<Input name="price_azn" inputMode="decimal" required /></label>
                <label className="text-xs text-muted">{t("adminShop.label")}<Input name="label" maxLength={60} placeholder="-10%" /></label>
                <label className="text-xs text-muted">{t("trainers.order")}<Input name="sort_order" type="number" min={0} defaultValue={(packages ?? []).length + 1} /></label>
                <label className="flex items-center gap-2 pb-3 text-xs text-muted"><input type="checkbox" name="is_active" defaultChecked className="size-5 accent-[#C6FF45]" />{t("common.active")}</label>
                <Button size="sm"><Plus className="size-4" /> {t("adminShop.add")}</Button>
              </form>
            </Card>
          </div>
        </section>
      )}
    </>
  );
}
