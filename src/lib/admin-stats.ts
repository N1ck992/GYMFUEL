import type { I18n } from "@/i18n/translate";

export type Overview = {
  ok: boolean;
  total_users: number; active_users: number; new_users: number;
  total_venues: number; active_venues: number;
  total_checkins: number; period_checkins: number; today_checkins: number;
  unique_visitors: number; returning_visitors: number;
  total_redemptions: number; period_unlocked: number; period_redeemed: number; redemption_rate: number;
  active_campaigns: number; security_events_24h: number;
  series: { day: string; registrations: number; checkins: number; redemptions: number }[];
  top_venues: { id: string; name: string; status: string; checkins: number; customers: number; redemptions: number }[];
  top_rewards: { id: string; title: string; unlocked: number; redeemed: number }[];
  campaigns: { id: string; name: string; is_active: boolean; participants: number; redeemed: number; max_participants: number | null }[];
};

export function seriesFor(o: Overview, key: "registrations" | "checkins" | "redemptions", i18n: Pick<I18n, "date">) {
  return (o.series ?? []).map((d) => {
    const iso = `${d.day}T12:00:00Z`;
    return {
      label: `${new Date(iso).getUTCDate()}`,
      tip: i18n.date(iso, { year: false }),
      value: d[key],
    };
  });
}
