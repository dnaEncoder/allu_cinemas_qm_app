/* Bullet (§7): actual vs target. 8px track in a lighter step of the same hue, fill slot 1
   (status tone past a down-is-good target), target as a 2 × 16px --mark tick, compare as a hollow tick. */
import { useState } from "react";
import { cn } from "@/lib/cn";
import { useChartSize } from "./useChartSize";
import { ChartTooltip, TipNote, TipRow, type TooltipAnchor } from "./ChartTooltip";
import { niceTicks } from "./scales";
import { trackColor } from "./palette";

export interface BulletProps {
  value: number;
  target: number;
  compare?: number;
  max?: number;
  /** Qualitative band edges in value units (e.g. [55, 80] for a 55–80% target band). */
  bands?: number[];
  format: (v: number) => string;
  tone?: "default" | "good" | "warning" | "danger";
  /** "down" = lower is better: the fill turns danger once past the target. */
  direction?: "up" | "down";
  height?: number;
  className?: string;
  label?: string;
}

const TONE: Record<NonNullable<BulletProps["tone"]>, string> = {
  default: "var(--viz-1)",
  good: "var(--success)",
  warning: "var(--warning)",
  danger: "var(--danger)",
};

export function Bullet({ value, target, compare, max, bands, format, tone, direction = "up", height = 20, className, label }: BulletProps) {
  const { ref, width } = useChartSize();
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const top = max ?? niceTicks(0, Math.max(value, target, compare ?? 0) * 1.08, 4).max;
  const resolved = tone ?? (direction === "down" && value > target ? "danger" : "default");
  const fill = TONE[resolved];
  const track = trackColor("var(--viz-1)", 16);
  const trackH = 8;
  const cy = height / 2;
  const x = (v: number) => Math.max(0, Math.min(width - 2, (v / (top || 1)) * (width - 2))) + 1;
  const pctOf = target ? value / target : null;
  const aria = `${label ? label + ": " : ""}${format(value)} against a target of ${format(target)}${compare != null ? `, previously ${format(compare)}` : ""}`;

  return (
    <div
      ref={ref}
      className={cn("relative w-full", className)}
      style={{ height }}
      tabIndex={0}
      role="img"
      aria-label={aria}
      onPointerMove={(e) => setAnchor({ x: e.clientX, y: e.clientY })}
      onPointerLeave={() => setAnchor(null)}
      onFocus={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setAnchor({ x: r.left + x(value), y: r.top });
      }}
      onBlur={() => setAnchor(null)}
      onKeyDown={(e) => e.key === "Escape" && setAnchor(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible" aria-hidden>
          <rect x={1} y={cy - trackH / 2} width={width - 2} height={trackH} rx={trackH / 2} style={{ fill: track }} />
          {bands && bands.length >= 2 && (
            <rect
              x={x(bands[0])}
              y={cy - trackH / 2}
              width={Math.max(0, x(bands[bands.length - 1]) - x(bands[0]))}
              height={trackH}
              style={{ fill: trackColor("var(--viz-1)", 30) }}
            />
          )}
          <rect className="adm-anim" x={1} y={cy - trackH / 2} width={Math.max(0, x(value) - 1)} height={trackH} rx={trackH / 2} style={{ fill }} />
          {compare != null && (
            <rect x={x(compare) - 2} y={cy - 6} width={4} height={12} rx={1} fill="none" style={{ stroke: "var(--fg-2)" }} strokeWidth={1.5} />
          )}
          <rect x={x(target) - 1} y={cy - 8} width={2} height={16} rx={1} style={{ fill: "var(--mark)" }} />
        </svg>
      )}
      <ChartTooltip anchor={anchor}>
        <TipRow color={fill} swatch="rect" value={format(value)} label={label ?? "Actual"} />
        <TipRow color="var(--mark)" swatch="line" value={format(target)} label="Target" muted />
        {compare != null && <TipRow color="var(--fg-2)" swatch="line" value={format(compare)} label="Compare" muted />}
        {pctOf != null && <TipNote>{Math.round(pctOf * 100)}% of target</TipNote>}
      </ChartTooltip>
    </div>
  );
}
