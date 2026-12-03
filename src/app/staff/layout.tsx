import type { Metadata } from "next";
import { Store } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { Logo } from "@/components/brand";
import { StaffNav } from "@/components/staff/nav";
import { Button, EmptyState } from "@/components/ui";
import { requireStaff } from "@/lib/staff";
import { LanguageSwitcher } from "@/components/language-switcher";
import { InstallBanner } from "@/components/install/install-banner";
import { getI18n } from "@/i18n/server";

export const metadata: Metadata = {
  title: { default: "GYMFUEL Venue", template: "%s · GYMFUEL Venue" },
  manifest: "/staff.webmanifest",
  appleWebApp: { capable: true, title: "GYMFUEL Venue", statusBarStyle: "black-translucent" },
};

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const { current } = await requireStaff();
  const { t } = await getI18n();
  if (!current) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5">
        <EmptyState icon={<Store className="size-7" />} title={t("staff.noVenueTitle")} body={t("staff.noVenueBody")}
          action={<form action={logoutAction}><Button variant="secondary">{t("common.logout")}</Button></form>} />
      </main>
    );
  }
  return (
    <div className="mx-auto min-h-dvh w-full max-w-md">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-bg-2/90 px-5 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)] backdrop-blur-xl">
        <Logo size="sm" />
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 text-right">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-accent">{t("staff.venueMode")}</p>
            <p className="truncate text-sm font-bold">{current.venue.name}</p>
          </div>
          <LanguageSwitcher />
        </div>
      </header>
      <div className="pt-3"><InstallBanner app="venue" /></div>
      <main className="px-5 pb-32 pt-2">{children}</main>
      <StaffNav />
    </div>
  );
}
