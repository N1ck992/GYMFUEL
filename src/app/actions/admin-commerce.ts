"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import type { FormState } from "@/lib/forms";
import { getI18n } from "@/i18n/server";

async function admin() {
  const session = await requireRole(["super_admin"], "/admin");
  return { ...session, t: (await getI18n()).t };
}

const bool = z.preprocess((v) => v === "on" || v === "true", z.boolean());
const url = z.string().trim().max(1024).transform((v) => v || null)
  .pipe(z.union([z.string().url(), z.string().regex(/^\/[A-Za-z0-9/_.-]+$/)]).nullable());
const money = z.preprocess((v) => String(v ?? "").trim().replace(",", "."), z.coerce.number().min(0).max(100000));

export async function saveProductAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, t } = await admin();
  const parsed = z.object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(1000).default(""),
    image_url: url,
    available_all_venues: bool,
    is_active: bool,
    sort_order: z.coerce.number().int().min(0).max(1000),
    jar_portions: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(1).max(1000).nullable()),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: t("admin.v.fix") };
  const venueIds = formData.getAll("venue_ids").map(String).filter(Boolean);
  let id = String(formData.get("id") ?? "");
  if (id) {
    const { error } = await supabase.from("products").update(parsed.data).eq("id", id);
    if (error) return { error: error.message };
  } else {
    const { data, error } = await supabase.from("products").insert(parsed.data).select("id").single();
    if (error) return { error: error.message };
    id = data.id;
    // Optional first package so a new product is buyable right away.
    const first = z.object({
      first_portions: z.coerce.number().int().min(1).max(1000),
      first_price: money,
    }).safeParse({ first_portions: formData.get("first_portions"), first_price: formData.get("first_price") });
    if (first.success && String(formData.get("first_price") ?? "").trim() !== "") {
      await supabase.from("product_packages").insert({
        product_id: id, portions: first.data.first_portions, price_azn: first.data.first_price, sort_order: 1, is_active: true,
      });
    }
  }
  await supabase.from("product_venues").delete().eq("product_id", id);
  if (!parsed.data.available_all_venues && venueIds.length) {
    await supabase.from("product_venues").insert(venueIds.map((venue_id) => ({ product_id: id, venue_id })));
  }
  revalidatePath("/admin/products");
  if (!formData.get("id")) redirect(`/admin/products/${id}`);
  return { message: t("adminShop.saved") };
}

export async function savePackageAction(formData: FormData) {
  const { supabase } = await admin();
  const parsed = z.object({
    product_id: z.string().uuid(),
    portions: z.coerce.number().int().min(1).max(1000),
    price_azn: money,
    label: z.string().trim().max(60).default(""),
    is_active: bool,
    sort_order: z.coerce.number().int().min(0).max(1000).default(0),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const id = String(formData.get("id") ?? "");
  if (id) await supabase.from("product_packages").update(parsed.data).eq("id", id);
  else await supabase.from("product_packages").insert(parsed.data);
  revalidatePath(`/admin/products/${parsed.data.product_id}`);
}

export async function deletePackageAction(formData: FormData) {
  const { supabase } = await admin();
  const id = String(formData.get("id"));
  const productId = String(formData.get("product_id"));
  // Packages referenced by orders are deactivated instead of deleted.
  const { count } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("package_id", id);
  if (count) await supabase.from("product_packages").update({ is_active: false }).eq("id", id);
  else await supabase.from("product_packages").delete().eq("id", id);
  revalidatePath(`/admin/products/${productId}`);
}

export async function saveCreditPackageAction(formData: FormData) {
  const { supabase } = await admin();
  const parsed = z.object({
    credits: z.coerce.number().int().min(1).max(100000),
    bonus_credits: z.coerce.number().int().min(0).max(100000),
    price_azn: money,
    label: z.string().trim().max(60).default(""),
    is_active: bool,
    sort_order: z.coerce.number().int().min(0).max(1000).default(0),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const id = String(formData.get("id") ?? "");
  if (id) await supabase.from("credit_packages").update(parsed.data).eq("id", id);
  else await supabase.from("credit_packages").insert(parsed.data);
  revalidatePath("/admin/products");
}

export async function deleteCreditPackageAction(formData: FormData) {
  const { supabase } = await admin();
  const id = String(formData.get("id"));
  const { count } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("credit_package_id", id);
  if (count) await supabase.from("credit_packages").update({ is_active: false }).eq("id", id);
  else await supabase.from("credit_packages").delete().eq("id", id);
  revalidatePath("/admin/products");
}

export async function grantAction(formData: FormData) {
  const { supabase } = await admin();
  const userId = String(formData.get("user_id"));
  const amount = Number(formData.get("amount"));
  const note = String(formData.get("note") ?? "");
  if (!Number.isInteger(amount) || amount === 0) return;
  if (formData.get("kind") === "credits") {
    await supabase.rpc("admin_grant_credits", { p_user: userId, p_amount: amount, p_note: note });
  } else {
    await supabase.rpc("admin_grant_portions", { p_user: userId, p_product: String(formData.get("product_id")), p_amount: amount, p_note: note });
  }
  revalidatePath(`/admin/users/${userId}`);
}

export async function reviewVisibilityAction(formData: FormData) {
  const { supabase } = await admin();
  await supabase.rpc("admin_set_review_hidden", {
    p_kind: String(formData.get("kind")),
    p_review_id: String(formData.get("id")),
    p_hidden: formData.get("hidden") === "true",
  });
  revalidatePath("/admin/reviews");
}

export async function saveCommerceSettingsAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, profile, t } = await admin();
  const parsed = z.object({
    test_payments_enabled: bool,
    wallet_qr_ttl_minutes: z.coerce.number().int().min(1).max(120),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: t("admin.v.fix") };
  const { error } = await supabase.from("platform_settings").update({ ...parsed.data, updated_by: profile.id }).eq("id", true);
  if (error) return { error: error.message };
  revalidatePath("/admin/settings");
  return { message: t("set.saved") };
}
