import Link from "next/link";
import { ChevronRight, Coins, MapPin } from "lucide-react";
import { BuyButton } from "@/components/shop/buy-button";
import { ProductImage } from "@/components/shop/product-image";
import { Badge, Card, EmptyState, PageTitle, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatAzn, getCatalog, jarsInPackage } from "@/lib/commerce";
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
  // No real payment provider yet: buying is only possible in test mode.
  const canBuy = testMode;

  return (
    <div className="space-y-8">
      <PageTitle eyebrow={t("shop.eyebrow")} title={t("nav.shop")} subtitle={t("shop.subtitle")} />
      {!canBuy && (
        <div className="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning" role="status">
          <p className="font-bold">{t("shop.soonTitle")}</p>
          <p className="mt-1 text-warning/90">{t("shop.soonBody")}</p>
        </div>
      )}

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
                  {!venueCount ? t("shop.venuesSoon") : p.available_all_venues ? t("shop.allVenues", { n: venueCount }) : t("shop.someVenues", { n: p.venueIds.length })}
                </p>
              </div>
              <ChevronRight className="size-5 self-center text-muted" />
            </Link>
            <div className={p.packages.length === 1 ? "border-t border-line p-3" : "grid grid-cols-3 gap-2 border-t border-line p-3"}>
              {p.packages.map((pk) => {
                const jars = jarsInPackage(pk.portions, p.jar_portions);
                const unit = jars ? t("shop.jars", { n: jars }) : t("shop.portions", { n: pk.portions });
                const target = { kind: "product" as const, packageId: pk.id, title: `${unit} · ${p.name}`,
                  subtitle: jars ? t("shop.jarContains", { n: pk.portions, price: formatAzn(pk.price_azn / pk.portions) }) : t("shop.pricePerPortion", { price: formatAzn(pk.price_azn / pk.portions) }),
                  price: formatAzn(pk.price_azn) };
                return p.packages.length === 1 ? (
                  <BuyButton key={pk.id} available={canBuy} testMode={testMode} className="h-auto w-full flex-col gap-0.5 py-3 normal-case" target={target}>
                    <span className="font-display text-lg font-black uppercase">{canBuy && jars ? t("shop.buyJar", { price: formatAzn(pk.price_azn) }) : `${unit} · ${formatAzn(pk.price_azn)}`}</span>
                    <span className="text-xs font-semibold opacity-80">{target.subtitle}</span>
                  </BuyButton>
                ) : (
                  <BuyButton key={pk.id} available={canBuy} testMode={testMode} variant="secondary" className="h-auto flex-col gap-0.5 py-3 normal-case" target={target}>
                    <span className="text-xs font-bold uppercase tracking-wider text-muted">{unit}</span>
                    <span className="font-display text-lg font-black text-text">{formatAzn(pk.price_azn)}</span>
                    {pk.label && <span className="text-[10px] font-black text-accent">{pk.label}</span>}
                  </BuyButton>
                );
              })}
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
              <BuyButton key={c.id} available={canBuy} testMode={testMode} variant="secondary" className="h-auto flex-col gap-1 py-4 normal-case"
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
