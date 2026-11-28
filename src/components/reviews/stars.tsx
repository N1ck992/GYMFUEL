import { Star } from "lucide-react";
import { clsx } from "clsx";

/** Read-only star rating (supports halves visually by rounding). */
export function Stars({ value, size = "sm", className }: { value: number; size?: "sm" | "md" | "lg"; className?: string }) {
  const px = { sm: "size-3.5", md: "size-4", lg: "size-6" }[size];
  const rounded = Math.round(value);
  return (
    <span className={clsx("inline-flex items-center gap-0.5", className)} aria-hidden>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={clsx(px, i <= rounded ? "fill-accent text-accent" : "text-line-2")} strokeWidth={1.8} />
      ))}
    </span>
  );
}

export function RatingPill({ avg, count, label }: { avg: number; count: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-bold" aria-label={label}>
      <Star className="size-3.5 fill-accent text-accent" />
      {count > 0 ? Number(avg).toFixed(1) : "—"}
      <span className="font-medium text-muted">({count})</span>
    </span>
  );
}
