import { WifiOff } from "lucide-react";
import { Logo } from "@/components/brand";

export const metadata = { title: "Offline" };
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo size="sm" />
      <WifiOff className="mt-12 size-12 text-muted" />
      <h1 className="mt-6 font-display text-3xl font-black uppercase">You&apos;re offline</h1>
      <p className="mt-2 text-muted">Check-ins and redemptions need a connection so they can be validated securely. Reconnect and try again.</p>
    </main>
  );
}
