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

export function seriesFor(o: Overview, key: "registrations" | "checkins" | "redemptions") {
  return (o.series ?? []).map((d) => {
    const date = new Date(d.day);
    return {
      label: `${date.getUTCDate()}`,
      tip: date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      value: d[key],
    };
  });
}
