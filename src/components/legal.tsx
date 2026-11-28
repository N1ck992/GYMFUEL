import Link from "next/link";
import { Logo } from "@/components/brand";

export function LegalPage({ title, sections }: { title: string; sections: { h: string; p: string }[] }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <Link href="/"><Logo size="sm" /></Link>
      <h1 className="mt-10 font-display text-4xl font-black uppercase">{title}</h1>
      <p className="mt-2 text-sm text-muted">Template text — have it reviewed by your legal counsel before launch.</p>
      <div className="mt-8 space-y-6">
        {sections.map((s) => (
          <section key={s.h}>
            <h2 className="font-display text-lg font-extrabold uppercase">{s.h}</h2>
            <p className="mt-2 leading-relaxed text-muted">{s.p}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
