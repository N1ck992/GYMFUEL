import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CreditPackage, Product, ProductPackage } from "@/lib/types";

export type ProductWithPackages = Product & { packages: ProductPackage[]; venueIds: string[] };

/** Active catalog: products with their packages and (if restricted) the venues where they can be redeemed. */
export async function getCatalog(supabase: SupabaseClient) {
  const [{ data: products }, { data: packages }, { data: links }, { data: credits }] = await Promise.all([
    supabase.from("products").select("*").eq("is_active", true).order("sort_order").order("name"),
    supabase.from("product_packages").select("*").eq("is_active", true).order("sort_order").order("portions"),
    supabase.from("product_venues").select("product_id, venue_id"),
    supabase.from("credit_packages").select("*").eq("is_active", true).order("sort_order").order("credits"),
  ]);
  const catalog: ProductWithPackages[] = ((products ?? []) as Product[]).map((p) => ({
    ...p,
    packages: ((packages ?? []) as ProductPackage[]).filter((x) => x.product_id === p.id).map((x) => ({ ...x, price_azn: Number(x.price_azn) })),
    venueIds: (links ?? []).filter((l) => l.product_id === p.id).map((l) => l.venue_id as string),
  }));
  return {
    products: catalog,
    creditPackages: ((credits ?? []) as CreditPackage[]).map((c) => ({ ...c, price_azn: Number(c.price_azn) })),
  };
}

export function productAvailableAt(p: Pick<ProductWithPackages, "available_all_venues" | "venueIds">, venueId: string) {
  return p.available_all_venues || p.venueIds.includes(venueId);
}

export function formatAzn(n: number) {
  return `${Number(n).toFixed(Number.isInteger(Number(n)) ? 0 : 2)} ₼`;
}

/** "1 jar" style label when a package is a whole number of jars, otherwise null. */
export function jarsInPackage(portions: number, jarPortions: number | null | undefined) {
  if (!jarPortions || portions % jarPortions !== 0) return null;
  return portions / jarPortions;
}
