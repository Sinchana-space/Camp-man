import { Skeleton } from "@/components/ui";

export default function CampLoading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading camp">
      <Skeleton className="h-60 w-full rounded-2xl" />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Skeleton className="h-10 w-80" />
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-48" />
            ))}
          </div>
        </div>
        <Skeleton className="h-[600px]" />
      </div>
    </div>
  );
}
