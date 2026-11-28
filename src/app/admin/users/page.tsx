import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Badge, Button, Input } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDate, formatNumber } from "@/lib/format";

export const metadata = { title: "Users" };
export const dynamic = "force-dynamic";

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { q = "", page = "1" } = await searchParams;
  const { supabase } = await requireRole(["super_admin"], "/admin/users");
  const pageNum = Math.max(1, Number(page) || 1);
  const size = 50;
  let query = supabase
    .from("profiles")
    .select("id, first_name, last_name, email, phone, role, status, points_balance, level_code, created_at, check_ins(count), user_rewards(count)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((pageNum - 1) * size, pageNum * size - 1);
  const needle = q.trim().replace(/[%,()]/g, "");
  if (needle) query = query.or(`email.ilike.%${needle}%,first_name.ilike.%${needle}%,last_name.ilike.%${needle}%,phone.ilike.%${needle}%`);
  const { data, count } = await query;

  return (
    <>
      <AdminHeader title="Users" subtitle={`${count ?? 0} accounts`} />
      <form className="mb-4 flex max-w-lg gap-2">
        <Input name="q" defaultValue={q} placeholder="Search name, email or phone" aria-label="Search users" />
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      <Table head={["Name", "Contact", "Registered", "Points", "Level", "Check-ins", "Rewards", "Status"]} empty={!data?.length}>
        {(data ?? []).map((u) => (
          <tr key={u.id}>
            <Td><RowLink href={`/admin/users/${u.id}`}>{u.first_name} {u.last_name}</RowLink>{u.role !== "customer" && <Badge tone="accent" className="ml-2">{u.role.replace("_", " ")}</Badge>}</Td>
            <Td><p>{u.email}</p><p className="text-xs text-muted">{u.phone ?? "—"}</p></Td>
            <Td>{formatDate(u.created_at)}</Td>
            <Td className="tabular-nums">{formatNumber(u.points_balance)}</Td>
            <Td className="uppercase">{u.level_code ?? "—"}</Td>
            <Td className="tabular-nums">{(u.check_ins as unknown as { count: number }[])?.[0]?.count ?? 0}</Td>
            <Td className="tabular-nums">{(u.user_rewards as unknown as { count: number }[])?.[0]?.count ?? 0}</Td>
            <Td><Badge tone={u.status === "active" ? "success" : "error"}>{u.status}</Badge></Td>
          </tr>
        ))}
      </Table>
      {(count ?? 0) > size && (
        <div className="mt-4 flex gap-2 text-sm">
          {pageNum > 1 && <a className="text-accent" href={`?q=${encodeURIComponent(q)}&page=${pageNum - 1}`}>← Previous</a>}
          {pageNum * size < (count ?? 0) && <a className="text-accent" href={`?q=${encodeURIComponent(q)}&page=${pageNum + 1}`}>Next →</a>}
        </div>
      )}
    </>
  );
}
