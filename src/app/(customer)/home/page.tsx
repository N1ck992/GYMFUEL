import Link from "next/link";
import { ChevronRight, Coins, QrCode, ShoppingBag, Sparkles } from "lucide-react";
import { LevelBadge } from "@/components/brand";
import { NearbyVenues } from "@/components/customer/venue-list";
import { ProteinShelf } from "@/components/shop/protein-shelf";
import { EmptyState, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLevels, getVenuesWithPromos, levelInfo } from "@/lib/data";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.home") };
}

export default async function HomePage() {
  const { supabase, profile } = await requireUser("/home");
  const { t, number } = await getI18n();
  const [levels, { venues }] = await Promise.all([getLevels(supabase), getVenuesWithPromos(supabase)]);
  const { data: balances } = await supabase.from("product_balances").select("portions, product:products(id, name, image_url, jar_portions)")
    .eq("user_id", profile.id).gt("portions", 0);
  const wallet = (balances ?? []).map((b) => ({ portions: b.portions, product: b.product as unknown as { id: string; name: string; image_url: string | null; jar_portions: number | null } }));
  const totalPortions = wallet.reduce((sum, w) => sum + w.portions, 0);
  const lvl = levelInfo(profile, levels);

  return (
    <div className="space-y-8">
      <section className="animate-rise">
        <h1 className="font-display text-[2.6rem] font-black uppercase leading-[0.9]">
          {profile.first_name ? t("home.readyName", { name: profile.first_name }) : t("home.ready")}
        </h1>
        <p className="mt-2 text-muted">{t("home.waiting")}</p>
      </section>

      <section className="overflow-hidden rounded-[var(--radius-card)] border border-accent/30 bg-[#11150c]">
        <div className="grid grid-cols-2">
          <div className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t("home.portions")}</p>
            <p className="font-display text-5xl font-black tabular-nums text-accent">{totalPortions}</p>
          </div>
          <div className="border-l border-line p-5">
            <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-muted"><Coins className="size-3.5" />{t("wallet.credits")}</p>
            <p className="font-display text-5xl font-black tabular-nums">{number(profile.credits_balance)}</p>
          </div>
        </div>
        {wallet.length > 0 && (
          <div className="px-5 pb-4">
            <ProteinShelf size="sm" items={wallet.map((w) => ({ id: w.product.id, name: w.product.name, image_url: w.product.image_url, jar_portions: w.product.jar_portions, portions: w.portions }))} />
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 border-t border-line p-3">
          <Link href="/wallet" className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-accent font-display text-base font-black uppercase text-accent-ink animate-glow active:scale-[0.98]">
            <QrCode className="size-6" strokeWidth={2.5} /> {t("nav.myQr")}
          </Link>
          <Link href="/shop" className="flex h-16 items-center justify-center gap-2 rounded-2xl border border-line-2 bg-card font-display text-base font-black uppercase active:scale-[0.98]">
            <ShoppingBag className="size-5" /> {t("home.buy")}
          </Link>
        </div>
      </section>

      <Link href="/bonus" className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-sm active:scale-[0.99]">
        <Sparkles className="size-5 text-accent" />
        <span className="flex-1 font-semibold">{t("bonus.homeLink")}</span>
        <span className="font-bold tabular-nums text-accent">{t("bonus.pts", { n: number(profile.points_balance) })}</span>
        <LevelBadge name={lvl.current.name} color={lvl.current.color} />
        <ChevronRight className="size-4 text-muted" />
      </Link>

      <section>
        <SectionTitle action={<Link href="/discover" className="text-xs font-bold uppercase tracking-wider text-accent">{t("common.seeAll")}</Link>}>
          {t("home.nearYou")}
        </SectionTitle>
        {venues.length ? (
          <NearbyVenues venues={venues} />
        ) : (
          <EmptyState title={t("home.venuesSoonTitle")} body={t("home.venuesSoonBody")} />
        )}
      </section>
    </div>
  );
}
