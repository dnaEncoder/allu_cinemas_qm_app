/* Small outlined source capsule used inside charts (funnel stages). CV reads "CV preview" and is hollow-dotted. */
import type { SourceId } from "../data/types";
import { cn } from "@/lib/cn";

export function SourceTag({ source, className }: { source: SourceId; className?: string }) {
  const cv = source === "CV";
  return (
    <span className={cn("inline-flex h-4.5 items-center gap-1 rounded-full border border-hairline px-1.5 text-overline leading-none text-fg-2", cv && "border-dashed", className)}>
      {cv && <span aria-hidden className="size-1.5 rounded-full border border-fg-2" />}
      {cv ? "CV preview" : source}
    </span>
  );
}
