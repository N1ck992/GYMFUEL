import Link from "next/link";
import { Coins, CupSoda, MapPin, Plus, TrendingDown, TrendingUp } from "lucide-react";
import { clsx } from "clsx";
import { WalletQr } from "@/components/shop/wallet-qr";
import { ButtonLink, Card, EmptyState, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.myQr") };
}

export default async function WalletPage() {
  const { supabase, profile } = await requireUser("/wallet");
  const { t, dateTime, number } = await getI18n();
  const [{ data: balances }, { data: portionTx }, { data: creditTx }] = await Promise.all([
    supabase.from("product_balances").select("portions, product:products(id, name, available_all_venues)").eq("user_id", profile.id).gt("portions", 0),
    supabase.from("portion_transactions").select("id, amount, kind, created_at, product:products(name), venue:venues(name)").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("credit_transactions").select("id, amount, kind, note, created_at, venue:venues(name)").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(20),
  ]);
  const items = (balances ?? []).map((b) => ({ portions: b.portions, product: b.product as unknown as { id: string; name: string } }));
  const history = [
    ...(portionTx ?? []).map((x) => ({
      id: x.id, at: x.created_at, amount: x.amount, unit: "portion" as const, kind: x.kind,
      label: (x.product as unknown as { name: string } | null)?.name ?? "",
      venue: (x.venue as unknown as { name: string } | null)?.name,
    })),
    ...(creditTx ?? []).map((x) => ({
      id: x.id, at: x.created_at, amount: x.amount, unit: "credit" as const, kind: x.kind,
      label: x.note, venue: (x.venue as unknown as { name: string } | null)?.name,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25);

  return (
    <div className="space-y-6">
      <WalletQr firstName={profile.first_name} />

      <section>
        <SectionTitle action={<Link href="/shop" className="text-xs font-bold uppercase tracking-wider text-accent">{t("wallet.buyMore")}</Link>}>{t("wallet.balance")}</SectionTitle>
        <Card className="divide-y divide-line">
          {items.map((it) => (
            <Link key={it.product.id} href={`/shop/${it.product.id}`} className="flex items-center gap-3 p-4">
              <div className="grid size-11 place-items-center rounded-xl bg-accent/12 text-accent"><CupSoda className="size-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{it.product.name}</p>
                <p className="flex items-center gap-1 text-xs text-muted"><MapPin className="size-3" />{t("wallet.whereToDrink")}</p>
              </div>
              <span className="font-display text-2xl font-black tabular-nums text-accent">{it.portions}</span>
            </Link>
          ))}
          <div className="flex items-center gap-3 p-4">
            <div className="grid size-11 place-items-center rounded-xl bg-warning/12 text-warning"><Coins className="size-5" /></div>
            <div className="flex-1">
              <p className="font-semibold">{t("wallet.credits")}</p>
              <p className="text-xs text-muted">{t("wallet.creditsHint")}</p>
            </div>
            <span className="font-display text-2xl font-black tabular-nums">{number(profile.credits_balance)}</span>
          </div>
        </Card>
        {items.length === 0 && (
          <div className="mt-3">
            <EmptyState icon={<CupSoda className="size-7" />} title={t("wallet.emptyTitle")} body={t("wallet.emptyBody")}
              action={<ButtonLink href="/shop"><Plus className="size-4" /> {t("wallet.buyProtein")}</ButtonLink>} />
          </div>
        )}
      </section>

      {history.length > 0 && (
        <section>
          <SectionTitle>{t("wallet.history")}</SectionTitle>
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
            {history.map((h) => (
              <li key={h.id} className="flex items-center gap-3 p-4">
                <div className={clsx("grid size-10 place-items-center rounded-xl", h.amount > 0 ? "bg-accent/12 text-accent" : "bg-card-2 text-muted")}>
                  {h.amount > 0 ? <TrendingUp className="size-5" /> : <TrendingDown className="size-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {h.unit === "portion"
                      ? h.kind === "redeem" ? t("wallet.txRedeemed", { product: h.label }) : h.kind === "purchase" ? t("wallet.txBought", { product: h.label }) : h.label
                      : h.kind === "spend" ? (h.label || t("wallet.txSpent")) : h.kind === "purchase" ? t("wallet.txTopUp") : (h.label || t("ledger.adjustment"))}
                  </p>
                  <p className="truncate text-xs text-muted">{dateTime(h.at)}{h.venue ? ` · ${h.venue}` : ""}</p>
                </div>
                <span className={clsx("shrink-0 font-display font-black tabular-nums", h.amount > 0 ? "text-accent" : "text-text")}>
                  {h.amount > 0 ? "+" : ""}{h.amount} {h.unit === "portion" ? t("wallet.portionShort") : t("wallet.creditShort")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
