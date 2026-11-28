"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Gift, Home, ScanLine, User } from "lucide-react";
import { clsx } from "clsx";

const items = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/scan", label: "Scan", icon: ScanLine, primary: true },
  { href: "/rewards", label: "Rewards", icon: Gift },
  { href: "/profile", label: "Profile", icon: User },
];

export function CustomerNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-line bg-bg/90 px-3 pt-2 backdrop-blur-xl safe-bottom" aria-label="Main">
      <ul className="grid grid-cols-5 items-end">
        {items.map(({ href, label, icon: Icon, primary }) => {
          const active = path === href || path.startsWith(href + "/");
          if (primary) {
            return (
              <li key={href} className="flex justify-center">
                <Link href={href} aria-label="Scan QR code"
                  className="-mt-7 grid size-16 place-items-center rounded-2xl bg-accent text-accent-ink shadow-[0_8px_30px_rgb(198_255_69/0.35)] transition active:scale-95">
                  <Icon className="size-7" strokeWidth={2.5} />
                </Link>
              </li>
            );
          }
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined}
                className={clsx("flex flex-col items-center gap-1 py-1.5 text-[10px] font-bold uppercase tracking-wider transition", active ? "text-accent" : "text-muted")}>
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
