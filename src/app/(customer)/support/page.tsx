import { LifeBuoy } from "lucide-react";
import { Card, PageTitle } from "@/components/ui";
import { SupportComposer } from "@/components/support/composer";
import { SupportThread, type SupportMessage } from "@/components/support/thread";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("support.title") };
}
export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const { supabase, profile } = await requireUser("/support");
  const { t, dateTime } = await getI18n();
  const { data: messages } = await supabase.from("support_messages").select("id, from_admin, body, created_at")
    .eq("thread_user_id", profile.id).order("created_at").limit(200);
  await supabase.rpc("support_mark_read");
  await supabase.from("notifications").update({ is_read: true }).eq("user_id", profile.id).eq("kind", "support_reply").eq("is_read", false);

  return (
    <div className="space-y-6">
      <PageTitle title={t("support.title")} subtitle={t("support.subtitle")} />
      {messages?.length ? (
        <SupportThread messages={messages as SupportMessage[]} mine="member" dateTime={dateTime}
          labels={{ member: t("support.you"), admin: t("support.team") }} />
      ) : (
        <Card className="flex items-start gap-3 p-4 text-sm text-muted">
          <LifeBuoy className="size-5 shrink-0 text-accent" /> {t("support.empty")}
        </Card>
      )}
      <Card className="p-4"><SupportComposer /></Card>
    </div>
  );
}
