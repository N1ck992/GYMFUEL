import { Plus } from "lucide-react";
import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { ProductImage } from "@/components/shop/product-image";
import { Badge, ButtonLink } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatAzn } from "@/lib/commerce";
import type { Product, ProductPackage } from "@/lib/types";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.products") };
}
export const dynamic = "force-dynamic";

export default async function AdminProducts() {
  const { supabase } = await requireRole(["super_admin"], "/admin/products");
  const { t } = await getI18n();
  const [{ data: products }, { data: packages }, { data: balances }] = await Promise.all([
    supabase.from("products").select("*").order("sort_order").order("name"),
    supabase.from("product_packages").select("*").order("portions"),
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

    </>
  );
}
