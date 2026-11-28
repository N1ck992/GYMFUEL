import { NotificationList } from "@/components/notification-list";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const { supabase, profile } = await requireUser("/notifications");
  const { data } = await supabase.from("notifications").select("*").eq("user_id", profile.id)
    .order("created_at", { ascending: false }).limit(100);
  return (
    <>
      <PageTitle title="Notifications" />
      <NotificationList items={data ?? []} />
    </>
  );
}
