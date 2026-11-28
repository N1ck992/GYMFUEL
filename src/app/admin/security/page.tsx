import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { Badge, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Security" };
export const dynamic = "force-dynamic";

export default async function AdminSecurity() {
  const { supabase } = await requireRole(["super_admin"], "/admin/security");
  const [{ data: events }, { data: audit }] = await Promise.all([
    supabase.from("security_events").select("id, event_type, severity, details, created_at, user:profiles(id, first_name, last_name, email), venue:venues(name)").order("created_at", { ascending: false }).limit(150),
    supabase.from("audit_logs").select("id, action, entity_type, entity_id, created_at, actor:profiles(first_name, last_name)").order("created_at", { ascending: false }).limit(100),
  ]);

  // Users with the most suspicious events in this window.
  const byUser = new Map<string, { name: string; count: number; high: number }>();
  (events ?? []).forEach((e) => {
    const u = e.user as unknown as { id: string; first_name: string; last_name: string } | null;
    if (!u) return;
    const row = byUser.get(u.id) ?? { name: `${u.first_name} ${u.last_name}`, count: 0, high: 0 };
    row.count++;
    if (e.severity !== "low") row.high++;
    byUser.set(u.id, row);
  });
  const flagged = [...byUser.entries()].filter(([, r]) => r.high > 0 || r.count >= 5).sort((a, b) => b[1].count - a[1].count);

  return (
    <>
      <AdminHeader title="Security" subtitle="Fraud signals, suspicious activity and administrative audit trail." />
      {flagged.length > 0 && (
        <section className="mb-8">
          <SectionTitle>Flagged accounts</SectionTitle>
          <Table head={["User", "Events", "Medium/high"]}>
            {flagged.map(([id, r]) => <tr key={id}><Td><a href={`/admin/users/${id}`} className="font-semibold hover:text-accent">{r.name}</a></Td><Td>{r.count}</Td><Td className="text-warning">{r.high}</Td></tr>)}
          </Table>
        </section>
      )}
      <section className="mb-8">
        <SectionTitle>Suspicious activity</SectionTitle>
        <Table head={["Time", "Event", "Severity", "User", "Venue", "Details"]} empty={!events?.length}>
          {(events ?? []).map((e) => {
            const u = e.user as unknown as { id: string; first_name: string; last_name: string } | null;
            return (
              <tr key={e.id}>
                <Td className="whitespace-nowrap">{formatDateTime(e.created_at)}</Td>
                <Td>{e.event_type.replace(/_/g, " ")}</Td>
                <Td><Badge tone={e.severity === "high" ? "error" : e.severity === "medium" ? "warning" : "muted"}>{e.severity}</Badge></Td>
                <Td>{u ? <a href={`/admin/users/${u.id}`} className="hover:text-accent">{u.first_name} {u.last_name}</a> : "—"}</Td>
                <Td>{(e.venue as unknown as { name: string } | null)?.name ?? "—"}</Td>
                <Td className="max-w-xs truncate font-mono text-xs text-muted">{JSON.stringify(e.details)}</Td>
              </tr>
            );
          })}
        </Table>
      </section>
      <section>
        <SectionTitle>Audit log</SectionTitle>
        <Table head={["Time", "Actor", "Action", "Entity"]} empty={!audit?.length}>
          {(audit ?? []).map((a) => {
            const actor = a.actor as unknown as { first_name: string; last_name: string } | null;
            return (
              <tr key={a.id}>
                <Td className="whitespace-nowrap">{formatDateTime(a.created_at)}</Td>
                <Td>{actor ? `${actor.first_name} ${actor.last_name}` : "system"}</Td>
                <Td className="font-semibold">{a.action.replace(/_/g, " ")}</Td>
                <Td className="font-mono text-xs text-muted">{a.entity_type} {a.entity_id?.slice(0, 8)}</Td>
              </tr>
            );
          })}
        </Table>
      </section>
    </>
  );
}
