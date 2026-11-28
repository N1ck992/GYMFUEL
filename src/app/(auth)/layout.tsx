import Link from "next/link";
import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-10 pt-[max(env(safe-area-inset-top),1.25rem)]">
      <div className="mb-10 mt-2 flex items-center justify-between">
        <Link href="/" aria-label="GYMFUEL CLUB">
          <Logo size="sm" />
        </Link>
        <LanguageSwitcher />
      </div>
      <div className="animate-rise flex-1">{children}</div>
    </main>
  );
}
