/* Small pieces shared by Stream B's pages: a segmented control, a registry-backed KPI tile and the
   definition adapter for (i) popovers. Kept in the stream's folder (foundation is frozen). */
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { KpiTile } from "../../ui";
import type { MetricValue } from "../../metrics/types";
import { definitionOf } from "./defs";

/* ---------------- segmented control ---------------- */

export interface SegOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: LucideIcon;
  disabled?: boolean;
  title?: string;
}

/** Radio group drawn as a pill track. Arrow keys move the choice (roving focus). */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  size = "sm",
  className,
  stretch,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: SegOption<T>[];
  size?: "sm" | "md";
  className?: string;
  stretch?: boolean;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKey = (e: KeyboardEvent) => {
    const list = options.filter((o) => !o.disabled);
    const i = list.findIndex((o) => o.value === value);
    let n = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (i + 1) % list.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (i - 1 + list.length) % list.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = list.length - 1;
    if (n < 0) return;
    e.preventDefault();
    onChange(list[n].value);
    refs.current[list[n].value]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKey} className={cn("inline-flex items-center gap-0.5 rounded-full bg-tonal p-0.5", stretch && "flex w-full", className)}>
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[o.value] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-full px-3 text-label whitespace-nowrap transition-colors duration-(--dur-quick)",
              size === "sm" ? "h-7" : "h-8",
              stretch && "flex-1",
              on ? "bg-surface text-fg shadow-raised" : "text-fg-2 hover:text-fg",
              o.disabled && "cursor-default opacity-50 hover:text-fg-2",
            )}
          >
            {Icon && <Icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- registry adapters ---------------- */

/** KPI tile for a registry metric (value, delta vs the compare period, sparkline, (i)). */
export function MetricKpi({
  m,
  period,
  label,
  secondary,
  status,
  to,
}: {
  m: MetricValue;
  period: string | null;
  label?: string;
  secondary?: { label: string; value: string };
  status?: ReactNode;
  to?: string;
}) {
  return (
    <KpiTile
      label={label ?? m.def.name}
      value={m.display}
      delta={m.delta}
      period={period ?? undefined}
      spark={m.spark}
      sources={m.def.sources}
      definition={definitionOf(m.def)}
      na={m.na}
      estimate={m.def.estimate}
      secondary={secondary}
      status={status}
      to={to}
    />
  );
}
