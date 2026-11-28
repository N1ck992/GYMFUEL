import Link from "next/link";
import { ForgotForm } from "@/components/auth-forms";

export const metadata = { title: "Reset password" };

export default function ForgotPage() {
  return (
    <>
      <h1 className="font-display text-4xl font-black uppercase leading-none">Forgot<br />password?</h1>
      <p className="mb-8 mt-3 text-muted">Enter your email and we&apos;ll send you a secure reset link.</p>
      <ForgotForm />
      <Link href="/login" className="mt-8 block text-center text-sm font-semibold text-accent">Back to log in</Link>
    </>
  );
}
