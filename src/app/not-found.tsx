import { ButtonLink } from "@/components/ui";
import { Logo } from "@/components/brand";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo size="sm" />
      <p className="mt-12 font-display text-7xl font-black text-accent">404</p>
      <h1 className="mt-2 font-display text-2xl font-black uppercase">Not found</h1>
      <p className="mt-2 text-muted">This page doesn&apos;t exist or you don&apos;t have access to it.</p>
      <ButtonLink href="/" size="lg" className="mt-8 w-full">Back to GYMFUEL CLUB</ButtonLink>
    </main>
  );
}
