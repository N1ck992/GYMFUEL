"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Coins, Plus, Trash2 } from "lucide-react";
import { Alert, Button, Card, Input, Spinner } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";
import type { VenueItem } from "@/lib/types";

/** Manager-maintained menu of goods sold for credits at this venue. */
export function VenueItemsEditor({ venueId, items }: { venueId: string; items: VenueItem[] }) {
  const { t, error: errorText } = useI18n();
  const router = useRouter();
  const supabase = createClient();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy("add");
    setError(null);
    const { data } = await supabase.rpc("staff_save_venue_item", { p_venue_id: venueId, p_item_id: null, p_name: name, p_price: Number(price), p_active: true });
    setBusy(null);
    if (!(data as { ok: boolean } | null)?.ok) return setError(errorText((data as { code?: string } | null)?.code ?? "INVALID_AMOUNT"));
    setName("");
    setPrice("");
    router.refresh();
  }
  async function toggle(it: VenueItem) {
    setBusy(it.id);
    await supabase.rpc("staff_save_venue_item", { p_venue_id: venueId, p_item_id: it.id, p_name: it.name, p_price: it.price_credits, p_active: !it.is_active });
    setBusy(null);
    router.refresh();
  }
  async function remove(it: VenueItem) {
    setBusy(it.id);
    await supabase.rpc("staff_delete_venue_item", { p_venue_id: venueId, p_item_id: it.id });
    setBusy(null);
    router.refresh();
  }

  return (
    <Card className="divide-y divide-line">
      {items.map((it) => (
        <div key={it.id} className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1">
            <p className={it.is_active ? "font-semibold" : "font-semibold text-muted line-through"}>{it.name}</p>
            <p className="inline-flex items-center gap-1 text-sm text-accent"><Coins className="size-3.5" />{it.price_credits}</p>
          </div>
          <Button size="sm" variant="secondary" disabled={busy === it.id} onClick={() => toggle(it)}>{it.is_active ? t("staff.pause") : t("staff.resume")}</Button>
          <button className="grid size-10 place-items-center text-muted hover:text-error" disabled={busy === it.id} onClick={() => remove(it)} aria-label={t("admin.remove")}><Trash2 className="size-4" /></button>
        </div>
      ))}
      <div className="space-y-2 p-3">
        {error && <Alert>{error}</Alert>}
        <div className="flex gap-2">
          <Input placeholder={t("staff.itemName")} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label={t("staff.itemName")} />
          <Input placeholder={t("staff.itemPrice")} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} className="w-24 shrink-0" aria-label={t("staff.itemPrice")} />
        </div>
        <Button className="w-full" variant="secondary" disabled={!name.trim() || !price || busy === "add"} onClick={add}>
          {busy === "add" ? <Spinner /> : <><Plus className="size-4" /> {t("staff.addItem")}</>}
        </Button>
      </div>
    </Card>
  );
}
