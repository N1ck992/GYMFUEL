import Link from "next/link";
import { Star } from "lucide-react";
import { Avatar } from "@/components/brand";
import type { Trainer } from "@/lib/types";

/** Horizontal row of round trainer icons linking to each trainer's page. */
export function TrainerAvatars({ trainers }: { trainers: Trainer[] }) {
  return (
    <div className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-1 no-scrollbar">
      {trainers.map((tr) => {
        const [first, ...rest] = tr.name.split(" ");
        return (
          <Link key={tr.id} href={`/trainers/${tr.id}`} className="flex w-20 shrink-0 flex-col items-center text-center active:scale-95">
            <Avatar url={tr.photo_url} first={first} last={rest.join(" ")} className="size-16 text-lg ring-accent/40" />
            <p className="mt-2 line-clamp-2 text-xs font-semibold leading-tight">{tr.name}</p>
            {tr.rating_count > 0 && (
              <p className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-bold text-muted">
                <Star className="size-3 fill-accent text-accent" />{Number(tr.rating_avg).toFixed(1)}
              </p>
            )}
          </Link>
        );
      })}
    </div>
  );
}
