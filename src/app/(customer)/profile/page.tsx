import Link from "next/link";
import { Bell, ChevronRight, LifeBuoy, LayoutDashboard, LogOut, MapPin, Pencil, Sparkles, UserPlus, Wallet } from "lucide-react";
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
  const { t, date } = await getI18n();
  const [levels, { data: support }, { data: recent }] = await Promise.all([
    getLevels(supabase),
    supabase.from("support_threads").select("user_unread").eq("user_id", profile.id).maybeSingle(),
    supabase.from("check_ins").select("id, created_at, venue:venues(id, name)")
      .eq("user_id", profile.id).order("created_at", { ascending: false }).limit(3),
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
    { href: "/bonus", label: t("bonus.title"), icon: Sparkles },
    { href: "/profile/edit", label: t("profile.edit"), icon: Pencil },
    { href: "/invite", label: t("invite.title"), icon: UserPlus },
    { href: "/notifications", label: t("nav.notifications"), icon: Bell },
    { href: "/support", label: t("support.title"), icon: LifeBuoy, badge: support?.user_unread ? t("support.newReply") : undefined },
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

      <section>
        <SectionTitle action={<Link href="/bonus" className="text-xs font-bold uppercase tracking-wider text-accent">{t("common.seeAll")}</Link>}>{t("profile.recentVisits")}</SectionTitle>
        {recent?.length ? (
          <Card className="divide-y divide-line">
            {recent.map((v) => {
              const venue = v.venue as unknown as { id: string; name: string } | null;
              return (
                <Link key={v.id} href={venue ? `/venues/${venue.id}` : "/bonus"} className="flex items-center gap-3 p-4">
                  <MapPin className="size-5 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{venue?.name ?? "—"}</span>
                  <span className="text-xs text-muted">{date(v.created_at)}</span>
                </Link>
              );
            })}
          </Card>
        ) : (
          <Card className="p-4 text-sm text-muted">{t("bonus.visitsEmpty")}</Card>
        )}
      </section>

      <Card className="divide-y divide-line">
        <div className="p-4 text-sm">
          <p className="text-muted">{t("f.email")}</p><p className="font-semibold">{profile.email}</p>
          <p className="mt-3 text-muted">{t("f.phone")}</p><p className="font-semibold">{profile.phone ?? "—"}</p>
        </div>
        {links.map(({ href, label, icon: Icon, ...rest }) => (
          <Link key={href} href={href} className="flex items-center gap-3 p-4 font-semibold">
            <Icon className="size-5 text-accent" /> <span className="flex-1">{label}</span>
            {"badge" in rest && rest.badge && <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold uppercase text-accent-ink">{rest.badge}</span>}
            <ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
        <form action={logoutAction}>
          <button className="flex w-full items-center gap-3 p-4 font-semibold text-error"><LogOut className="size-5" /> {t("common.logout")}</button>
        </form>
      </Card>
    </div>
  );
}
