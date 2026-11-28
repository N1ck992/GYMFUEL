import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProfileForm } from "@/components/customer/profile-form";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Edit profile" };

export default async function EditProfilePage() {
  const { profile } = await requireUser("/profile/edit");
  return (
    <>
      <Link href="/profile" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted"><ArrowLeft className="size-4" /> Profile</Link>
      <PageTitle title="Edit profile" />
      <ProfileForm profile={profile} />
    </>
  );
}
