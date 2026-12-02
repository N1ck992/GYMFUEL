import Link from "next/link";
import { notFound } from "next/navigation";
import { supportStatusAction } from "@/app/actions/support";
import { AdminHeader } from "@/components/admin/ui";
import { Badge, Button, Card } from "@/components/ui";
import { SupportComposer } from "@/components/support/composer";
import { SupportThread, type SupportMessage } from "@/components/support/thread";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.support") };
}
export const dynamic = "force-dynamic";

export default async function AdminSupportThread({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const { supabase } = await requireRole(["super_admin"], `/admin/support/${userId}`);
  const { t, dateTime } = await getI18n();
  const [{ data: thread }, { data: messages }, { data: user }] = await Promise.all([
    supabase.from("support_threads").select("status").eq("user_id", userId).maybeSingle(),
    supabase.from("support_messages").select("id, from_admin, body, created_at").eq("thread_user_id", userId).order("created_at").limit(500),
    supabase.from("profiles").select("first_name, last_name, email, phone").eq("id", userId).maybeSingle(),
  ]);
  if (!thread || !user) notFound();
  await supabase.rpc("admin_support_mark_read", { p_user: userId });
  const name = `${user.first_name} ${user.last_name}`;
  const next = thread.status === "closed" ? "open" : "closed";

  return (
    <>
      <AdminHeader title={name} subtitle={user.email.endsWith("@staff.invalid") ? user.phone ?? "" : `${user.email}${user.phone ? ` · ${user.phone}` : ""}`}
        action={<Badge tone={thread.status === "closed" ? "muted" : thread.status === "open" ? "warning" : "success"}>{t(`support.st.${thread.status}` as "support.st.open")}</Badge>} />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <Card className="p-5">
          <SupportThread messages={(messages ?? []) as SupportMessage[]} mine="admin" dateTime={dateTime}
            labels={{ member: user.first_name, admin: t("support.team") }} />
        </Card>
        <div className="space-y-4">
          <Card className="p-5"><SupportComposer userId={userId} /></Card>
          <form action={supportStatusAction}>
            <input type="hidden" name="user_id" value={userId} /><input type="hidden" name="status" value={next} />
            <Button variant="secondary" className="w-full">{next === "closed" ? t("support.close") : t("support.reopen")}</Button>
          </form>
          <Link href={`/admin/users/${userId}`} className="block text-center text-xs font-bold uppercase text-accent">{t("support.openProfile")}</Link>
        </div>
      </div>
    </>
  );
}
