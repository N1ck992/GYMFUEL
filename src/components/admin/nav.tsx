"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Building2, Gift, LayoutDashboard, Megaphone, MapPin, Settings, ShieldAlert, Ticket, UserCog, Users } from "lucide-react";
import { clsx } from "clsx";

const items = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/venues", label: "Venues", icon: Building2 },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/rewards", label: "Rewards", icon: Gift },
  { href: "/admin/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/admin/check-ins", label: "Check-ins", icon: MapPin },
  { href: "/admin/redemptions", label: "Redemptions", icon: Ticket },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/staff", label: "Staff", icon: UserCog },
  { href: "/admin/security", label: "Security", icon: ShieldAlert },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 no-scrollbar lg:flex-col lg:px-3 lg:pb-0" aria-label="Admin">
      {items.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={clsx("flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
              active ? "bg-accent text-accent-ink" : "text-muted hover:bg-card hover:text-text")}>
            <Icon className="size-4" /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
