"use client";
import Link from "next/link";
import { useState } from "react";
import { MapPin, TrendingDown, TrendingUp } from "lucide-react";
import { clsx } from "clsx";
import { ButtonLink, EmptyState } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

type Visit = { id: string; created_at: string; points: number; venue: string; venueId?: string };
type Tx = { id: string; amount: number; tx_type: string; description: string; created_at: string };

export function ActivityTabs({ visits, ledger }: { visits: Visit[]; ledger: Tx[] }) {
  const [tab, setTab] = useState<"visits" | "points">("visits");
  return (
    <div>
      <div className="mb-5 grid grid-cols-2 rounded-2xl border border-line bg-card p-1" role="tablist">
        {(["visits", "points"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={clsx("h-10 rounded-xl text-xs font-bold uppercase tracking-wider transition", tab === t ? "bg-accent text-accent-ink" : "text-muted")}>
            {t === "visits" ? `Visits (${visits.length})` : "Points history"}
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
                    <p className="text-xs text-muted">{formatDateTime(v.created_at)}</p>
                  </div>
                  <span className="font-display font-black text-accent">+{v.points}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No visits yet" body="Your check-ins will show up here." action={<ButtonLink href="/scan">Scan QR code</ButtonLink>} />
        )
      ) : ledger.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
          {ledger.map((t) => (
            <li key={t.id} className="flex items-center gap-3 p-4">
              <div className={clsx("grid size-10 place-items-center rounded-xl", t.amount > 0 ? "bg-accent/12 text-accent" : "bg-error/12 text-error")}>
                {t.amount > 0 ? <TrendingUp className="size-5" /> : <TrendingDown className="size-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{t.description || t.tx_type}</p>
                <p className="text-xs text-muted">{formatDateTime(t.created_at)} · {t.tx_type.replace(/_/g, " ")}</p>
              </div>
              <span className={clsx("font-display font-black tabular-nums", t.amount > 0 ? "text-accent" : "text-error")}>
                {t.amount > 0 ? "+" : ""}{t.amount}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No points yet" body="Every check-in adds points to your balance." />
      )}
    </div>
  );
}
