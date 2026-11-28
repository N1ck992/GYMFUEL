import { notFound } from "next/navigation";
import { userAdminAction } from "@/app/actions/admin";
import { grantAction } from "@/app/actions/admin-commerce";
import { Avatar } from "@/components/brand";
import { AdminHeader, Table, Td } from "@/components/admin/ui";
import { Badge, Button, Card, Input, SectionTitle, Select, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";
import { translateLedger, txTypeLabel } from "@/i18n/content";
import type { MessageKey } from "@/i18n/translate";
import type { Profile } from "@/lib/types";

export async function generateMetadata() {
  return { title: (await getI18n()).t("admin.user") };
}
export const dynamic = "force-dynamic";

export default async function AdminUser({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile: me } = await requireRole(["super_admin"], `/admin/users/${id}`);
  const { t, date, dateTime, number } = await getI18n();
  const statusText = (s: string) => t(({ available: "rstatus.available", redeemed: "rstatus.redeemed", expired: "rstatus.expired", revoked: "activityStatus.revoked" } as Record<string, MessageKey>)[s] ?? "rstatus.available");
  const sevText = (s: string) => t(`severity.${s}` as MessageKey);
  const [{ data: user }, { data: checkins }, { data: rewards }, { data: ledger }, { data: flags }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("check_ins").select("id, created_at, points_earned, venue:venues(name)").eq("user_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("user_rewards").select("id, status, unlocked_at, expires_at, reward:rewards(title)").eq("user_id", id).order("unlocked_at", { ascending: false }).limit(20),
    supabase.from("points_transactions").select("id, amount, tx_type, description, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("security_events").select("id, event_type, severity, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
  ]);
  const [{ data: balances }, { data: products }] = await Promise.all([
    supabase.from("product_balances").select("portions, product:products(id, name)").eq("user_id", id),
    supabase.from("products").select("id, name").order("sort_order"),
  ]);
  if (!user) notFound();
  const u = user as Profile;
  const self = u.id === me.id;

  return (
    <>
      <AdminHeader title={`${u.first_name} ${u.last_name}`} subtitle={`${u.email} · ${u.phone ?? t("admin.noPhone")} · ${t("admin.joined", { date: date(u.created_at) })}`}
        action={<Badge tone={u.status === "active" ? "success" : "error"}>{u.status === "active" ? t("common.active") : t("admin.suspended")}</Badge>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={t("profile.points")} value={number(u.points_balance)} accent />
            <Stat label={t("admin.lifetime")} value={number(u.lifetime_points)} />
            <Stat label={t("admin.colLevel")} value={(u.level_code ?? "—").toUpperCase()} />
            <Stat label={t("admin.referralCode")} value={<span className="font-mono text-xl">{u.referral_code}</span>} />
          </div>
          <section><SectionTitle>{t("admin.recentCheckins")}</SectionTitle>
            <Table head={[t("admin.colVenue"), t("admin.colTime"), t("profile.points")]} empty={!checkins?.length}>
              {(checkins ?? []).map((c) => <tr key={c.id}><Td>{(c.venue as unknown as { name: string } | null)?.name}</Td><Td>{dateTime(c.created_at)}</Td><Td>+{c.points_earned}</Td></tr>)}
            </Table>
          </section>
          <section><SectionTitle>{t("nav.rewards")}</SectionTitle>
            <Table head={[t("admin.colReward"), t("admin.colStatus"), t("admin.colUnlocked"), t("redeem.expires")]} empty={!rewards?.length}>
              {(rewards ?? []).map((r) => <tr key={r.id}><Td>{(r.reward as unknown as { title: string } | null)?.title}</Td><Td><Badge>{statusText(r.status)}</Badge></Td><Td>{dateTime(r.unlocked_at)}</Td><Td>{dateTime(r.expires_at)}</Td></tr>)}
            </Table>
          </section>
          <section><SectionTitle>{t("admin.ledger")}</SectionTitle>
            <Table head={[t("f.description"), t("admin.colType"), t("admin.colAmount"), t("admin.colTime")]} empty={!ledger?.length}>
              {(ledger ?? []).map((x) => <tr key={x.id}><Td>{translateLedger(t, x.tx_type, x.description)}</Td><Td className="text-muted">{txTypeLabel(t, x.tx_type)}</Td><Td className={x.amount > 0 ? "text-accent" : "text-error"}>{x.amount > 0 ? "+" : ""}{x.amount}</Td><Td>{dateTime(x.created_at)}</Td></tr>)}
            </Table>
          </section>
        </div>
        <div className="space-y-4">
          <Card className="flex items-center gap-4 p-5">
            <Avatar url={u.avatar_url} first={u.first_name} last={u.last_name} className="size-14" />
            <div><p className="font-bold">{u.first_name} {u.last_name}</p><Badge tone="accent">{t(`role.${u.role}` as MessageKey)}</Badge></div>
          </Card>
          {self ? <p className="text-sm text-muted">{t("admin.yourAccount")}</p> : (
            <>
              <Card className="p-5">
                <SectionTitle>{t("admin.account")}</SectionTitle>
                <form action={userAdminAction}>
                  <input type="hidden" name="user_id" value={u.id} />
                  {u.status === "active"
                    ? <Button name="op" value="suspend" variant="danger" className="w-full">{t("admin.suspend")}</Button>
                    : <Button name="op" value="activate" className="w-full">{t("admin.reactivate")}</Button>}
                </form>
                <form action={userAdminAction} className="mt-4 flex gap-2">
                  <input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="op" value="role" />
                  <Select name="role" defaultValue={u.role} aria-label={t("admin.role")}>
                    <option value="customer">{t("role.customer")}</option><option value="staff">{t("role.staff")}</option><option value="super_admin">{t("role.super_admin")}</option>
                  </Select>
                  <Button variant="secondary" className="shrink-0">{t("admin.setRole")}</Button>
                </form>
              </Card>
              <Card className="p-5">
                <SectionTitle>{t("admin.adjustPoints")}</SectionTitle>
                <form action={userAdminAction} className="space-y-2">
                  <input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="op" value="points" />
                  <Input name="amount" type="number" placeholder={t("admin.amountPlaceholder")} required aria-label={t("admin.colAmount")} />
                  <Input name="reason" placeholder={t("admin.reasonPlaceholder")} maxLength={200} aria-label={t("admin.reason")} />
                  <Button variant="secondary" className="w-full">{t("admin.addEntry")}</Button>
                </form>
              </Card>
            </>
          )}
          <Card className="p-5">
            <SectionTitle>{t("wallet.myWallet")}</SectionTitle>
            <ul className="space-y-1 text-sm">
              {(balances ?? []).filter((b) => b.portions > 0).map((b) => {
                const pr = b.product as unknown as { id: string; name: string };
                return <li key={pr.id} className="flex justify-between"><span>{pr.name}</span><span className="font-bold text-accent">{b.portions}</span></li>;
              })}
              <li className="flex justify-between border-t border-line pt-1"><span>{t("wallet.credits")}</span><span className="font-bold">{u.credits_balance}</span></li>
            </ul>
            <form action={grantAction} className="mt-4 space-y-2">
              <input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="kind" value="portions" />
              <Select name="product_id" aria-label={t("adminShop.product")}>{(products ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
              <div className="flex gap-2">
                <Input name="amount" type="number" placeholder={t("admin.amountPlaceholder")} required aria-label={t("adminShop.portions")} />
                <Button variant="secondary" className="shrink-0">{t("adminShop.grantPortions")}</Button>
              </div>
              <Input name="note" placeholder={t("admin.reason")} maxLength={200} aria-label={t("admin.reason")} />
            </form>
            <form action={grantAction} className="mt-4 space-y-2">
              <input type="hidden" name="user_id" value={u.id} /><input type="hidden" name="kind" value="credits" />
              <div className="flex gap-2">
                <Input name="amount" type="number" placeholder={t("admin.amountPlaceholder")} required aria-label={t("adminShop.credits")} />
                <Button variant="secondary" className="shrink-0">{t("adminShop.grantCredits")}</Button>
              </div>
              <Input name="note" placeholder={t("admin.reason")} maxLength={200} aria-label={t("admin.reason")} />
            </form>
          </Card>
          <Card className="p-5">
            <SectionTitle>{t("admin.securityEvents")}</SectionTitle>
            {flags?.length ? <ul className="space-y-2 text-sm">{flags.map((f) => <li key={f.id} className="flex justify-between"><span>{t(`event.${f.event_type}` as MessageKey)}</span><Badge tone={f.severity === "high" ? "error" : f.severity === "medium" ? "warning" : "muted"}>{sevText(f.severity)}</Badge></li>)}</ul>
              : <p className="text-sm text-muted">{t("common.none")}</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
