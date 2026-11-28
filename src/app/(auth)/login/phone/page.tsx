import { notFound } from "next/navigation";
import { PhoneOtpForm } from "@/components/auth-forms";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/format";
import { getI18n } from "@/i18n/server";

export default async function PhoneLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!env.phoneOtp) notFound();
  const { next } = await searchParams;
  const { t } = await getI18n();
  return (
    <>
      <h1 className="font-display text-4xl font-black uppercase leading-none">{t("auth.phoneTitle")}</h1>
      <p className="mb-8 mt-3 text-muted">{t("auth.phoneSubtitle")}</p>
      <PhoneOtpForm next={safeNext(next)} />
    </>
  );
}
