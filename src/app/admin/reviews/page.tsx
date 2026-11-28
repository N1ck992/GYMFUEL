import { reviewVisibilityAction } from "@/app/actions/admin-commerce";
import { Stars } from "@/components/reviews/stars";
import { AdminHeader, RowLink, Table, Td } from "@/components/admin/ui";
import { Badge, Button, SectionTitle } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getI18n } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getI18n()).t("adminNav.reviews") };
}
export const dynamic = "force-dynamic";

type Row = { id: string; rating: number; comment: string; is_hidden: boolean; created_at: string; user: { id: string; first_name: string; last_name: string } | null };

export default async function AdminReviews() {
  const { supabase } = await requireRole(["super_admin"], "/admin/reviews");
  const { t, dateTime } = await getI18n();
  const [{ data: venueReviews }, { data: trainerReviews }] = await Promise.all([
    supabase.from("venue_reviews").select("id, rating, comment, is_hidden, created_at, user:profiles(id, first_name, last_name), venue:venues(name)").order("created_at", { ascending: false }).limit(100),
    supabase.from("trainer_reviews").select("id, rating, comment, is_hidden, created_at, user:profiles(id, first_name, last_name), trainer:trainers(name, venue:venues(name))").order("created_at", { ascending: false }).limit(100),
  ]);

  const block = (kind: "venue" | "trainer", rows: (Row & { target: string })[]) => (
    <Table head={[t("admin.colTime"), t("admin.user"), kind === "venue" ? t("admin.colVenue") : t("trainers.one"), t("reviews.rating"), t("reviews.comment"), ""]} empty={!rows.length}>
      {rows.map((r) => (
        <tr key={r.id} className={r.is_hidden ? "opacity-50" : undefined}>
          <Td className="whitespace-nowrap">{dateTime(r.created_at)}</Td>
          <Td>{r.user ? <RowLink href={`/admin/users/${r.user.id}`}>{r.user.first_name} {r.user.last_name}</RowLink> : "—"}</Td>
          <Td>{r.target}</Td>
          <Td><Stars value={r.rating} /></Td>
          <Td className="max-w-sm"><p className="line-clamp-3 text-sm">{r.comment || "—"}</p>{r.is_hidden && <Badge tone="warning" className="mt-1">{t("adminShop.hidden")}</Badge>}</Td>
          <Td>
            <form action={reviewVisibilityAction}>
              <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="hidden" value={String(!r.is_hidden)} />
              <Button size="sm" variant={r.is_hidden ? "secondary" : "danger"}>{r.is_hidden ? t("adminShop.show") : t("adminShop.hide")}</Button>
            </form>
          </Td>
        </tr>
      ))}
    </Table>
  );

  return (
    <>
      <AdminHeader title={t("adminNav.reviews")} subtitle={t("adminShop.reviewsSubtitle")} />
      <section>
        <SectionTitle>{t("adminShop.venueReviews")}</SectionTitle>
        {block("venue", (venueReviews ?? []).map((r) => ({ ...(r as unknown as Row), target: (r.venue as unknown as { name: string } | null)?.name ?? "—" })))}
      </section>
      <section className="mt-8">
        <SectionTitle>{t("adminShop.trainerReviews")}</SectionTitle>
        {block("trainer", (trainerReviews ?? []).map((r) => {
          const tr = r.trainer as unknown as { name: string; venue: { name: string } | null } | null;
          return { ...(r as unknown as Row), target: tr ? `${tr.name}${tr.venue ? ` · ${tr.venue.name}` : ""}` : "—" };
        }))}
      </section>
    </>
  );
}
