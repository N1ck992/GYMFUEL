import { Plus } from "lucide-react";
import { deleteCreditPackageAction, saveCreditPackageAction } from "@/app/actions/admin-commerce";
import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { ProductImage } from "@/components/shop/product-image";
import { Badge, Button, ButtonLink, Card, Input, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatAzn } from "@/lib/commerce";
import type { CreditPackage, Product, ProductPackage } from "@/lib/types";
import { getI18n } from "@/i18n/server";
import type { I18n } from "@/i18n/translate";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.products") };
}
export const dynamic = "force-dynamic";

export default async function AdminProducts() {
  const { supabase } = await requireRole(["super_admin"], "/admin/products");
  const { t } = await getI18n();
  const [{ data: products }, { data: packages }, { data: credits }, { data: balances }] = await Promise.all([
    supabase.from("products").select("*").order("sort_order").order("name"),
    supabase.from("product_packages").select("*").order("portions"),
    supabase.from("credit_packages").select("*").order("sort_order").order("credits"),
    supabase.from("product_balances").select("product_id, portions"),
  ]);
  const outstanding = (id: string) => (balances ?? []).filter((b) => b.product_id === id).reduce((s, b) => s + b.portions, 0);

  return (
    <>
      <AdminHeader title={t("adminNav.products")} subtitle={t("adminShop.subtitle")}
        action={<ButtonLink href="/admin/products/new"><Plus className="size-4" /> {t("adminShop.newProduct")}</ButtonLink>} />
      <Table head={[t("adminShop.product"), t("adminShop.packages"), t("adminShop.where"), t("adminShop.outstanding"), t("admin.colStatus")]} empty={!products?.length}>
        {((products ?? []) as Product[]).map((p) => (
          <tr key={p.id}>
            <Td><div className="flex items-center gap-3"><ProductImage url={p.image_url} name={p.name} className="size-10 rounded-lg" /><RowLink href={`/admin/products/${p.id}`}>{p.name}</RowLink></div></Td>
            <Td className="text-muted">{((packages ?? []) as ProductPackage[]).filter((x) => x.product_id === p.id && x.is_active).map((x) => `${x.portions} → ${formatAzn(Number(x.price_azn))}`).join(" · ") || "—"}</Td>
            <Td>{p.available_all_venues ? t("adminShop.allVenues") : t("adminShop.selectedVenues")}</Td>
            <Td className="tabular-nums">{outstanding(p.id)}</Td>
            <Td><Badge tone={p.is_active ? "success" : "muted"}>{p.is_active ? t("common.active") : t("common.inactive")}</Badge></Td>
          </tr>
        ))}
      </Table>

      <section className="mt-10">
        <SectionTitle>{t("adminShop.creditPackages")}</SectionTitle>
        <p className="-mt-1 mb-3 text-sm text-muted">{t("adminShop.creditsHint")}</p>
        <div className="space-y-2">
          {((credits ?? []) as CreditPackage[]).map((c) => (
            <Card key={c.id} className="p-3">
              <form action={saveCreditPackageAction} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[repeat(5,minmax(0,1fr))_auto_auto]">
                <input type="hidden" name="id" value={c.id} />
                <CreditFields c={c} t={t} />
                <Button size="sm" variant="secondary">{t("common.saveChanges")}</Button>
                <Button size="sm" variant="danger" formAction={deleteCreditPackageAction}>{t("admin.remove")}</Button>
              </form>
            </Card>
          ))}
          <Card className="border-dashed p-3">
            <form action={saveCreditPackageAction} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
              <CreditFields t={t} />
              <Button size="sm"><Plus className="size-4" /> {t("adminShop.add")}</Button>
            </form>
          </Card>
        </div>
      </section>
    </>
  );
}

function CreditFields({ c, t }: { c?: CreditPackage; t: I18n["t"] }) {
  return (
    <>
      <label className="text-xs text-muted">{t("adminShop.credits")}<Input name="credits" type="number" min={1} defaultValue={c?.credits ?? ""} required /></label>
      <label className="text-xs text-muted">{t("adminShop.bonus")}<Input name="bonus_credits" type="number" min={0} defaultValue={c?.bonus_credits ?? 0} /></label>
      <label className="text-xs text-muted">{t("adminShop.priceAzn")}<Input name="price_azn" inputMode="decimal" defaultValue={c ? Number(c.price_azn) : ""} required /></label>
      <label className="text-xs text-muted">{t("adminShop.label")}<Input name="label" defaultValue={c?.label ?? ""} maxLength={60} /></label>
      <label className="flex items-center gap-2 pb-3 text-xs text-muted"><input type="checkbox" name="is_active" defaultChecked={c?.is_active ?? true} className="size-5 accent-[#C6FF45]" />{t("common.active")}</label>
    </>
  );
}
