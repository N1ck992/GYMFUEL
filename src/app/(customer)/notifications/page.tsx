import { NotificationList } from "@/components/notification-list";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("nav.notifications") };
}

export default async function NotificationsPage() {
  const { supabase, profile } = await requireUser("/notifications");
  const { t } = await getI18n();
  const { data } = await supabase.from("notifications").select("*").eq("user_id", profile.id)
    .order("created_at", { ascending: false }).limit(100);
  return (
    <>
      <PageTitle title={t("nav.notifications")} />
      <NotificationList items={data ?? []} />
    </>
  );
}
