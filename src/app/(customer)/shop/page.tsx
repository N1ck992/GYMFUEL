import Link from "next/link";
import { ChevronRight, Coins, MapPin } from "lucide-react";
import { BuyButton } from "@/components/shop/buy-button";
import { ProductImage } from "@/components/shop/product-image";
import { Badge, Card, EmptyState, PageTitle, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatAzn, getCatalog } from "@/lib/commerce";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.shop") };
}

export default async function ShopPage() {
  const { supabase } = await requireUser("/shop");
  const { t } = await getI18n();
  const [{ products, creditPackages }, { data: settings }, { count: venueCount }] = await Promise.all([
    getCatalog(supabase),
    supabase.from("platform_settings").select("test_payments_enabled").single(),
    supabase.from("venues").select("id", { count: "exact", head: true }).eq("status", "active"),
  ]);
  const testMode = settings?.test_payments_enabled ?? false;

  return (
    <div className="space-y-8">
      <PageTitle eyebrow={t("shop.eyebrow")} title={t("nav.shop")} subtitle={t("shop.subtitle")} />

      <section className="space-y-4">
        <SectionTitle>{t("shop.protein")}</SectionTitle>
        {products.length === 0 && <EmptyState title={t("shop.emptyTitle")} body={t("shop.emptyBody")} />}
        {products.map((p) => (
          <Card key={p.id} className="overflow-hidden">
            <Link href={`/shop/${p.id}`} className="flex gap-4 p-4">
              <ProductImage url={p.image_url} name={p.name} className="h-32 w-28" />
              <div className="min-w-0 flex-1">
                <p className="font-display text-base font-black uppercase leading-tight">{p.name}</p>
                {p.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{p.description}</p>}
                <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-accent">
                  <MapPin className="size-3.5" />
                  {p.available_all_venues ? t("shop.allVenues", { n: venueCount ?? 0 }) : t("shop.someVenues", { n: p.venueIds.length })}
                </p>
              </div>
              <ChevronRight className="size-5 self-center text-muted" />
            </Link>
            <div className="grid grid-cols-3 gap-2 border-t border-line p-3">
              {p.packages.map((pk) => (
                <BuyButton key={pk.id} testMode={testMode} variant={pk.portions > 1 ? "secondary" : "secondary"} className="h-auto flex-col gap-0.5 py-3 normal-case"
                  target={{ kind: "product", packageId: pk.id, title: `${t("shop.portions", { n: pk.portions })} · ${p.name}`, subtitle: t("shop.pricePerPortion", { price: formatAzn(pk.price_azn / pk.portions) }), price: formatAzn(pk.price_azn) }}>
                  <span className="text-xs font-bold uppercase tracking-wider text-muted">{t("shop.portions", { n: pk.portions })}</span>
                  <span className="font-display text-lg font-black text-text">{formatAzn(pk.price_azn)}</span>
                  {pk.label && <span className="text-[10px] font-black text-accent">{pk.label}</span>}
                </BuyButton>
              ))}
            </div>
          </Card>
        ))}
      </section>

      {creditPackages.length > 0 && (
        <section className="space-y-3">
          <SectionTitle>{t("shop.credits")}</SectionTitle>
          <p className="-mt-1 text-sm text-muted">{t("shop.creditsBody")}</p>
          <div className="grid grid-cols-3 gap-2">
            {creditPackages.map((c) => (
              <BuyButton key={c.id} testMode={testMode} variant="secondary" className="h-auto flex-col gap-1 py-4 normal-case"
                target={{ kind: "credits", packageId: c.id, title: t("shop.creditsN", { n: c.credits + c.bonus_credits }), subtitle: c.bonus_credits ? t("shop.bonusIncluded", { n: c.bonus_credits }) : t("shop.creditsBody"), price: formatAzn(c.price_azn) }}>
                <Coins className="size-5 text-accent" />
                <span className="font-display text-xl font-black text-text">{c.credits}</span>
                {c.bonus_credits > 0 && <Badge tone="accent">+{c.bonus_credits}</Badge>}
                <span className="text-sm font-semibold text-muted">{formatAzn(c.price_azn)}</span>
              </BuyButton>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
