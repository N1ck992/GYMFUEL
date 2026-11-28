import { removeStaffAction } from "@/app/actions/admin";
import { AssignStaffForm, CreateStaffForm } from "@/components/admin/staff-forms";
import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { Badge, Button, Card, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Staff" };
export const dynamic = "force-dynamic";

export default async function AdminStaff() {
  const { supabase } = await requireRole(["super_admin"], "/admin/staff");
  const [{ data: staff }, { data: venues }] = await Promise.all([
    supabase.from("venue_staff").select("id, staff_role, can_edit_promotions, created_at, venue:venues(name), profile:profiles(first_name, last_name, email, status)").order("created_at", { ascending: false }),
    supabase.from("venues").select("id, name").order("name"),
  ]);
  const hasServiceKey = !!process.env.SUPABASE_SERVICE_ROLE_KEY;
  return (
    <>
      <AdminHeader title="Staff" subtitle="Venue employees can only access the venues they're assigned to." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6"><SectionTitle>Assign existing account</SectionTitle><AssignStaffForm venues={venues ?? []} /></Card>
        <Card className="p-6">
          <SectionTitle>Create venue admin account</SectionTitle>
          {hasServiceKey ? <CreateStaffForm venues={venues ?? []} /> : <p className="text-sm text-muted">Set <code>SUPABASE_SERVICE_ROLE_KEY</code> on the server to create accounts here. Meanwhile, ask staff to register and assign them by email.</p>}
        </Card>
      </div>
      <div className="mt-8">
        <Table head={["Employee", "Venue", "Role", "Promotions", "Since", ""]} empty={!staff?.length}>
          {(staff ?? []).map((s) => {
            const p = s.profile as unknown as { first_name: string; last_name: string; email: string; status: string };
            return (
              <tr key={s.id}>
                <Td><p className="font-semibold">{p.first_name} {p.last_name}</p><p className="text-xs text-muted">{p.email}</p></Td>
                <Td>{(s.venue as unknown as { name: string } | null)?.name}</Td>
                <Td><Badge tone={s.staff_role === "manager" ? "accent" : "muted"}>{s.staff_role}</Badge>{p.status !== "active" && <Badge tone="error" className="ml-1">{p.status}</Badge>}</Td>
                <Td>{s.can_edit_promotions ? "Can edit" : "View only"}</Td>
                <Td>{formatDate(s.created_at)}</Td>
                <Td><form action={removeStaffAction}><input type="hidden" name="id" value={s.id} /><Button size="sm" variant="danger">Remove</Button></form></Td>
              </tr>
            );
          })}
        </Table>
      </div>
    </>
  );
}
