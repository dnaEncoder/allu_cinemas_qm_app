/* Layout-true loading placeholders. All of them fade in late (animate-fade-in-late), so a
   fast dataset build never flashes a skeleton. */
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/Skeleton";

export function KpiSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("animate-fade-in-late min-h-33 rounded-md border border-hairline bg-surface p-(--adm-card-pad)", className)}>
      <Skeleton shape="line" className="h-3 w-24" />
      <Skeleton className="mt-3 h-8 w-28 rounded-xs" />
      <Skeleton shape="line" className="mt-3 h-3 w-36" />
      <Skeleton className="mt-3 h-6 w-full rounded-xs" />
    </div>
  );
}

export function PanelSkeleton({ height = 240, className }: { height?: number; className?: string }) {
  return (
    <div aria-hidden className={cn("animate-fade-in-late rounded-md border border-hairline bg-surface p-(--adm-card-pad)", className)}>
      <Skeleton shape="line" className="h-4 w-40" />
      <Skeleton shape="line" className="mt-2 h-3 w-72" />
      <div className="mt-4" style={{ height }}>
        <Skeleton className="h-full w-full rounded-xs" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 8, cols = 5, className }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div aria-hidden className={cn("animate-fade-in-late", className)}>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex h-(--adm-row-h) items-center gap-6 border-b border-hairline">
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} shape="line" className={cn("h-3", c === 0 ? "w-40" : "ml-auto w-16")} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** A KPI row and two rows of panels: the generic page shape. */
export function PageSkeleton({ tiles = 6, className }: { tiles?: number; className?: string }) {
  return (
    <div role="status" aria-label="Loading" aria-busy className={cn("space-y-(--adm-gap)", className)}>
      <div className="grid grid-cols-3 gap-(--adm-gap) min-[90rem]:grid-cols-6">
        {Array.from({ length: tiles }, (_, i) => (
          <KpiSkeleton key={i} />
        ))}
      </div>
      <div className="grid grid-cols-12 gap-(--adm-gap)">
        <PanelSkeleton className="col-span-8" height={260} />
        <PanelSkeleton className="col-span-4" height={260} />
        <PanelSkeleton className="col-span-12" height={200} />
      </div>
    </div>
  );
}
