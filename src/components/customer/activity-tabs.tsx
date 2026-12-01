"use client";
import Link from "next/link";
import { useState } from "react";
import { MapPin, TrendingDown, TrendingUp } from "lucide-react";
import { clsx } from "clsx";
import { ButtonLink, EmptyState } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import { translateLedger, txTypeLabel } from "@/i18n/content";

type Visit = { id: string; created_at: string; points: number; venue: string; venueId?: string };
type Tx = { id: string; amount: number; tx_type: string; description: string; created_at: string };

export function ActivityTabs({ visits, ledger }: { visits: Visit[]; ledger: Tx[] }) {
  const { t, dateTime } = useI18n();
  const [tab, setTab] = useState<"visits" | "points">("visits");
  return (
    <div>
      <div className="mb-5 grid grid-cols-2 rounded-2xl border border-line bg-card p-1" role="tablist">
        {(["visits", "points"] as const).map((tb) => (
          <button key={tb} role="tab" aria-selected={tab === tb} onClick={() => setTab(tb)}
            className={clsx("h-10 rounded-xl text-xs font-bold uppercase tracking-wider transition", tab === tb ? "bg-accent text-accent-ink" : "text-muted")}>
            {tb === "visits" ? t("activity.visits", { n: visits.length }) : t("activity.points")}
          </button>
        ))}
      </div>
      {tab === "visits" ? (
        visits.length ? (
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
            {visits.map((v) => (
              <li key={v.id}>
                <Link href={v.venueId ? `/venues/${v.venueId}` : "#"} className="flex items-center gap-3 p-4">
                  <div className="grid size-10 place-items-center rounded-xl bg-card-2 text-accent"><MapPin className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{v.venue}</p>
                    <p className="text-xs text-muted">{dateTime(v.created_at)}</p>
                  </div>
                  <span className="font-display font-black text-accent">+{v.points}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t("activity.noVisitsTitle")} body={t("activity.noVisitsBody")} action={<ButtonLink href="/wallet">{t("nav.myQr")}</ButtonLink>} />
        )
      ) : ledger.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
          {ledger.map((x) => (
            <li key={x.id} className="flex items-center gap-3 p-4">
              <div className={clsx("grid size-10 place-items-center rounded-xl", x.amount > 0 ? "bg-accent/12 text-accent" : "bg-error/12 text-error")}>
                {x.amount > 0 ? <TrendingUp className="size-5" /> : <TrendingDown className="size-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{translateLedger(t, x.tx_type, x.description)}</p>
                <p className="text-xs text-muted">{dateTime(x.created_at)} · {txTypeLabel(t, x.tx_type)}</p>
              </div>
              <span className={clsx("font-display font-black tabular-nums", x.amount > 0 ? "text-accent" : "text-error")}>
                {x.amount > 0 ? "+" : ""}{x.amount}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={t("activity.noPointsTitle")} body={t("activity.noPointsBody")} />
      )}
    </div>
  );
}
