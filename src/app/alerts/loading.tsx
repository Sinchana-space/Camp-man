import { Skeleton } from "@/components/ui";

export default function AlertsLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading alerts">
      <Skeleton className="h-52 w-full rounded-2xl" />
      <Skeleton className="h-[88px] w-full rounded-2xl" />
      <div className="space-y-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    </div>
  );
}
