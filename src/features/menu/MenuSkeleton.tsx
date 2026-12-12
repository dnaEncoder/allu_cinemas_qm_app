import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";

function CardSkeleton() {
  return (
    <div className="rounded-md border border-hairline bg-surface p-2">
      <Skeleton className="aspect-square w-full rounded-xs" />
      <div className="space-y-2 px-1 pb-1 pt-3">
        <Skeleton shape="line" className="w-4/5" />
        <Skeleton shape="line" className="h-3 w-1/2" />
        <div className="flex items-center justify-between pt-2">
          <Skeleton shape="line" className="w-12" />
          <Skeleton shape="circle" className="size-9" />
        </div>
      </div>
    </div>
  );
}

/** First-load placeholder: featured slab, a section heading and a 2-up grid. */
export function MenuSkeleton() {
  return (
    <SkeletonGroup label="Loading the menu" className="space-y-8">
      <Skeleton className="h-44 w-full rounded-lg" />
      <div>
        <Skeleton shape="line" className="mb-2 h-5 w-28" />
        <Skeleton shape="line" className="mb-4 h-3 w-44" />
        <div className="grid grid-cols-2 gap-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    </SkeletonGroup>
  );
}
