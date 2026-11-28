import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.redemptions") };
}
export const dynamic = "force-dynamic";

export default async function AdminRedemptions() {
  const { supabase } = await requireRole(["super_admin"], "/admin/redemptions");
  const { t, dateTime } = await getI18n();
  const { data, count } = await supabase.from("reward_redemptions")
    .select("id, created_at, user:profiles!reward_redemptions_user_id_fkey(id, first_name, last_name), staff:profiles!reward_redemptions_staff_id_fkey(first_name, last_name), reward:rewards(title), venue:venues(name)", { count: "exact" })
    .order("created_at", { ascending: false }).limit(200);
  return (
    <>
      <AdminHeader title={t("adminNav.redemptions")} subtitle={t("admin.totalLatest", { n: count ?? 0 })} />
      <Table head={[t("admin.colTime"), t("redeem.customer"), t("admin.colReward"), t("admin.colVenue"), t("admin.confirmedBy")]} empty={!data?.length}>
        {(data ?? []).map((r) => {
          const u = r.user as unknown as { id: string; first_name: string; last_name: string } | null;
          const s = r.staff as unknown as { first_name: string; last_name: string } | null;
          return (
            <tr key={r.id}>
              <Td className="whitespace-nowrap">{dateTime(r.created_at)}</Td>
              <Td>{u ? <RowLink href={`/admin/users/${u.id}`}>{u.first_name} {u.last_name}</RowLink> : "—"}</Td>
              <Td className="font-semibold">{(r.reward as unknown as { title: string } | null)?.title}</Td>
              <Td>{(r.venue as unknown as { name: string } | null)?.name}</Td>
              <Td className="text-muted">{s ? `${s.first_name} ${s.last_name}` : "—"}</Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
