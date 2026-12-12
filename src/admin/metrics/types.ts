/* Shared metric-layer types (plan §6.5). Imported by the registry, the aggregator,
   hooks, the UI kit and the pages. */
import type { ChannelId, SourceId } from "../data/types";

export type MetricGroup =
  | "Sales"
  | "Per-head"
  | "Funnel"
  | "Operations"
  | "Quality"
  | "Menu"
  | "Discounts"
  | "Staffing"
  | "CV"
  | "Guests"
  | "Composite";

export const METRIC_GROUPS: MetricGroup[] = [
  "Sales",
  "Per-head",
  "Funnel",
  "Operations",
  "Quality",
  "Menu",
  "Discounts",
  "Staffing",
  "CV",
  "Guests",
  "Composite",
];

export type MetricUnit =
  | "inr"
  | "pct"
  | "count"
  | "duration"
  | "ratio"
  | "rating"
  | "inr_per_min"
  | "inr_per_hour"
  | "people"
  | "hours"
  | "minutes"
  | "days"
  | "decimal"
  | "label";

/** How a metric is consumed. Scalars have `compute`; the rest are documented structures
 *  that pages read through dedicated hooks (see BUILD_CONTRACT §5c). */
export type MetricKind = "scalar" | "split" | "distribution" | "relationship" | "label";

export type Grain =
  | "total"
  | "day"
  | "week"
  | "hour"
  | "hourOfDay"
  | "weekday"
  | "show"
  | "interval"
  | "screen"
  | "movie"
  | "channel"
  | "dayPart"
  | "item"
  | "category"
  | "tier"
  | "payment"
  | "promo"
  | "zone";

export type TimeGrain = "hour" | "day" | "week";
export type CompareMode = "prev" | "4w" | "none";

/** Global filter slice (date range as inclusive day indices). */
export interface Filters {
  from: number;
  to: number;
  /** Empty = all. */
  screens: number[];
  /** Empty = all. `null` = "Earlier titles". */
  movies: (string | null)[];
  /** Empty = all. */
  channels: ChannelId[];
  /** Cut the LAST day of the range at this minute of day (live "same time" comparisons). */
  cutMin?: number;
  /** Compare-only: average over this many stacked periods (today vs avg of last 4 same weekdays). */
  stackDays?: number[];
  /** Discount scope: redeeming-vs-baseline cells are filled for this code. */
  promo?: string | null;
}

export interface FormatOpts {
  compact?: boolean;
  signed?: boolean;
}

export interface MetricDef {
  id: string;
  name: string;
  /** Short label for tight spaces (table headers, axis titles). */
  short?: string;
  group: MetricGroup;
  definition: string;
  formula: string;
  sources: SourceId[];
  unit: MetricUnit;
  format: (v: number, opts?: FormatOpts) => string;
  direction: "up" | "down" | "neutral";
  /** Noise floor for "No change" in the metric's own units (pct metrics: fraction, e.g. 0.002 = 0.2pp). */
  epsilon?: number;
  /** Can it be summed across groups (and averaged when stacking compare periods)? */
  additive: boolean;
  /** Grains where it is valid (drives Explore's disabled options). */
  grains: Grain[];
  kind: MetricKind;
  /** Scalars: compute from an accumulator. null = undefined for this slice. */
  compute?: (acc: import("./acc").Acc, ctx: import("./context").MetricCtx) => number | null;
  target?: (settings: import("../state/settings").Settings) => number | undefined;
  /** Where the plan says it appears. */
  appears: string[];
  /** split: the base metric and the dimension it is split by. */
  split?: { of: string; by: Grain };
  /** relationship: the x/y metrics it plots. */
  relation?: { x: string; y: string; by: Grain };
  /** When a channel filter makes it undefined, e.g. "walk-up" for app-only metrics. */
  appOnly?: boolean;
  /** Divides order figures by admits. Admits can't be split by channel, so the metric is n/a under a
      partial channel filter (plan §2.3) rather than orders-in-channel ÷ all admits. */
  perHead?: boolean;
  /** CV metrics are venue-wide: screen, film and channel filters do not apply. */
  venueWide?: boolean;
  /** Plain-language reason shown when a grain is not valid ("Queue wait isn't measured per item"). */
  grainNote?: string;
  /** Mark estimates and projections honestly. */
  estimate?: boolean;
}

export type DeltaTone = "good" | "bad" | "neutral";

export interface Delta {
  cur: number | null;
  prev: number | null;
  /** cur − prev in the metric's units. */
  abs: number | null;
  /** abs ÷ |prev| */
  rel: number | null;
  /** pct metrics read in pp, durations in m:ss, everything else abs (+ rel). */
  mode: "pp" | "abs" | "duration";
  dir: "up" | "down" | "flat";
  tone: DeltaTone;
  /** Below the noise floor. */
  noChange: boolean;
  /** "+₹3 (3.0%)", "+2.1pp", "−0:12", "No change", "No comparison" */
  text: string;
}

export interface MetricValue {
  id: string;
  def: MetricDef;
  value: number | null;
  /** Formatted value ("₹34.8L", "93.4%", "n/a"). */
  display: string;
  compare: number | null;
  delta: Delta | null;
  /** Sparkline points across the current range (day grain, or hour for single days). */
  spark: (number | null)[];
  /** Why the value is n/a in this slice ("n/a for walk-up"). */
  na?: string;
  target?: number;
}

export interface SeriesPoint {
  /** ms (time series) or numeric key. */
  t: number;
  v: number | null;
}

export interface SeriesResult {
  grain: TimeGrain;
  points: SeriesPoint[];
  /** Compare values aligned to `points` (same t). */
  compare: SeriesPoint[] | null;
  compareLabel: string | null;
}

export interface BreakdownRow {
  key: string;
  label: string;
  value: number | null;
  compare: number | null;
  delta: Delta | null;
}

export interface GridCell {
  row: string;
  col: string;
  value: number | null;
}

export interface ScatterPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  size?: number;
  colorKey?: string;
  /** Underlying entity for drawers: show id, product id, day index… */
  ref?: string;
}
