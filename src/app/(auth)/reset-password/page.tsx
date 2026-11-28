import { redirect } from "next/navigation";
import { ResetForm } from "@/components/auth-forms";
import { getSession } from "@/lib/auth";

export const metadata = { title: "New password" };

export default async function ResetPage() {
  const { user } = await getSession();
  if (!user) redirect("/forgot-password");
  return (
    <>
      <h1 className="font-display text-4xl font-black uppercase leading-none">New<br />password</h1>
      <p className="mb-8 mt-3 text-muted">Choose a strong password. Other devices will be signed out.</p>
      <ResetForm />
    </>
  );
}
