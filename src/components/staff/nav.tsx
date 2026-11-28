"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ListChecks, Megaphone, ScanLine, Settings } from "lucide-react";
import { clsx } from "clsx";

const items = [
  { href: "/staff", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/staff/activity", label: "Activity", icon: ListChecks },
  { href: "/staff/scan", label: "Scan", icon: ScanLine, primary: true },
  { href: "/staff/promotions", label: "Promos", icon: Megaphone },
  { href: "/staff/settings", label: "Settings", icon: Settings },
];

export function StaffNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-line bg-bg-2/95 px-3 pt-2 backdrop-blur-xl safe-bottom" aria-label="Venue">
      <ul className="grid grid-cols-5 items-end">
        {items.map(({ href, label, icon: Icon, primary, exact }) => {
          const active = exact ? path === href : path.startsWith(href) || (href === "/staff/scan" && path.startsWith("/staff/redeem"));
          if (primary) {
            return (
              <li key={href} className="flex justify-center">
                <Link href={href} aria-label="Scan reward" className="-mt-7 grid size-16 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_8px_30px_rgb(198_255_69/0.35)] active:scale-95">
                  <Icon className="size-7" strokeWidth={2.5} />
                </Link>
              </li>
            );
          }
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined}
                className={clsx("flex flex-col items-center gap-1 py-1.5 text-[10px] font-bold uppercase tracking-wider", active ? "text-accent" : "text-muted")}>
                <Icon className="size-6" strokeWidth={active ? 2.4 : 1.8} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
