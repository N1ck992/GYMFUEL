import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";
import { VenueLogo } from "@/components/brand";
import { BuyButton } from "@/components/shop/buy-button";
import { ProductImage } from "@/components/shop/product-image";
import { SharePortions } from "@/components/shop/share-portions";
import { Card, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatAzn, getCatalog, jarsInPackage } from "@/lib/commerce";
import type { Venue } from "@/lib/types";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.shop") };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await requireUser(`/shop/${id}`);
  const { t, category } = await getI18n();
  const [{ products }, { data: venues }, { data: settings }, { data: balance }] = await Promise.all([
    getCatalog(supabase),
    supabase.from("venues").select("*").eq("status", "active").order("name"),
    supabase.from("platform_settings").select("test_payments_enabled").single(),
    supabase.from("product_balances").select("portions, bonus_portions").eq("user_id", profile.id).eq("product_id", id).maybeSingle(),
  ]);
  const p = products.find((x) => x.id === id);
  if (!p) notFound();
  const where = ((venues ?? []) as Venue[]).filter((v) => p.available_all_venues || p.venueIds.includes(v.id));

  return (
    <div className="space-y-6">
      <Link href="/shop" className="inline-flex items-center gap-2 text-sm font-semibold text-muted"><ArrowLeft className="size-4" /> {t("nav.shop")}</Link>
      <ProductImage url={p.image_url} name={p.name} className="aspect-square w-full rounded-[var(--radius-card)]" />
      <div>
        <h1 className="font-display text-4xl font-black uppercase leading-[0.9]">{p.name}</h1>
        {p.description && <p className="mt-3 text-muted">{p.description}</p>}
        <p className="mt-3 text-sm font-semibold text-accent">{t("shop.youHave", { n: balance?.portions ?? 0 })}</p>
      </div>

      <SharePortions productId={p.id} productName={p.name}
        available={Math.max(0, (balance?.portions ?? 0) - Math.min(balance?.bonus_portions ?? 0, balance?.portions ?? 0))} />

      <section>
        <SectionTitle>{t("shop.choosePackage")}</SectionTitle>
        <div className="space-y-2">
          {p.packages.map((pk) => {
            const jars = jarsInPackage(pk.portions, p.jar_portions);
            const unit = jars ? t("shop.jars", { n: jars }) : t("shop.portions", { n: pk.portions });
            const sub = jars ? t("shop.jarContains", { n: pk.portions, price: formatAzn(pk.price_azn / pk.portions) }) : t("shop.pricePerPortion", { price: formatAzn(pk.price_azn / pk.portions) });
            return (
              <Card key={pk.id} className="flex items-center gap-4 p-4">
                <div className="flex-1">
                  <p className="font-display text-xl font-black uppercase">{unit}</p>
                  <p className="text-xs text-muted">{sub}{pk.label ? ` · ${pk.label}` : ""}</p>
                </div>
                <BuyButton available={settings?.test_payments_enabled ?? false} testMode={settings?.test_payments_enabled ?? false}
                  target={{ kind: "product", packageId: pk.id, title: `${unit} · ${p.name}`, subtitle: sub, price: formatAzn(pk.price_azn) }}>
                  {formatAzn(pk.price_azn)}
                </BuyButton>
              </Card>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle>{t("shop.whereToDrink")}</SectionTitle>
        {where.length === 0 && <p className="rounded-2xl border border-dashed border-line-2 p-4 text-sm text-muted">{t("shop.venuesSoon")}</p>}
        <div className="space-y-2">
          {where.map((v) => (
            <Link key={v.id} href={`/venues/${v.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3">
              <VenueLogo url={v.logo_url} category={v.category} className="size-11" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{v.name}</p>
                <p className="flex items-center gap-1 truncate text-xs text-muted"><MapPin className="size-3" />{category(v.category)} · {v.address}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
