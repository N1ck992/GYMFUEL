import Link from "next/link";
import { Logo } from "@/components/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-10 pt-[max(env(safe-area-inset-top),1.25rem)]">
      <Link href="/" className="mb-10 mt-2 self-start" aria-label="GYMFUEL CLUB home">
        <Logo size="sm" />
      </Link>
      <div className="animate-rise flex-1">{children}</div>
    </main>
  );
}
