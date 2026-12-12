import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";
import { isTabRoot } from "./route-config";

/**
 * Suspense fallback while a route chunk loads. Screens are prefetched on idle, so
 * this is rare; it stays invisible for 300ms (animate-fade-in-late) so a fast load
 * never flashes a skeleton. Shape echoes the real layout: large title on tabs,
 * inline bar on pushed screens.
 */
export function RouteFallback({ path }: { path: string }) {
  const tab = isTabRoot(path);
  return (
    <div className="absolute inset-0 bg-bg animate-fade-in-late">
      <SkeletonGroup label="Loading screen" className="safe-top">
        <div className="flex h-13 items-center gap-3 px-4">
          {!tab && <Skeleton shape="circle" className="size-7" />}
          {!tab && <Skeleton shape="line" className="mx-auto h-4 w-32" />}
        </div>
        <div className="space-y-8 px-5 pt-1">
          {tab && <Skeleton shape="line" className="h-8 w-44" />}
          <Skeleton className="h-36 w-full rounded-lg" />
          <div className="space-y-3">
            <Skeleton shape="line" className="h-5 w-36" />
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className="aspect-[4/5] w-full rounded-md" />
              <Skeleton className="aspect-[4/5] w-full rounded-md" />
            </div>
          </div>
        </div>
      </SkeletonGroup>
    </div>
  );
}
