import { removeStaffAction } from "@/app/actions/admin";
import { AssignStaffForm, CreateStaffForm } from "@/components/admin/staff-forms";
import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { Badge, Button, Card, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.staff") };
}
export const dynamic = "force-dynamic";

export default async function AdminStaff() {
  const { supabase } = await requireRole(["super_admin"], "/admin/staff");
  const { t, date } = await getI18n();
  const [{ data: staff }, { data: venues }] = await Promise.all([
    supabase.from("venue_staff").select("id, staff_role, can_edit_promotions, created_at, venue:venues(name), profile:profiles(first_name, last_name, email, status)").order("created_at", { ascending: false }),
    supabase.from("venues").select("id, name").order("name"),
  ]);
  const hasServiceKey = !!process.env.SUPABASE_SERVICE_ROLE_KEY;
  return (
    <>
      <AdminHeader title={t("adminNav.staff")} subtitle={t("admin.staffSubtitle")} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6"><SectionTitle>{t("admin.assignExisting")}</SectionTitle><AssignStaffForm venues={venues ?? []} /></Card>
        <Card className="p-6">
          <SectionTitle>{t("admin.createStaff")}</SectionTitle>
          {hasServiceKey ? <CreateStaffForm venues={venues ?? []} /> : <p className="text-sm text-muted">{t("admin.noServiceKey")}</p>}
        </Card>
      </div>
      <div className="mt-8">
        <Table head={[t("staff.employee"), t("admin.colVenue"), t("admin.role"), t("staff.promotions"), t("admin.since"), ""]} empty={!staff?.length}>
          {(staff ?? []).map((s) => {
            const p = s.profile as unknown as { first_name: string; last_name: string; email: string; status: string };
            return (
              <tr key={s.id}>
                <Td><p className="font-semibold">{p.first_name} {p.last_name}</p><p className="text-xs text-muted">{p.email}</p></Td>
                <Td>{(s.venue as unknown as { name: string } | null)?.name}</Td>
                <Td><Badge tone={s.staff_role === "manager" ? "accent" : "muted"}>{t(s.staff_role === "manager" ? "staffRole.manager" : "staffRole.staff")}</Badge>{p.status !== "active" && <Badge tone="error" className="ml-1">{t("admin.suspended")}</Badge>}</Td>
                <Td>{s.can_edit_promotions ? t("admin.canEdit") : t("admin.viewOnly")}</Td>
                <Td>{date(s.created_at)}</Td>
                <Td><form action={removeStaffAction}><input type="hidden" name="id" value={s.id} /><Button size="sm" variant="danger">{t("admin.remove")}</Button></form></Td>
              </tr>
            );
          })}
        </Table>
      </div>
    </>
  );
}
