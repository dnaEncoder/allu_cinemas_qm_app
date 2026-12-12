/* KPI tile (plan §5.4): label + (i) + source badges · value (.adm-figure, proportional) ·
   delta line (icon + signed value + period, coloured by direction × polarity) · sparkline OR
   target bullet. States: loading (same geometry), n/a (reason), live (pulsing dot).
   Presentational: MetricTile (foundation) wraps it with useMetric(). */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import type { SourceId } from "../data/types";
import type { Delta } from "../metrics/types";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/Skeleton";
import { Sparkline } from "../charts/Sparkline";
import { Bullet } from "../charts/Bullet";
import { SourceBadges } from "./SourceBadge";
import { DeltaText } from "./DeltaText";
import { InfoPopover, type MetricDefinition } from "./InfoPopover";
import { Badge } from "./Badge";

export interface KpiBullet {
  value: number;
  target: number;
  compare?: number;
  max?: number;
  format: (v: number) => string;
  /** "down" = lower is better (fill turns danger past target). */
  direction?: "up" | "down";
}

export interface KpiTileProps {
  /** Sentence case, no trailing colon. */
  label: string;
  /** Formatted value ("₹34.8L", "93.4%"). Ignored when `na` is set. */
  value: string;
  delta?: Delta | null;
  /** Compared period: "vs 13 Oct – 9 Nov". */
  period?: string;
  /** 12–28 points; last point gets the viz-1 dot. */
  spark?: (number | null)[];
  /** Renders a target bullet instead of the sparkline. */
  bullet?: KpiBullet;
  /** Second small figure beside the value (e.g. p90 next to p50). */
  secondary?: { label: string; value: string };
  /** Status chip beside the value (e.g. <StatusLabel severity="warning" variant="chip" size="sm" />). */
  status?: ReactNode;
  /** Shown in the label row when the tile is ≥ 17rem wide; always listed in the (i) popover. */
  sources?: SourceId[];
  definition?: MetricDefinition;
  loading?: boolean;
  /** Reason the metric is undefined for this slice ("n/a for walk-up"). Value shows "n/a". */
  na?: string;
  /** Pulsing success dot beside the label (today, live). */
  live?: boolean;
  estimate?: boolean;
  /** Makes the tile a link (chevron on hover, focus ring). */
  to?: string;
  onClick?: () => void;
  className?: string;
}

export function KpiTile({
  label,
  value,
  delta,
  period,
  spark,
  bullet,
  secondary,
  status,
  sources,
  definition,
  loading,
  na,
  live,
  estimate,
  to,
  onClick,
  className,
}: KpiTileProps) {
  const interactive = !!(to || onClick);
  const frame = cn(
    "@container/kpi group relative flex h-full min-h-33 min-w-0 flex-col rounded-md border border-hairline bg-surface p-(--adm-card-pad) text-left shadow-raised",
    interactive &&
      "transition-colors duration-(--dur-quick) hover:border-fg-3 has-[.kpi-hit:focus-visible]:outline-2 has-[.kpi-hit:focus-visible]:outline-offset-2 has-[.kpi-hit:focus-visible]:outline-focus",
    className,
  );

  if (loading) {
    return (
      <div className={frame} aria-busy aria-label={`${label}, loading`}>
        <Skeleton shape="line" className="h-3 w-24" />
        <Skeleton className="mt-3 h-8 w-28 rounded-xs" />
        <Skeleton shape="line" className="mt-3 h-3 w-36" />
        <Skeleton className="mt-auto h-6 w-full rounded-xs" />
      </div>
    );
  }

  const isNa = na != null;
  // Interactive tiles use a stretched link: the label is the link and its ::after covers the
  // tile, so the (i) button stays a separate, valid control above it.
  const hit = "kpi-hit outline-none after:absolute after:inset-0 after:rounded-md after:content-['']";
  const labelText = (
    <>
      {label}
      {live && <span className="sr-only"> (live)</span>}
      {interactive && <span className="sr-only">{`: ${isNa ? "n/a" : value}. Open`}</span>}
    </>
  );

  return (
    <div className={frame}>
      <div className="flex min-h-5 items-start gap-1.5">
        {live && (
          <span aria-hidden className="relative mt-1.5 flex size-2 shrink-0">
            <span className="absolute inset-0 rounded-full bg-success animate-pulse-ring" />
            <span className="relative size-2 rounded-full bg-success" />
          </span>
        )}
        {to ? (
          <Link to={to} className={cn("min-w-0 flex-1 line-clamp-2 text-label text-fg-2", hit)}>
            {labelText}
          </Link>
        ) : onClick ? (
          <button type="button" onClick={onClick} className={cn("min-w-0 flex-1 line-clamp-2 text-left text-label text-fg-2", hit)}>
            {labelText}
          </button>
        ) : (
          <p className="min-w-0 flex-1 line-clamp-2 text-label text-fg-2" title={label}>{labelText}</p>
        )}
        {sources && sources.length > 0 && (
          <span className="relative z-10 hidden shrink-0 @[17rem]/kpi:inline-flex">
            <SourceBadges sources={sources} className="flex-nowrap" />
          </span>
        )}
        {(definition || (sources && sources.length > 0)) && (
          <span className="relative z-10 -mt-px">
            <InfoPopover def={{ name: label, ...definition, sources: definition?.sources ?? sources }} />
          </span>
        )}
        {interactive && (
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden className="-mr-1 mt-px shrink-0 text-fg-3 opacity-0 transition-opacity group-hover:opacity-100 group-has-[.kpi-hit:focus-visible]:opacity-100" />
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <span className={cn("adm-figure", isNa ? "text-fg-3" : "text-fg")}>{isNa ? "n/a" : value}</span>
        {secondary && !isNa && (
          <span className="text-label text-fg-2">
            <span className="adm-figure-sm text-fg">{secondary.value}</span> {secondary.label}
          </span>
        )}
        {estimate && (
          <Badge tone="outline" dashed className="self-center">
            Estimate
          </Badge>
        )}
        {status && <span className="self-center">{status}</span>}
      </div>
      <div className="mt-1.5 min-h-4.5">
        {isNa ? <span className="text-label text-fg-2">{na}</span> : delta !== undefined && <DeltaText delta={delta} period={period} />}
      </div>
      <div className={cn("mt-auto pt-3", bullet && !isNa && "relative z-10")}>
        {!isNa && bullet ? (
          <Bullet value={bullet.value} target={bullet.target} compare={bullet.compare} max={bullet.max} format={bullet.format} direction={bullet.direction} label={label} height={20} />
        ) : !isNa && spark && spark.some((v) => v != null) ? (
          <Sparkline points={spark} height={24} ariaLabel={`${label} trend`} />
        ) : (
          <div className="h-5" aria-hidden />
        )}
      </div>
    </div>
  );
}

/** Row of KPI tiles: 6 across when the content area is ≥ 64rem (1440 viewport), 3 below (1280),
 *  2 in narrow containers. Equal heights. */
export function KpiRow({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div className="@container" role={label ? "group" : undefined} aria-label={label}>
      <div className={cn("grid auto-rows-fr grid-cols-2 gap-(--adm-gap) @[40rem]:grid-cols-3 @[64rem]:grid-cols-6", className)}>{children}</div>
    </div>
  );
}
