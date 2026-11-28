import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleButton, RegisterForm } from "@/components/auth-forms";
import { getSession, homeForRole } from "@/lib/auth";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/format";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string; ref?: string }> }) {
  const sp = await searchParams;
  const { profile } = await getSession();
  if (profile) redirect(homeForRole(profile.role));
  const next = safeNext(sp.next);
  return (
    <>
      <h1 className="font-display text-4xl font-black uppercase leading-none">Join the<br /><span className="text-accent">club</span></h1>
      <p className="mb-8 mt-3 text-muted">Create your account and get your first reward on your first check-in.</p>
      {env.googleAuth && (
        <div className="mb-6">
          <GoogleButton next={next} />
        </div>
      )}
      <RegisterForm next={next} referral={sp.ref?.slice(0, 16)} />
      <p className="mt-8 text-center text-sm text-muted">
        Already a member?{" "}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-accent">Log in</Link>
      </p>
    </>
  );
}
