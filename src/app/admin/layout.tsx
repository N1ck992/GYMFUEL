import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { AdminNav } from "@/components/admin/nav";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · GYMFUEL Admin" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireRole(["super_admin"], "/admin");
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="print:hidden sticky top-0 z-30 border-b border-line bg-bg-2/95 backdrop-blur-xl lg:h-dvh lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 pb-3 pt-[max(env(safe-area-inset-top),0.9rem)] lg:block lg:pb-6 lg:pt-6">
          <Link href="/admin"><Logo size="sm" /></Link>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-accent lg:mt-2">Super admin</p>
        </div>
        <AdminNav />
        <div className="hidden px-5 pt-6 text-xs text-muted lg:block">
          <p className="truncate">{profile.email}</p>
          <div className="mt-2 flex gap-3">
            <Link href="/staff" className="font-semibold text-text">Venue app</Link>
            <Link href="/home" className="font-semibold text-text">Customer app</Link>
          </div>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10">{children}</main>
    </div>
  );
}
