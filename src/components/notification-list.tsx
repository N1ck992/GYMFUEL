"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Coins, CupSoda, Gift, MapPin, Megaphone, ShoppingBag, Star, Timer, UserPlus, Zap } from "lucide-react";
import { clsx } from "clsx";
import { Button, EmptyState } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "@/i18n/client";
import { translateNotification } from "@/i18n/content";

type N = { id: string; kind: string; title: string; body: string; link: string | null; is_read: boolean; created_at: string };

const ICONS: Record<string, typeof Bell> = {
  welcome: Star, check_in: MapPin, reward_unlocked: Gift, reward_redeemed: Gift, reward_expiring: Timer,
  new_campaign: Megaphone, new_venue: MapPin, referral_bonus: UserPlus, level_up: Zap,
  purchase: ShoppingBag, credits_purchase: Coins, portion_redeemed: CupSoda, credits_spent: Coins,
};

export function NotificationList({ items }: { items: N[] }) {
  const router = useRouter();
  const { t, dateTime } = useI18n();
  const [list, setList] = useState(items);
  const supabase = createClient();
  const unread = list.filter((n) => !n.is_read);

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    setList((l) => l.map((n) => (ids.includes(n.id) ? { ...n, is_read: true } : n)));
    await supabase.from("notifications").update({ is_read: true }).in("id", ids);
    router.refresh();
  }

  if (!list.length) return <EmptyState icon={<Bell className="size-7" />} title={t("notif.emptyTitle")} body={t("notif.emptyBody")} />;

  return (
    <div>
      {unread.length > 0 && (
        <Button variant="secondary" size="sm" className="mb-4" onClick={() => markRead(unread.map((n) => n.id))}>
          <CheckCheck className="size-4" /> {t("notif.markAll")}
        </Button>
      )}
      <ul className="space-y-2">
        {list.map((n) => {
          const Icon = ICONS[n.kind] ?? Bell;
          const text = translateNotification(t, n);
          const content = (
            <div className={clsx("flex gap-3 rounded-2xl border p-4 transition", n.is_read ? "border-line bg-card/60" : "border-accent/30 bg-card")}>
              <div className={clsx("grid size-10 shrink-0 place-items-center rounded-xl", n.is_read ? "bg-card-2 text-muted" : "bg-accent/12 text-accent")}><Icon className="size-5" /></div>
              <div className="min-w-0 flex-1">
                <p className={clsx("text-sm", n.is_read ? "font-medium" : "font-bold")}>{text.title}</p>
                {text.body && <p className="mt-0.5 text-sm text-muted">{text.body}</p>}
                <p className="mt-1 text-[11px] uppercase tracking-wider text-muted">{dateTime(n.created_at)}</p>
              </div>
              {!n.is_read && <span className="mt-1 size-2 shrink-0 rounded-full bg-accent" aria-label={t("notif.unread")} />}
            </div>
          );
          return (
            <li key={n.id}>
              {n.link ? (
                <Link href={n.link} onClick={() => markRead([n.id])}>{content}</Link>
              ) : (
                <button className="w-full text-left" onClick={() => markRead([n.id])}>{content}</button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
