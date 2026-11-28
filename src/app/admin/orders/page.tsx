import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatAzn } from "@/lib/commerce";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.orders") };
}
export const dynamic = "force-dynamic";

export default async function AdminOrders() {
  const { supabase } = await requireRole(["super_admin"], "/admin/orders");
  const { t, dateTime } = await getI18n();
  const { data, count } = await supabase.from("orders")
    .select("id, kind, portions, credits, amount_azn, status, provider, created_at, user:profiles(id, first_name, last_name, email), product:products(name)", { count: "exact" })
    .order("created_at", { ascending: false }).limit(200);
  return (
    <>
      <AdminHeader title={t("adminNav.orders")} subtitle={t("admin.totalLatest", { n: count ?? 0 })} />
      <Table head={[t("admin.colTime"), t("redeem.customer"), t("adminShop.item"), t("admin.colAmount"), t("adminShop.payment"), t("admin.colStatus")]} empty={!data?.length}>
        {(data ?? []).map((o) => {
          const u = o.user as unknown as { id: string; first_name: string; last_name: string; email: string } | null;
          const product = (o.product as unknown as { name: string } | null)?.name;
          return (
            <tr key={o.id}>
              <Td className="whitespace-nowrap">{dateTime(o.created_at)}</Td>
              <Td>{u ? <RowLink href={`/admin/users/${u.id}`}>{u.first_name} {u.last_name}</RowLink> : "—"}</Td>
              <Td>{o.kind === "product" ? `${product ?? "—"} × ${o.portions}` : t("shop.creditsN", { n: o.credits })}</Td>
              <Td className="font-semibold tabular-nums">{formatAzn(Number(o.amount_azn))}</Td>
              <Td className="text-muted">{o.provider === "test" ? t("adminShop.testPayment") : o.provider}</Td>
              <Td><Badge tone={o.status === "paid" ? "success" : o.status === "pending" ? "warning" : "error"}>{o.status}</Badge></Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
