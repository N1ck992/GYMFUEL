import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.support") };
}
export const dynamic = "force-dynamic";

export default async function AdminSupport() {
  const { supabase } = await requireRole(["super_admin"], "/admin/support");
  const { t, dateTime } = await getI18n();
  const { data: threads } = await supabase.from("support_threads")
    .select("user_id, status, admin_unread, last_message_at, user:profiles(first_name, last_name, email, phone)")
    .order("admin_unread", { ascending: false }).order("last_message_at", { ascending: false }).limit(200);
  const { data: last } = await supabase.from("support_messages").select("thread_user_id, body, from_admin, created_at")
    .in("thread_user_id", (threads ?? []).map((th) => th.user_id)).order("created_at", { ascending: false }).limit(1000);
  const lastBy = new Map<string, { body: string; from_admin: boolean }>();
  for (const m of last ?? []) if (!lastBy.has(m.thread_user_id)) lastBy.set(m.thread_user_id, m);
  const tone = { open: "warning", answered: "success", closed: "muted" } as const;

  return (
    <>
      <AdminHeader title={t("adminNav.support")} subtitle={t("support.adminSubtitle")} />
      <Table head={[t("admin.user"), t("support.lastMessage"), t("support.status"), t("admin.colTime")]} empty={!threads?.length}>
        {(threads ?? []).map((th) => {
          const u = th.user as unknown as { first_name: string; last_name: string; email: string; phone: string | null } | null;
          const m = lastBy.get(th.user_id);
          return (
            <tr key={th.user_id} className={th.admin_unread ? "font-semibold" : undefined}>
              <Td>
                <RowLink href={`/admin/support/${th.user_id}`}>{u ? `${u.first_name} ${u.last_name}` : "—"}</RowLink>
                <p className="text-xs font-normal text-muted">{u?.phone ?? u?.email}</p>
              </Td>
              <Td className="max-w-md"><p className="line-clamp-2 text-sm">{m ? `${m.from_admin ? `${t("support.team")}: ` : ""}${m.body}` : "—"}</p></Td>
              <Td>
                <Badge tone={tone[th.status as keyof typeof tone]}>{t(`support.st.${th.status}` as "support.st.open")}</Badge>
                {th.admin_unread && <Badge tone="accent" className="ml-1">{t("support.new")}</Badge>}
              </Td>
              <Td className="whitespace-nowrap">{dateTime(th.last_message_at)}</Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
