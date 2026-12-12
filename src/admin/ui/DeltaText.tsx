/* Delta: icon + signed value + period. Colour = direction × polarity (from the registry);
   neutral metrics and "No change" read in fg-2. Colour is never the only signal. */
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { Delta } from "../metrics/types";
import { cn } from "@/lib/cn";

export interface DeltaTextProps {
  delta: Delta | null | undefined;
  /** "vs 13 Oct – 9 Nov", "vs prev 28 days" */
  period?: string;
  size?: "sm" | "md";
  className?: string;
  /** Hide the period (tables put it in the header). */
  hidePeriod?: boolean;
}

const TONE = { good: "text-success", bad: "text-danger", neutral: "text-fg-2" } as const;

export function DeltaText({ delta, period, size = "md", className, hidePeriod }: DeltaTextProps) {
  const text = size === "sm" ? "text-caption" : "text-label";
  if (!delta || delta.cur == null || delta.prev == null) {
    return <span className={cn(text, "text-fg-3", className)}>{delta?.text || "No comparison"}</span>;
  }
  const Icon = delta.noChange || delta.dir === "flat" ? Minus : delta.dir === "up" ? ArrowUpRight : ArrowDownRight;
  const tone = delta.noChange ? "text-fg-2" : TONE[delta.tone];
  const dirWord = delta.noChange ? "" : delta.dir === "up" ? "Up " : delta.dir === "down" ? "Down " : "";
  return (
    <span className={cn("inline-flex min-w-0 flex-wrap items-center gap-x-1.5", text, className)}>
      <span className={cn("inline-flex items-center gap-0.5 font-semibold tnum whitespace-nowrap", tone)}>
        <Icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
        <span className="sr-only">{dirWord}</span>
        {delta.noChange ? "No change" : delta.text}
      </span>
      {period && !hidePeriod && <span className="font-medium whitespace-nowrap text-fg-2">{period}</span>}
    </span>
  );
}
