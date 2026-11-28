import { notFound } from "next/navigation";
import { PhoneOtpForm } from "@/components/auth-forms";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/format";

export const metadata = { title: "Phone login" };

export default async function PhoneLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!env.phoneOtp) notFound();
  const { next } = await searchParams;
  return (
    <>
      <h1 className="font-display text-4xl font-black uppercase leading-none">Phone<br />login</h1>
      <p className="mb-8 mt-3 text-muted">For accounts with a registered phone number.</p>
      <PhoneOtpForm next={safeNext(next)} />
    </>
  );
}
