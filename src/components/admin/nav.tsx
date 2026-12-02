"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, LifeBuoy, Building2, Gift, LayoutDashboard, Megaphone, MapPin, MessageSquareText, Receipt, Scale, Settings, ShieldAlert, ShoppingBag, Ticket, UserCog, Users } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";

const items: { href: string; label: MessageKey; icon: typeof Users; exact?: boolean }[] = [
  { href: "/admin", label: "adminNav.overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/venues", label: "adminNav.venues", icon: Building2 },
  { href: "/admin/products", label: "adminNav.products", icon: ShoppingBag },
  { href: "/admin/orders", label: "adminNav.orders", icon: Receipt },
  { href: "/admin/settlement", label: "adminNav.settlement", icon: Scale },
  { href: "/admin/support", label: "adminNav.support", icon: LifeBuoy },
  { href: "/admin/reviews", label: "adminNav.reviews", icon: MessageSquareText },
  { href: "/admin/users", label: "adminNav.users", icon: Users },
  { href: "/admin/rewards", label: "nav.rewards", icon: Gift },
  { href: "/admin/campaigns", label: "adminNav.campaigns", icon: Megaphone },
  { href: "/admin/check-ins", label: "adminNav.checkins", icon: MapPin },
  { href: "/admin/redemptions", label: "adminNav.redemptions", icon: Ticket },
  { href: "/admin/analytics", label: "adminNav.analytics", icon: BarChart3 },
  { href: "/admin/staff", label: "adminNav.staff", icon: UserCog },
  { href: "/admin/security", label: "adminNav.security", icon: ShieldAlert },
  { href: "/admin/settings", label: "staffNav.settings", icon: Settings },
];

export function AdminNav() {
  const path = usePathname();
  const { t } = useI18n();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 no-scrollbar lg:flex-col lg:px-3 lg:pb-0" aria-label={t("role.super_admin")}>
      {items.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={clsx("flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
              active ? "bg-accent text-accent-ink" : "text-muted hover:bg-card hover:text-text")}>
            <Icon className="size-4" /> {t(label)}
          </Link>
        );
      })}
    </nav>
  );
}
