import { CupSoda } from "lucide-react";
import { Card, EmptyState, PageTitle } from "@/components/ui";
import { ProductImage } from "@/components/shop/product-image";
import { requireStaff } from "@/lib/staff";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("staffNav.products") };
}
export const dynamic = "force-dynamic";

/** Read-only list of supplements served at this venue. Only the club admin can change it. */
export default async function StaffProducts() {
  const { supabase, current } = await requireStaff("/staff/products");
  const { t } = await getI18n();
  const venueId = current!.venue.id;
  const [{ data: products }, { data: links }] = await Promise.all([
    supabase.from("products").select("id, name, description, image_url, available_all_venues").eq("is_active", true).order("sort_order").order("name"),
    supabase.from("product_venues").select("product_id").eq("venue_id", venueId),
  ]);
  const here = new Set((links ?? []).map((l) => l.product_id));
  const list = (products ?? []).filter((p) => p.available_all_venues || here.has(p.id));

  return (
    <div className="space-y-5">
      <PageTitle eyebrow={current!.venue.name} title={t("staffNav.products")} subtitle={t("staff.productsHint")} />
      {list.length === 0 ? (
        <EmptyState icon={<CupSoda className="size-7" />} title={t("staff.noProductsTitle")} body={t("staff.noProductsBody")} />
      ) : (
        <div className="space-y-3">
          {list.map((p) => (
            <Card key={p.id} className="flex items-center gap-4 p-3">
              <ProductImage url={p.image_url} name={p.name} className="size-20 shrink-0 rounded-xl" />
              <div className="min-w-0">
                <p className="font-display text-base font-black uppercase leading-tight">{p.name}</p>
                {p.description && <p className="mt-1 line-clamp-2 text-xs text-muted">{p.description}</p>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
