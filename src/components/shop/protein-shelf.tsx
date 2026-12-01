"use client";
import Link from "next/link";
import { ProductImage } from "./product-image";
import { useI18n } from "@/i18n/client";

export type ShelfItem = { id: string; name: string; image_url: string | null; portions: number };

/** "My protein" shelf: the jars a member owns, each with portions left. */
export function ProteinShelf({ items, size = "md" }: { items: ShelfItem[]; size?: "sm" | "md" }) {
  const { t } = useI18n();
  return (
    <div className={size === "sm" ? "-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 no-scrollbar" : "grid grid-cols-2 gap-3"}>
      {items.map((it) => (
        <Link key={it.id} href={`/shop/${it.id}`}
          className={size === "sm" ? "w-28 shrink-0 active:scale-[0.98]" : "active:scale-[0.98]"}>
          <div className="relative">
            <ProductImage url={it.image_url} name={it.name} className="aspect-square w-full" />
            <span className="absolute right-2 top-2 rounded-full bg-accent px-2.5 py-1 font-display text-sm font-black text-accent-ink shadow-lg">
              ×{it.portions}
            </span>
          </div>
          <p className="mt-2 line-clamp-2 text-xs font-semibold leading-tight">{it.name}</p>
          <p className="text-[11px] text-muted">{t("shop.portionsLeftShort", { n: it.portions })}</p>
        </Link>
      ))}
    </div>
  );
}
