"use client";
import { AlertTriangle } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <AlertTriangle className="size-12 text-warning" />
      <h1 className="mt-6 font-display text-3xl font-black uppercase">Something went wrong</h1>
      <p className="mt-2 text-muted">Please try again. If it keeps happening, check your connection.</p>
      <div className="mt-8 grid w-full gap-3">
        <Button size="lg" onClick={reset}>Try again</Button>
        <ButtonLink href="/" variant="secondary" size="lg">Go home</ButtonLink>
      </div>
    </main>
  );
}
