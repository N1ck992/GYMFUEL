import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand";
import { AdminNav } from "@/components/admin/nav";
import { requireRole } from "@/lib/auth";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getI18n } from "@/i18n/server";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · GYMFUEL Admin" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireRole(["super_admin"], "/admin");
  const { t } = await getI18n();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="print:hidden sticky top-0 z-30 border-b border-line bg-bg-2/95 backdrop-blur-xl lg:h-dvh lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-2 px-4 pb-3 lg:px-5 pt-[max(env(safe-area-inset-top),0.9rem)] lg:block lg:pb-6 lg:pt-6">
          <div className="flex items-center gap-3 lg:justify-between">
            <Link href="/admin"><Logo size="sm" /></Link>
            <Link href="/profile" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-line-2 px-3 py-1.5 text-xs font-bold text-text hover:border-accent hover:text-accent">
              <ArrowLeft className="size-3.5" /> {t("admin.backToApp")}
            </Link>
          </div>
          <div className="flex items-center gap-3 lg:mt-3 lg:justify-between">
            <p className="hidden text-[10px] font-bold uppercase tracking-[0.2em] text-accent sm:block">{t("role.super_admin")}</p>
            <LanguageSwitcher align="left" />
          </div>
        </div>
        <AdminNav />
        <div className="hidden px-5 pt-6 text-xs text-muted lg:block">
          <p className="truncate">{profile.email}</p>
          <div className="mt-2 flex gap-3">
            <Link href="/staff" className="font-semibold text-text">{t("admin.venueApp")}</Link>
            <Link href="/home" className="font-semibold text-text">{t("admin.customerApp")}</Link>
          </div>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10">{children}</main>
    </div>
  );
}
