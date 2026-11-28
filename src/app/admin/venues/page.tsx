import { Plus } from "lucide-react";
import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Badge, ButtonLink } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { CATEGORY_LABELS } from "@/lib/format";
import type { Overview } from "@/lib/admin-stats";
import type { Venue } from "@/lib/types";

export const metadata = { title: "Venues" };
export const dynamic = "force-dynamic";

export default async function AdminVenues() {
  const { supabase } = await requireRole(["super_admin"], "/admin/venues");
  const [{ data: venues }, { data: stats }] = await Promise.all([
    supabase.from("venues").select("*").order("created_at", { ascending: false }),
    supabase.rpc("admin_overview", { p_days: 365 }),
  ]);
  const perf = new Map(((stats as Overview)?.top_venues ?? []).map((v) => [v.id, v]));
  return (
    <>
      <AdminHeader title="Venues" subtitle="Partner establishments and their QR codes." action={<ButtonLink href="/admin/venues/new"><Plus className="size-4" /> New venue</ButtonLink>} />
      <Table head={["Venue", "Category", "Status", "Check-ins (1y)", "Customers", "Redeemed"]} empty={!venues?.length}>
        {((venues ?? []) as Venue[]).map((v) => {
          const p = perf.get(v.id);
          return (
            <tr key={v.id}>
              <Td><RowLink href={`/admin/venues/${v.id}`}>{v.name}</RowLink><p className="text-xs text-muted">{v.address}</p></Td>
              <Td>{CATEGORY_LABELS[v.category]}</Td>
              <Td><Badge tone={v.status === "active" ? "success" : "error"}>{v.status}</Badge>{!v.checkin_enabled && <Badge tone="warning" className="ml-1">check-in off</Badge>}</Td>
              <Td className="tabular-nums">{p?.checkins ?? 0}</Td><Td className="tabular-nums">{p?.customers ?? 0}</Td><Td className="tabular-nums">{p?.redemptions ?? 0}</Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
