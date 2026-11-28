import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Button, Select } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.checkins") };
}
export const dynamic = "force-dynamic";

export default async function AdminCheckIns({ searchParams }: { searchParams: Promise<{ venue?: string }> }) {
  const { venue } = await searchParams;
  const { supabase } = await requireRole(["super_admin"], "/admin/check-ins");
  const { t, dateTime } = await getI18n();
  let q = supabase.from("check_ins")
    .select("id, created_at, points_earned, distance_m, user:profiles(id, first_name, last_name, email), venue:venues(id, name), campaign:campaigns(name)", { count: "exact" })
    .order("created_at", { ascending: false }).limit(200);
  if (venue && /^[0-9a-f-]{36}$/i.test(venue)) q = q.eq("venue_id", venue);
  const [{ data, count }, { data: venues }] = await Promise.all([q, supabase.from("venues").select("id, name").order("name")]);
  return (
    <>
      <AdminHeader title={t("adminNav.checkins")} subtitle={t("admin.totalLatest", { n: count ?? 0 })} />
      <form className="mb-4 flex max-w-md gap-2">
        <Select name="venue" defaultValue={venue ?? ""} aria-label={t("admin.filterVenue")}>
          <option value="">{t("admin.allVenues")}</option>
          {(venues ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
        <Button variant="secondary" type="submit">{t("admin.filter")}</Button>
      </form>
      <Table head={[t("admin.colTime"), t("redeem.customer"), t("admin.colVenue"), t("profile.points"), t("admin.colCampaign"), "GPS"]} empty={!data?.length}>
        {(data ?? []).map((c) => {
          const u = c.user as unknown as { id: string; first_name: string; last_name: string; email: string } | null;
          const v = c.venue as unknown as { id: string; name: string } | null;
          return (
            <tr key={c.id}>
              <Td className="whitespace-nowrap">{dateTime(c.created_at)}</Td>
              <Td>{u ? <RowLink href={`/admin/users/${u.id}`}>{u.first_name} {u.last_name}</RowLink> : "—"}</Td>
              <Td>{v?.name}</Td>
              <Td className="tabular-nums text-accent">+{c.points_earned}</Td>
              <Td className="text-muted">{(c.campaign as unknown as { name: string } | null)?.name ?? "—"}</Td>
              <Td className="text-muted">{c.distance_m != null ? t("unit.m", { n: c.distance_m }) : "—"}</Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
