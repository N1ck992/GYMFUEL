import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { Badge, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.security") };
}
export const dynamic = "force-dynamic";

export default async function AdminSecurity() {
  const { supabase } = await requireRole(["super_admin"], "/admin/security");
  const { t, dateTime } = await getI18n();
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
      <AdminHeader title={t("adminNav.security")} subtitle={t("admin.securitySubtitle")} />
      {flagged.length > 0 && (
        <section className="mb-8">
          <SectionTitle>{t("admin.flagged")}</SectionTitle>
          <Table head={[t("admin.user"), t("admin.events"), t("admin.mediumHigh")]}>
            {flagged.map(([id, r]) => <tr key={id}><Td><a href={`/admin/users/${id}`} className="font-semibold hover:text-accent">{r.name}</a></Td><Td>{r.count}</Td><Td className="text-warning">{r.high}</Td></tr>)}
          </Table>
        </section>
      )}
      <section className="mb-8">
        <SectionTitle>{t("admin.suspicious")}</SectionTitle>
        <Table head={[t("admin.colTime"), t("admin.event"), t("admin.severity"), t("admin.user"), t("admin.colVenue"), t("admin.details")]} empty={!events?.length}>
          {(events ?? []).map((e) => {
            const u = e.user as unknown as { id: string; first_name: string; last_name: string } | null;
            return (
              <tr key={e.id}>
                <Td className="whitespace-nowrap">{dateTime(e.created_at)}</Td>
                <Td>{t(`event.${e.event_type}` as MessageKey)}</Td>
                <Td><Badge tone={e.severity === "high" ? "error" : e.severity === "medium" ? "warning" : "muted"}>{t(`severity.${e.severity}` as MessageKey)}</Badge></Td>
                <Td>{u ? <a href={`/admin/users/${u.id}`} className="hover:text-accent">{u.first_name} {u.last_name}</a> : "—"}</Td>
                <Td>{(e.venue as unknown as { name: string } | null)?.name ?? "—"}</Td>
                <Td className="max-w-xs truncate font-mono text-xs text-muted">{JSON.stringify(e.details)}</Td>
              </tr>
            );
          })}
        </Table>
      </section>
      <section>
        <SectionTitle>{t("admin.auditLog")}</SectionTitle>
        <Table head={[t("admin.colTime"), t("admin.actor"), t("admin.action"), t("admin.entity")]} empty={!audit?.length}>
          {(audit ?? []).map((a) => {
            const actor = a.actor as unknown as { first_name: string; last_name: string } | null;
            return (
              <tr key={a.id}>
                <Td className="whitespace-nowrap">{dateTime(a.created_at)}</Td>
                <Td>{actor ? `${actor.first_name} ${actor.last_name}` : t("admin.system")}</Td>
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
