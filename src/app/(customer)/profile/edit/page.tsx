import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProfileForm } from "@/components/customer/profile-form";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("profile.edit") };
}

export default async function EditProfilePage() {
  const { profile } = await requireUser("/profile/edit");
  const { t } = await getI18n();
  return (
    <>
      <Link href="/profile" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted"><ArrowLeft className="size-4" /> {t("nav.profile")}</Link>
      <PageTitle title={t("profile.edit")} />
      <ProfileForm profile={profile} />
    </>
  );
}
