import { logoutAction } from "@/app/actions/auth";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui";

export default function SuspendedPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5">
      <Logo size="sm" />
      <h1 className="mt-10 font-display text-4xl font-black uppercase">Account suspended</h1>
      <p className="mt-3 text-muted">Your account has been suspended by the platform administrator. Contact support if you think this is a mistake.</p>
      <form action={logoutAction} className="mt-8">
        <Button variant="secondary" size="lg" className="w-full">Log out</Button>
      </form>
    </main>
  );
}
