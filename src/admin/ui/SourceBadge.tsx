/* Source badges: APP, CTR, BO, CV, RCP, CFG as small outlined capsules. CV renders hollow
   and dotted ("CV preview") because the feed is a simulated preview. Composite metrics show
   every contributing source; that is how the joined-data story is told. */
import type { SourceId } from "../data/types";
import { cn } from "@/lib/cn";
import { SOURCE_META } from "./meta";

export interface SourceBadgeProps {
  source: SourceId;
  className?: string;
}

export function SourceBadge({ source, className }: SourceBadgeProps) {
  const m = SOURCE_META[source];
  const cv = source === "CV";
  return (
    <span
      title={m.name}
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-full border px-1.5 text-overline leading-none whitespace-nowrap text-fg-2",
        cv ? "border-dashed border-fg-3" : "border-hairline",
        className,
      )}
    >
      {cv && <span aria-hidden className="size-1.5 rounded-full border border-fg-2" />}
      <span className="sr-only">Source: </span>
      {m.short}
    </span>
  );
}

export interface SourceBadgesProps {
  sources: SourceId[];
  className?: string;
  /** Hide RCP/CFG (configuration sources) to save space; default false. */
  dataOnly?: boolean;
}

export function SourceBadges({ sources, className, dataOnly }: SourceBadgesProps) {
  const list = dataOnly ? sources.filter((s) => s !== "RCP" && s !== "CFG") : sources;
  if (!list.length) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      {list.map((s) => (
        <SourceBadge key={s} source={s} />
      ))}
    </span>
  );
}
