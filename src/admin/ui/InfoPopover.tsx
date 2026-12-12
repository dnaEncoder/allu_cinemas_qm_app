/* (i) button that opens a metric's dictionary definition (name, definition, formula, sources). */
import { Info } from "lucide-react";
import type { SourceId } from "../data/types";
import { cn } from "@/lib/cn";
import { Popover } from "./Popover";
import { SourceBadges } from "./SourceBadge";

export interface MetricDefinition {
  name: string;
  /** Dictionary definition (optional: a tile with only sources still gets an (i)). */
  definition?: string;
  formula?: string;
  sources?: SourceId[];
  /** "Estimate", "Simulated preview"… */
  note?: string;
}

export interface InfoPopoverProps {
  def: MetricDefinition;
  className?: string;
  size?: "sm" | "md";
}

export function InfoPopover({ def, className, size = "sm" }: InfoPopoverProps) {
  return (
    <Popover
      placement="bottom-start"
      label={`${def.name}: definition`}
      initialFocus="container"
      className="w-80 p-4"
      trigger={(p) => (
        <button
          type="button"
          {...p}
          aria-label={`About ${def.name}`}
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-full text-fg-3 transition-colors hover:text-fg focus-visible:text-fg",
            size === "sm" ? "size-5" : "size-6",
            className,
          )}
        >
          <Info size={16} strokeWidth={1.75} aria-hidden />
        </button>
      )}
    >
      <p className="text-label text-fg">{def.name}</p>
      {def.definition && <p className="mt-1 text-body text-fg-2">{def.definition}</p>}
      {def.formula && (
        <p className="mt-3 rounded-xs bg-surface-muted px-2.5 py-2 text-caption text-fg">
          <span className="text-overline text-fg-2">Formula</span>
          <span className="mt-0.5 block">{def.formula}</span>
        </p>
      )}
      {(def.sources?.length || def.note) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {def.sources && <SourceBadges sources={def.sources} />}
          {def.note && <span className="text-caption text-fg-2">{def.note}</span>}
        </div>
      )}
    </Popover>
  );
}
