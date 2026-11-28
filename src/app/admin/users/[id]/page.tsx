import { notFound } from "next/navigation";
import { userAdminAction } from "@/app/actions/admin";
import { Avatar } from "@/components/brand";
import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { Badge, Button, Card, Input, SectionTitle, Select, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { Profile } from "@/lib/types";

export const metadata = { title: "User" };
export const dynamic = "force-dynamic";

export default async function AdminUser({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile: me } = await requireRole(["super_admin"], `/admin/users/${id}`);
  const [{ data: user }, { data: checkins }, { data: rewards }, { data: ledger }, { data: flags }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("check_ins").select("id, created_at, points_earned, venue:venues(name)").eq("user_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("user_rewards").select("id, status, unlocked_at, expires_at, reward:rewards(title)").eq("user_id", id).order("unlocked_at", { ascending: false }).limit(20),
    supabase.from("points_transactions").select("id, amount, tx_type, description, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("security_events").select("id, event_type, severity, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
  ]);
  if (!user) notFound();
  const u = user as Profile;
  const self = u.id === me.id;

  return (
    <>
      <AdminHeader title={`${u.first_name} ${u.last_name}`} subtitle={`${u.email} · ${u.phone ?? "no phone"} · joined ${formatDate(u.created_at)}`}
        action={<Badge tone={u.status === "active" ? "success" : "error"}>{u.status}</Badge>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Points" value={formatNumber(u.points_balance)} accent />
            <Stat label="Lifetime" value={formatNumber(u.lifetime_points)} />
            <Stat label="Level" value={(u.level_code ?? "—").toUpperCase()} />
            <Stat label="Referral code" value={<span className="font-mono text-xl">{u.referral_code}</span>} />
          </div>
          <section><SectionTitle>Recent check-ins</SectionTitle>
            <Table head={["Venue", "Time", "Points"]} empty={!checkins?.length}>
              {(checkins ?? []).map((c) => <tr key={c.id}><Td>{(c.venue as unknown as { name: string } | null)?.name}</Td><Td>{formatDateTime(c.created_at)}</Td><Td>+{c.points_earned}</Td></tr>)}
            </Table>
          </section>
          <section><SectionTitle>Rewards</SectionTitle>
            <Table head={["Reward", "Status", "Unlocked", "Expires"]} empty={!rewards?.length}>
              {(rewards ?? []).map((r) => <tr key={r.id}><Td>{(r.reward as unknown as { title: string } | null)?.title}</Td><Td><Badge>{r.status}</Badge></Td><Td>{formatDateTime(r.unlocked_at)}</Td><Td>{formatDateTime(r.expires_at)}</Td></tr>)}
            </Table>
          </section>
          <section><SectionTitle>Points ledger</SectionTitle>
            <Table head={["Description", "Type", "Amount", "Time"]} empty={!ledger?.length}>
              {(ledger ?? []).map((t) => <tr key={t.id}><Td>{t.description}</Td><Td className="text-muted">{t.tx_type}</Td><Td className={t.amount > 0 ? "text-accent" : "text-error"}>{t.amount > 0 ? "+" : ""}{t.amount}</Td><Td>{formatDateTime(t.created_at)}</Td></tr>)}
            </Table>
          </section>
        </div>
        <div className="space-y-4">
          <Card className="flex items-center gap-4 p-5">
            <Avatar url={u.avatar_url} first={u.first_name} last={u.last_name} className="size-14" />
            <div><p className="font-bold">{u.first_name} {u.last_name}</p><Badge tone="accent">{u.role.replace("_", " ")}</Badge></div>
          </Card>
          {self ? <p className="text-sm text-muted">This is your account.</p> : (
            <>
              <Card className="p-5">
                <SectionTitle>Account</SectionTitle>
                <form action={userAdminAction}>
                  <input type="hidden" name="user_id" value={u.id} />
                  {u.status === "active"
                    ? <Button name="op" value="suspend" variant="danger" className="w-full">Suspend account</Button>
                    : <Button name="op" value="activate" className="w-full">Reactivate account</Button>}
                </form>
                <form action={userAdminAction} className="mt-4 flex gap-2">
                  <input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="op" value="role" />
                  <Select name="role" defaultValue={u.role} aria-label="Role">
                    <option value="customer">Customer</option><option value="staff">Staff</option><option value="super_admin">Super admin</option>
                  </Select>
                  <Button variant="secondary" className="shrink-0">Set role</Button>
                </form>
              </Card>
              <Card className="p-5">
                <SectionTitle>Adjust points</SectionTitle>
                <form action={userAdminAction} className="space-y-2">
                  <input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="op" value="points" />
                  <Input name="amount" type="number" placeholder="e.g. 50 or -20" required aria-label="Amount" />
                  <Input name="reason" placeholder="Reason (shown to the user)" maxLength={200} aria-label="Reason" />
                  <Button variant="secondary" className="w-full">Add ledger entry</Button>
                </form>
              </Card>
            </>
          )}
          <Card className="p-5">
            <SectionTitle>Security events</SectionTitle>
            {flags?.length ? <ul className="space-y-2 text-sm">{flags.map((f) => <li key={f.id} className="flex justify-between"><span>{f.event_type.replace(/_/g, " ")}</span><Badge tone={f.severity === "high" ? "error" : f.severity === "medium" ? "warning" : "muted"}>{f.severity}</Badge></li>)}</ul>
              : <p className="text-sm text-muted">None.</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
