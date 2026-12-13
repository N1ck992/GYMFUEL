import Link from "next/link";
import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";

export async function LegalPage({ kind }: { kind: "terms" | "privacy" }) {
  const { t } = await getI18n();
  const count = kind === "terms" ? 11 : 10;
  const sections = Array.from({ length: count }, (_, i) => i + 1).map((n) => ({
    h: t(`legal.${kind}.h${n}` as MessageKey),
    p: t(`legal.${kind}.p${n}` as MessageKey),
  }));
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <div className="flex items-center justify-between">
        <Link href="/"><Logo size="sm" /></Link>
        <LanguageSwitcher />
      </div>
      <h1 className="mt-10 font-display text-4xl font-black uppercase">{t(kind === "terms" ? "legal.terms" : "legal.privacy")}</h1>
      <p className="mt-2 text-sm text-muted">{t("legal.updated")}</p>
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
