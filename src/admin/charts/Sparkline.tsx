/* Sparkline (§7): 1.5px fg-3 line, last point an 8px dot in viz-1, no axes.
   Off-well mark, so it only ever uses slot 1. In tables, `hover` shows first, last, min and max. */
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { useChartSize } from "./useChartSize";
import { areaPath, linePath } from "./marks";
import { ChartTooltip, TipRow, type TooltipAnchor } from "./ChartTooltip";

export interface SparklineProps {
  points: (number | null)[];
  /** px; omit to fill the container's width. */
  width?: number;
  height?: number;
  /** neutral: fg-3 line + viz-1 last dot (tiles). series: the whole line in viz-1. */
  tone?: "neutral" | "series";
  lastDot?: boolean;
  area?: boolean;
  className?: string;
  ariaLabel?: string;
  /** Hover tooltip with first, last, min, max (for table cells). */
  hover?: boolean;
  format?: (v: number) => string;
}

export function Sparkline({ points, width, height = 24, tone = "neutral", lastDot = true, area = false, className, ariaLabel, hover, format }: SparklineProps) {
  const size = useChartSize();
  const w = width ?? size.width;
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);

  const geo = useMemo(() => {
    const vals = points.filter((v): v is number => v != null && Number.isFinite(v));
    if (vals.length === 0 || w <= 0) return null;
    const pad = 4.5; // room for the 8px end dot
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    const n = points.length;
    const x = (i: number) => pad + (n <= 1 ? (w - 2 * pad) / 2 : (i / (n - 1)) * (w - 2 * pad));
    const y = (v: number) => pad + (1 - (v - min) / (max - min)) * (height - 2 * pad);
    const pts = points.map((v, i) => ({ x: x(i), y: v == null || !Number.isFinite(v) ? null : y(v) }));
    let last = -1;
    for (let i = n - 1; i >= 0; i--) if (pts[i].y != null) {
      last = i;
      break;
    }
    return { pts, last, base: height - pad, stats: { first: vals[0], last: vals[vals.length - 1], min: Math.min(...vals), max: Math.max(...vals) } };
  }, [points, w, height]);

  const color = tone === "series" ? "var(--viz-1)" : "var(--fg-3)";
  const fmt = format ?? ((v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 1 }));

  return (
    <div
      ref={width == null ? size.ref : undefined}
      className={cn("relative", width == null ? "w-full min-w-0" : "shrink-0", className)}
      style={{ width: width ?? undefined, height }}
      onPointerMove={hover && geo ? (e) => setAnchor({ x: e.clientX, y: e.clientY }) : undefined}
      onPointerLeave={hover ? () => setAnchor(null) : undefined}
    >
      {geo && (
        <svg width={w} height={height} role="img" aria-label={ariaLabel ?? "Trend"} className="block overflow-visible">
          {area && <path d={areaPath(geo.pts, geo.base)} style={{ fill: "color-mix(in oklab, var(--viz-1) 12%, transparent)" }} />}
          <path d={linePath(geo.pts)} fill="none" style={{ stroke: color }} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
          {lastDot && geo.last >= 0 && (
            <circle cx={geo.pts[geo.last].x} cy={geo.pts[geo.last].y!} r={4} style={{ fill: "var(--viz-1)", stroke: "var(--surface)" }} strokeWidth={1.5} />
          )}
        </svg>
      )}
      {hover && geo && (
        <ChartTooltip anchor={anchor}>
          <TipRow swatch="none" value={fmt(geo.stats.last)} label="last" />
          <TipRow swatch="none" value={fmt(geo.stats.first)} label="first" muted />
          <TipRow swatch="none" value={`${fmt(geo.stats.min)} – ${fmt(geo.stats.max)}`} label="range" muted />
        </ChartTooltip>
      )}
    </div>
  );
}
