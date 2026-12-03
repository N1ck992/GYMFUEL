"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { normalizePhone } from "@/lib/forms";
import { getI18n } from "@/i18n/server";

const validPhone = (p: string) => /^\+[1-9]\d{7,14}$/.test(p);

export type Recipient = { ok: boolean; error?: string; first_name?: string; last_initial?: string; avatar_url?: string | null; phone?: string };

export async function findRecipientAction(rawPhone: string): Promise<Recipient> {
  const { supabase } = await requireUser("/wallet");
  const { t, error } = await getI18n();
  const phone = normalizePhone(rawPhone);
  if (!validPhone(phone)) return { ok: false, error: t("v.phone") };
  const { data } = await supabase.rpc("share_find_recipient", { p_phone: phone });
  const r = data as Recipient & { code?: string } | null;
  if (!r?.ok) return { ok: false, error: error(r?.code) };
  return { ...r, phone };
}

export async function sharePortionsAction(input: { productId: string; phone: string; amount: number; requestId: string }) {
  const { supabase } = await requireUser("/wallet");
  const { t, error } = await getI18n();
  if (!validPhone(input.phone)) return { ok: false, error: t("v.phone") };
  const { data } = await supabase.rpc("share_portions", {
    p_product_id: input.productId, p_phone: input.phone, p_amount: Math.trunc(input.amount), p_request_id: input.requestId,
  });
  const r = data as { ok: boolean; code?: string; amount?: number; to?: string; available?: number } | null;
  if (!r?.ok) {
    return { ok: false, error: r?.code === "NOT_ENOUGH_PORTIONS" ? t("share.onlyAvailable", { n: r.available ?? 0 }) : error(r?.code) };
  }
  revalidatePath("/wallet"); revalidatePath("/profile"); revalidatePath("/home"); revalidatePath(`/shop/${input.productId}`);
  return { ok: true, message: t("share.done", { n: r.amount ?? input.amount, name: r.to ?? "" }) };
}
