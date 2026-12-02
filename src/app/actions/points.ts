"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import type { FormState } from "@/lib/forms";
import { getI18n } from "@/i18n/server";

/** Member spends points on +1 portion of a product. */
export async function exchangePointsAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser("/bonus");
  const { t, error } = await getI18n();
  const productId = String(formData.get("product_id") ?? "");
  const requestId = String(formData.get("request_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(productId) || !/^[0-9a-f-]{36}$/i.test(requestId)) return { error: error(null) };
  const { data, error: e } = await supabase.rpc("exchange_points_for_portion", { p_product_id: productId, p_request_id: requestId });
  const r = data as { ok: boolean; code?: string; product?: string; portions?: number; need?: number } | null;
  if (e || !r?.ok) return { error: r?.code === "NOT_ENOUGH_POINTS" ? t("exchange.needMore", { n: r.need ?? 0 }) : error(r?.code) };
  revalidatePath("/bonus"); revalidatePath("/wallet"); revalidatePath("/home"); revalidatePath("/profile");
  return { message: t("exchange.done", { product: r.product ?? "", n: r.portions ?? 0 }) };
}
