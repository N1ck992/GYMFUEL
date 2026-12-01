import Link from "next/link";
import { Activity, Bell, ChevronRight, Gift, LayoutDashboard, LogOut, Pencil, UserPlus, Wallet } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { Avatar, LevelBadge } from "@/components/brand";
import { ButtonLink, Card, SectionTitle } from "@/components/ui";
import { ProteinShelf } from "@/components/shop/protein-shelf";
import { requireUser } from "@/lib/auth";
import { getLevels, levelInfo } from "@/lib/data";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.profile") };
}

export default async function ProfilePage() {
  const { supabase, profile } = await requireUser("/profile");
  const { t, date, number } = await getI18n();
  const [levels, { count: visits }, { count: earned }, { count: redeemed }] = await Promise.all([
    getLevels(supabase),
    supabase.from("check_ins").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
    supabase.from("user_rewards").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
    supabase.from("user_rewards").select("id", { count: "exact", head: true }).eq("user_id", profile.id).eq("status", "redeemed"),
  ]);
  const lvl = levelInfo(profile, levels);
  const { data: balances } = await supabase.from("product_balances").select("portions, product:products(id, name, image_url, jar_portions)")
    .eq("user_id", profile.id).gt("portions", 0);
  const shelf = (balances ?? []).map((b) => {
    const p = b.product as unknown as { id: string; name: string; image_url: string | null; jar_portions: number | null };
    return { id: p.id, name: p.name, image_url: p.image_url, jar_portions: p.jar_portions, portions: b.portions };
  });

  const links = [
    { href: "/wallet", label: t("wallet.myWallet"), icon: Wallet },
    { href: "/rewards", label: t("home.myRewards"), icon: Gift },
    { href: "/activity", label: t("home.myActivity"), icon: Activity },
    { href: "/profile/edit", label: t("profile.edit"), icon: Pencil },
    { href: "/invite", label: t("invite.title"), icon: UserPlus },
    { href: "/notifications", label: t("nav.notifications"), icon: Bell },
    ...(profile.role === "super_admin" ? [{ href: "/admin", label: t("profile.adminDashboard"), icon: LayoutDashboard }] : []),
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-col items-center text-center">
        <Avatar url={profile.avatar_url} first={profile.first_name} last={profile.last_name} className="size-24 text-3xl" />
        <h1 className="mt-4 font-display text-3xl font-black uppercase leading-none">{profile.first_name} {profile.last_name}</h1>
        <div className="mt-3"><LevelBadge name={lvl.current.name} color={lvl.current.color} /></div>
        <p className="mt-2 text-xs text-muted">{t("profile.memberSince", { date: date(profile.created_at) })}</p>
      </section>

      <section>
        <SectionTitle action={<Link href="/shop" className="text-xs font-bold uppercase tracking-wider text-accent">{t("wallet.buyMore")}</Link>}>{t("profile.myProtein")}</SectionTitle>
        {shelf.length ? (
          <ProteinShelf items={shelf} />
        ) : (
          <Card className="flex items-center justify-between gap-3 p-4 text-sm text-muted">
            {t("wallet.emptyTitle")}
            <ButtonLink href="/shop" size="sm">{t("wallet.buyProtein")}</ButtonLink>
          </Card>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        {[
          [t("profile.points"), number(profile.points_balance)],
          [t("profile.visits"), visits ?? 0],
          [t("profile.earned"), earned ?? 0],
          [t("profile.redeemed"), redeemed ?? 0],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</p>
            <p className="font-display text-2xl font-black tabular-nums">{value}</p>
          </Card>
        ))}
      </div>

      <section>
        <SectionTitle>{t("profile.membership")}</SectionTitle>
        <Card className="p-5">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">{t("profile.lifetimePts", { n: number(profile.lifetime_points) })}</span>
            <span className="text-muted">{lvl.next ? t("profile.nextAt", { level: lvl.next.name, n: number(lvl.next.min_points) }) : t("profile.maxLevel")}</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg-2">
            <div className="h-full rounded-full bg-accent" style={{ width: `${lvl.progress * 100}%` }} />
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2">
            {levels.map((l) => (
              <div key={l.code} className={`rounded-xl border p-2 text-center ${l.code === lvl.current.code ? "border-accent/50 bg-accent/8" : "border-line"}`}>
                <p className="font-display text-[11px] font-black uppercase" style={{ color: l.color }}>{l.name}</p>
                <p className="text-[10px] text-muted">{number(l.min_points)}+</p>
              </div>
            ))}
          </div>
          {lvl.current.perks.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm text-muted">
              {lvl.current.perks.map((p) => <li key={p}>• {p}</li>)}
            </ul>
          )}
        </Card>
      </section>

      <Card className="divide-y divide-line">
        <div className="p-4 text-sm">
          <p className="text-muted">{t("f.email")}</p><p className="font-semibold">{profile.email}</p>
          <p className="mt-3 text-muted">{t("f.phone")}</p><p className="font-semibold">{profile.phone ?? "—"}</p>
        </div>
        {links.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex items-center gap-3 p-4 font-semibold">
            <Icon className="size-5 text-accent" /> <span className="flex-1">{label}</span> <ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
        <form action={logoutAction}>
          <button className="flex w-full items-center gap-3 p-4 font-semibold text-error"><LogOut className="size-5" /> {t("common.logout")}</button>
        </form>
      </Card>
    </div>
  );
}
