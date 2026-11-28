import { Skeleton } from "@/components/ui";

export function PageSkeleton({ wide }: { wide?: boolean }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <div className={wide ? "grid grid-cols-2 gap-3 md:grid-cols-4" : "grid grid-cols-2 gap-3"}>
        <Skeleton className="h-24" /><Skeleton className="h-24" />
        {wide && <><Skeleton className="h-24" /><Skeleton className="h-24" /></>}
      </div>
      <Skeleton className="h-40" />
      <Skeleton className="h-40" />
    </div>
  );
}
