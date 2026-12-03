import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { Logo } from "@/components/brand";
import { CustomerNav } from "@/components/customer/nav";
import { LanguageSwitcher } from "@/components/language-switcher";
import { InstallBanner } from "@/components/install/install-banner";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile } = await requireUser("/home");
  // Venue staff get their dedicated work app, not the customer interface.
  if (profile.role === "staff") redirect("/staff");
  const { t } = await getI18n();

  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", profile.id)
    .eq("is_read", false);

  return (
    <div className="mx-auto min-h-dvh w-full max-w-md">
      <header className="sticky top-0 z-30 flex items-center justify-between bg-bg/85 px-5 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)] backdrop-blur-xl">
        <Link href="/home" aria-label={t("nav.home")}><Logo size="sm" /></Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <Link href="/notifications" className="relative grid size-11 place-items-center rounded-full border border-line bg-card"
            aria-label={count ? t("nav.notificationsUnread", { n: count }) : t("nav.notifications")}>
            <Bell className="size-5" />
            {!!count && (
              <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-black text-accent-ink">
                {count > 9 ? "9+" : count}
              </span>
            )}
          </Link>
        </div>
      </header>
      <InstallBanner />
      <main className="px-5 pb-32 pt-2">{children}</main>
      <CustomerNav />
    </div>
  );
}
