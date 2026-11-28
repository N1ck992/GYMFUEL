import Link from "next/link";
import { Bell, ChevronRight, LayoutDashboard, LogOut, Pencil, UserPlus } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { Avatar, LevelBadge } from "@/components/brand";
import { Card, SectionTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLevels, levelInfo } from "@/lib/data";
import { formatDate, formatNumber } from "@/lib/format";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const { supabase, profile } = await requireUser("/profile");
  const [levels, { count: visits }, { count: earned }, { count: redeemed }] = await Promise.all([
    getLevels(supabase),
    supabase.from("check_ins").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
    supabase.from("user_rewards").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
    supabase.from("user_rewards").select("id", { count: "exact", head: true }).eq("user_id", profile.id).eq("status", "redeemed"),
  ]);
  const lvl = levelInfo(profile, levels);

  const links = [
    { href: "/profile/edit", label: "Edit profile", icon: Pencil },
    { href: "/invite", label: "Invite friends", icon: UserPlus },
    { href: "/notifications", label: "Notifications", icon: Bell },
    ...(profile.role === "super_admin" ? [{ href: "/admin", label: "Admin dashboard", icon: LayoutDashboard }] : []),
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-col items-center text-center">
        <Avatar url={profile.avatar_url} first={profile.first_name} last={profile.last_name} className="size-24 text-3xl" />
        <h1 className="mt-4 font-display text-3xl font-black uppercase leading-none">{profile.first_name} {profile.last_name}</h1>
        <div className="mt-3"><LevelBadge name={lvl.current.name} color={lvl.current.color} /></div>
        <p className="mt-2 text-xs text-muted">Member since {formatDate(profile.created_at)}</p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        {[
          ["Points", formatNumber(profile.points_balance)],
          ["Visits", visits ?? 0],
          ["Rewards earned", earned ?? 0],
          ["Rewards redeemed", redeemed ?? 0],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{label}</p>
            <p className="font-display text-2xl font-black tabular-nums">{value}</p>
          </Card>
        ))}
      </div>

      <section>
        <SectionTitle>Membership</SectionTitle>
        <Card className="p-5">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold">{formatNumber(profile.lifetime_points)} lifetime pts</span>
            <span className="text-muted">{lvl.next ? `${lvl.next.name} at ${formatNumber(lvl.next.min_points)}` : "Max level"}</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg-2">
            <div className="h-full rounded-full bg-accent" style={{ width: `${lvl.progress * 100}%` }} />
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2">
            {levels.map((l) => (
              <div key={l.code} className={`rounded-xl border p-2 text-center ${l.code === lvl.current.code ? "border-accent/50 bg-accent/8" : "border-line"}`}>
                <p className="font-display text-[11px] font-black uppercase" style={{ color: l.color }}>{l.name}</p>
                <p className="text-[10px] text-muted">{formatNumber(l.min_points)}+</p>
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
          <p className="text-muted">Email</p><p className="font-semibold">{profile.email}</p>
          <p className="mt-3 text-muted">Phone</p><p className="font-semibold">{profile.phone ?? "—"}</p>
        </div>
        {links.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex items-center gap-3 p-4 font-semibold">
            <Icon className="size-5 text-accent" /> <span className="flex-1">{label}</span> <ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
        <form action={logoutAction}>
          <button className="flex w-full items-center gap-3 p-4 font-semibold text-error"><LogOut className="size-5" /> Log out</button>
        </form>
      </Card>
    </div>
  );
}
