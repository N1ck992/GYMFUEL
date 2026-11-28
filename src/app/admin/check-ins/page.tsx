import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Button, Select } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Check-ins" };
export const dynamic = "force-dynamic";

export default async function AdminCheckIns({ searchParams }: { searchParams: Promise<{ venue?: string }> }) {
  const { venue } = await searchParams;
  const { supabase } = await requireRole(["super_admin"], "/admin/check-ins");
  let q = supabase.from("check_ins")
    .select("id, created_at, points_earned, distance_m, user:profiles(id, first_name, last_name, email), venue:venues(id, name), campaign:campaigns(name)", { count: "exact" })
    .order("created_at", { ascending: false }).limit(200);
  if (venue && /^[0-9a-f-]{36}$/i.test(venue)) q = q.eq("venue_id", venue);
  const [{ data, count }, { data: venues }] = await Promise.all([q, supabase.from("venues").select("id, name").order("name")]);
  return (
    <>
      <AdminHeader title="Check-ins" subtitle={`${count ?? 0} total${venue ? " at this venue" : ""} · latest 200 shown`} />
      <form className="mb-4 flex max-w-md gap-2">
        <Select name="venue" defaultValue={venue ?? ""} aria-label="Filter by venue">
          <option value="">All venues</option>
          {(venues ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
        <Button variant="secondary" type="submit">Filter</Button>
      </form>
      <Table head={["Time", "Customer", "Venue", "Points", "Campaign", "GPS"]} empty={!data?.length}>
        {(data ?? []).map((c) => {
          const u = c.user as unknown as { id: string; first_name: string; last_name: string; email: string } | null;
          const v = c.venue as unknown as { id: string; name: string } | null;
          return (
            <tr key={c.id}>
              <Td className="whitespace-nowrap">{formatDateTime(c.created_at)}</Td>
              <Td>{u ? <RowLink href={`/admin/users/${u.id}`}>{u.first_name} {u.last_name}</RowLink> : "—"}</Td>
              <Td>{v?.name}</Td>
              <Td className="tabular-nums text-accent">+{c.points_earned}</Td>
              <Td className="text-muted">{(c.campaign as unknown as { name: string } | null)?.name ?? "—"}</Td>
              <Td className="text-muted">{c.distance_m != null ? `${c.distance_m} m` : "—"}</Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
