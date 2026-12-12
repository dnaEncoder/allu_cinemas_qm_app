/* React hooks over the metric layer (plan §6.5). Every page reads the same slice through these hooks,
   so a tile, its chart and its table always agree. Each hook has a plain function twin (compute*) for
   scripts, the kit's propagation panel and invariant checks.

   Recompute: aggregates are cached in a small LRU keyed by (dataset, store rev, clock bucket, filters,
   grain). The provider defers the filter slice (useDeferredValue) so the previous render holds at 60%
   opacity while the new one computes: wrap content in `useStaleClass()`. */
import { createContext, createElement, useContext, useMemo, type ReactNode } from "react";
import { DAY_MS, weekStartOf } from "../data/calendar";
import { CATEGORY_IDS, CATEGORY_LABEL, DAY_PARTS, PAYMENT_LABEL, SCREENS, TIER_LABEL, channelLabel, movieShort, movieTitle, screenName } from "../data/entities";
import { ZONE_IDS, ZONE_LABEL } from "../data/floorplan";
import type { Dataset, ZoneId } from "../data/types";
import type { GlobalParams, ResolvedRange } from "../state/filters";
import { newAcc, type Acc } from "./acc";
import { aggregate } from "./aggregate";
import { compareFilters, compareLabel, delta, stackDivisor } from "./compare";
import type { MetricCtx } from "./context";
import * as F from "./format";
import { getMetric, metricValue } from "./registry";
import type { BreakdownRow, CompareMode, Filters, GridCell, Grain, MetricValue, ScatterPoint, SeriesPoint, SeriesResult, TimeGrain } from "./types";

/* ---------------- context ---------------- */

export interface AdminData {
  ds: Dataset;
  ctx: MetricCtx;
  params: GlobalParams;
  range: ResolvedRange;
  /** The global slice (date range as day indices, dimension filters). */
  filters: Filters;
  compareMode: CompareMode;
  /** The compare slice, or null for "No comparison" / no earlier data. */
  compare: Filters | null;
  compareLabel: string | null;
  /** Resolved time granularity for time charts. */
  grain: TimeGrain;
  now: number;
  /** The range includes today: pages show LIVE and today is revealed up to now. */
  isLive: boolean;
  /** The deferred slice lags the latest filters (render at 60% opacity). */
  stale: boolean;
}

export const AdminDataContext = createContext<AdminData | null>(null);

export function AdminDataProvider({ value, children }: { value: AdminData; children: ReactNode }) {
  return createElement(AdminDataContext.Provider, { value }, children);
}

export function useAdminData(): AdminData {
  const v = useContext(AdminDataContext);
  if (!v) throw new Error("useAdminData must be used inside <AdminApp>");
  return v;
}

/** The global slice plus labels. */
export function useFilters() {
  const d = useAdminData();
  return {
    filters: d.filters,
    compare: d.compare,
    compareMode: d.compareMode,
    compareLabel: d.compareLabel,
    grain: d.grain,
    range: d.range,
    isLive: d.isLive,
    params: d.params,
  };
}

/** "adm-anim adm-stale" while the deferred slice catches up. */
export function useStaleClass(): string {
  return useAdminData().stale ? "adm-anim adm-stale" : "adm-anim adm-fresh";
}

/* ---------------- aggregate cache ---------------- */

const LRU_MAX = 96;
const lru = new Map<string, Map<string, Acc>>();

export function filterKey(f: Filters): string {
  return [f.from, f.to, f.screens.join(","), f.movies.map((m) => m ?? "earlier").join(","), f.channels.join(","), f.cutMin ?? "", f.stackDays?.join(",") ?? "", f.promo ?? ""].join("|");
}

/** Cached aggregate. */
export function agg(ctx: MetricCtx, f: Filters, by: Grain, by2?: Grain): Map<string, Acc> {
  const k = `${ctx.key}|${filterKey(f)}|${by}|${by2 ?? ""}`;
  const hit = lru.get(k);
  if (hit) {
    lru.delete(k);
    lru.set(k, hit);
    return hit;
  }
  const v = aggregate(ctx, f, by, by2);
  lru.set(k, v);
  if (lru.size > LRU_MAX) lru.delete(lru.keys().next().value!);
  return v;
}
export function clearAggCache(): void {
  lru.clear();
}

/* ---------------- labels ---------------- */

const DAYPART_LABEL = Object.fromEntries(DAY_PARTS.map((d) => [d.id, d.label])) as Record<string, string>;

/** Human label for a group key at a grain. */
export function groupLabel(g: Grain, key: string, ctx: MetricCtx): string {
  const ds = ctx.ds;
  switch (g) {
    case "total":
      return "All";
    case "day":
      return F.dateWithDay(ds.days[Number(key)]);
    case "week":
      return `w/c ${F.dateShort(ds.days[Number(key)])}`;
    case "hour": {
      const [d, h] = key.split(":").map(Number);
      return `${F.dateShort(ds.days[d])} ${F.hourLabel(h)}`;
    }
    case "hourOfDay":
      return F.hourLabel(Number(key));
    case "weekday":
      return F.weekdayShort(Number(key));
    case "show":
    case "interval": {
      const sh = ds.shows[Number(key)];
      if (!sh) return key;
      return `${screenName(sh.screen)} · ${movieShort(sh.movieId)} ${F.clock(sh.startAt)}`;
    }
    case "screen":
      return screenName(Number(key));
    case "movie":
      return key === "earlier" ? movieTitle(null) : movieTitle(key);
    case "channel":
      return channelLabel(key);
    case "dayPart":
      return DAYPART_LABEL[key] ?? key;
    case "item":
      return ctx.catalog.find((c) => c.product.id === key)?.product.name ?? key;
    case "category":
      return CATEGORY_LABEL[key as keyof typeof CATEGORY_LABEL] ?? key;
    case "tier":
      return key === "walkup" ? "Walk-up (no tier)" : (TIER_LABEL[key as keyof typeof TIER_LABEL] ?? key);
    case "payment":
      return PAYMENT_LABEL[key] ?? key;
    case "promo":
      return key === "none" ? "No code" : key;
    case "zone":
      return ZONE_LABEL[key as ZoneId] ?? key;
  }
}

/** Every key a grain can take in the slice (so empty groups still show, e.g. new items with no history). */
export function grainKeys(g: Grain, ctx: MetricCtx, f: Filters): string[] {
  const ds = ctx.ds;
  switch (g) {
    case "total":
      return ["all"];
    case "day":
      return range(f.from, Math.min(f.to, ds.today)).map(String);
    case "week":
      return [...new Set(range(f.from, Math.min(f.to, ds.today)).map((d) => weekStartOf(ds.weekday, d)))].map(String);
    case "hourOfDay":
      return range(10, 25).map(String);
    case "weekday":
      return [1, 2, 3, 4, 5, 6, 0].map(String);
    case "screen":
      return SCREENS.filter((s) => !f.screens.length || f.screens.includes(s.id)).map((s) => String(s.id));
    case "channel":
      return ["app-seat", "app-pickup", "walkup"].filter((c) => !f.channels.length || (f.channels as string[]).includes(c));
    case "dayPart":
      return DAY_PARTS.map((d) => d.id);
    case "item":
      return ctx.catalog.filter((c) => !c.archived).map((c) => c.product.id);
    case "category":
      return [...CATEGORY_IDS];
    case "tier":
      return ["blue", "gold", "grandeur", "legacy"];
    case "zone":
      return [...ZONE_IDS];
    default:
      return [];
  }
}

function range(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

/** Natural order for a grain's keys (time grains chronological, shows by start). */
function sortKeys(g: Grain, keys: string[], ctx: MetricCtx): string[] {
  const num = (k: string) => Number(k);
  switch (g) {
    case "day":
    case "week":
    case "hourOfDay":
    case "screen":
      return keys.sort((a, b) => num(a) - num(b));
    case "weekday":
      return keys.sort((a, b) => ((num(a) + 6) % 7) - ((num(b) + 6) % 7));
    case "hour":
      return keys.sort((a, b) => {
        const [da, ha] = a.split(":").map(Number);
        const [db, hb] = b.split(":").map(Number);
        return da - db || ha - hb;
      });
    case "show":
    case "interval":
      return keys.sort((a, b) => ctx.ds.shows[num(a)].startAt - ctx.ds.shows[num(b)].startAt);
    case "dayPart":
      return keys.sort((a, b) => DAY_PARTS.findIndex((d) => d.id === a) - DAY_PARTS.findIndex((d) => d.id === b));
    default:
      return keys;
  }
}

/* ---------------- compute functions ---------------- */

export interface MetricOptions {
  /** Patch the global slice for this call (e.g. { promo: "ALLU10" }, { channels: ["walkup"] }). */
  filters?: Partial<Filters>;
  /** Skip the compare period. */
  noCompare?: boolean;
  /** Skip the sparkline. */
  noSpark?: boolean;
}

function patch(f: Filters, p?: Partial<Filters>): Filters {
  return p ? { ...f, ...p } : f;
}
function patchCompare(d: Pick<AdminData, "compare">, p?: Partial<Filters>): Filters | null {
  if (!d.compare) return null;
  if (!p) return d.compare;
  // Dimension patches carry to the compare slice; the date window stays the compare window.
  const { from: _f, to: _t, cutMin: _c, stackDays: _s, ...dims } = p;
  void _f;
  void _t;
  void _c;
  void _s;
  return { ...d.compare, ...dims };
}

/** Why a metric is undefined for this slice ("n/a for walk-up"), or null. */
export function naReason(id: string, f: Filters): string | null {
  const def = getMetric(id);
  if (def.appOnly && f.channels.length && f.channels.every((c) => c === "walkup")) return "n/a for walk-up";
  if (def.perHead && f.channels.length && new Set(f.channels).size < 3) return "n/a for this channel";
  return null;
}

type DataLike = Pick<AdminData, "ctx" | "filters" | "compare" | "grain">;

export function computeMetrics(d: DataLike, ids: string[], opts?: MetricOptions): MetricValue[] {
  const f = patch(d.filters, opts?.filters);
  const cf = opts?.noCompare ? null : patchCompare(d, opts?.filters);
  const cur = agg(d.ctx, f, "total").get("all") ?? newAcc("all");
  const prevAcc = cf ? (agg(d.ctx, cf, "total").get("all") ?? newAcc("all")) : null;
  const n = stackDivisor(cf);
  const sparkGrain: Grain = f.to - f.from + 1 <= 2 ? "hour" : "day";
  const spark = opts?.noSpark ? null : agg(d.ctx, f, sparkGrain);
  const sparkKeys = spark ? timeKeys(sparkGrain, d.ctx, f) : [];
  return ids.map((id) => {
    const def = getMetric(id);
    const na = naReason(id, f);
    const value = na ? null : metricValue(id, cur, d.ctx);
    let prev = prevAcc && !na ? metricValue(id, prevAcc, d.ctx) : null;
    if (prev != null && n > 1 && def.additive) prev /= n;
    const sp = spark && def.grains.includes(sparkGrain) && !na ? sparkKeys.map((k) => { const a = spark.get(k.key); return a ? metricValue(id, a, d.ctx) : null; }).filter((v): v is number => v != null) : [];
    return {
      id,
      def,
      value,
      display: na ?? (value == null ? F.DASH : def.format(value, { compact: def.unit === "inr" && Math.abs(value) >= 100_000 })),
      compare: prev,
      delta: cf ? delta(value, prev, def) : null,
      spark: sp,
      na: na ?? undefined,
      target: def.target?.(d.ctx.settings),
    } as MetricValue;
  });
}

/** Time buckets of a slice at a time grain, with their timestamps. */
export function timeKeys(g: TimeGrain | "hour" | "day" | "week", ctx: MetricCtx, f: Filters): { key: string; t: number; day: number }[] {
  const ds = ctx.ds;
  const to = Math.min(f.to, ds.today);
  const out: { key: string; t: number; day: number }[] = [];
  if (g === "day") for (let dd = f.from; dd <= to; dd++) out.push({ key: String(dd), t: ds.dayStart[dd], day: dd });
  else if (g === "week") {
    const seen = new Set<number>();
    for (let dd = f.from; dd <= to; dd++) {
      const w = weekStartOf(ds.weekday, dd);
      if (seen.has(w)) continue;
      seen.add(w);
      out.push({ key: String(w), t: w >= 0 ? ds.dayStart[w] : ds.dayStart[0] + w * DAY_MS, day: w });
    }
  } else {
    for (let dd = f.from; dd <= to; dd++)
      for (let h = 10; h < 26; h++) {
        const t = ds.dayStart[dd] + h * 3_600_000;
        if (dd === ds.today && t > ctx.now) break;
        out.push({ key: `${dd}:${h}`, t, day: dd });
      }
  }
  return out;
}

export function computeSeries(d: DataLike, id: string, grainArg?: TimeGrain, opts?: MetricOptions): SeriesResult {
  const def = getMetric(id);
  const f = patch(d.filters, opts?.filters);
  const cf = opts?.noCompare ? null : patchCompare(d, opts?.filters);
  const grain = grainArg ?? d.grain;
  const cur = agg(d.ctx, f, grain);
  const keys = timeKeys(grain, d.ctx, f);
  const na = naReason(id, f);
  const points: SeriesPoint[] = keys.map((k) => {
    const a = cur.get(k.key);
    return { t: k.t, v: na ? null : a ? metricValue(id, a, d.ctx) : def.additive ? 0 : null };
  });
  let compare: SeriesPoint[] | null = null;
  if (cf && !na) {
    if (cf.stackDays?.length) {
      // Today vs the average of the same weekday over the last 4 weeks, hour by hour.
      if (grain === "hour") {
        const byHour = agg(d.ctx, cf, "hourOfDay");
        const n = cf.stackDays.length;
        compare = range(10, 25).map((h) => {
          const a = byHour.get(String(h));
          let v = a ? metricValue(id, a, d.ctx) : null;
          if (v != null && def.additive) v /= n;
          return { t: d.ctx.ds.dayStart[d.ctx.ds.today] + h * 3_600_000, v };
        });
      }
    } else {
      const shift = f.from - cf.from;
      const prev = agg(d.ctx, cf, grain);
      compare = keys.map((k) => {
        const pk = grain === "hour" ? `${k.day - shift}:${k.key.split(":")[1]}` : String(Number(k.key) - shift);
        const a = prev.get(pk);
        return { t: k.t, v: a ? metricValue(id, a, d.ctx) : null };
      });
    }
  }
  return { grain, points, compare, compareLabel: cf ? compareLabelOf(d) : null };
}

function compareLabelOf(d: DataLike): string | null {
  return (d as Partial<AdminData>).compareLabel ?? null;
}

export interface BreakdownOptions extends MetricOptions {
  sort?: "value" | "natural";
  limit?: number;
  /** Include keys with no data (e.g. new items with no history). Default true for enumerable grains. */
  includeEmpty?: boolean;
}

export function computeBreakdown(d: DataLike, id: string, by: Grain, opts?: BreakdownOptions): BreakdownRow[] {
  const def = getMetric(id);
  const f = patch(d.filters, opts?.filters);
  const cf = opts?.noCompare ? null : patchCompare(d, opts?.filters);
  const cur = agg(d.ctx, f, by);
  const prev = cf && !cf.stackDays?.length ? agg(d.ctx, cf, by) : null;
  const na = naReason(id, f);
  const keySet = new Set(cur.keys());
  if (opts?.includeEmpty !== false) for (const k of grainKeys(by, d.ctx, f)) keySet.add(k);
  // Time grains compare by position; other grains compare like for like.
  const shift = cf ? f.from - cf.from : 0;
  let rows: BreakdownRow[] = [...keySet].map((key) => {
    const a = cur.get(key);
    const value = na ? null : a ? metricValue(id, a, d.ctx) : def.additive ? 0 : null;
    let pk = key;
    if (by === "day" || by === "week") pk = String(Number(key) - shift);
    const pa = prev?.get(pk);
    const pv = pa ? metricValue(id, pa, d.ctx) : null;
    return { key, label: groupLabel(by, key, d.ctx), value, compare: pv, delta: prev ? delta(value, pv, def) : null };
  });
  if (opts?.sort === "value" || (!opts?.sort && !["day", "week", "hour", "hourOfDay", "weekday", "dayPart", "show", "interval"].includes(by))) {
    const sign = def.direction === "down" ? 1 : -1;
    rows.sort((x, y) => (x.value == null ? 1 : y.value == null ? -1 : sign * (x.value - y.value)));
  } else {
    const order = sortKeys(by, rows.map((r) => r.key), d.ctx);
    const pos = new Map(order.map((k, i) => [k, i]));
    rows.sort((x, y) => pos.get(x.key)! - pos.get(y.key)!);
  }
  if (opts?.limit) rows = rows.slice(0, opts.limit);
  return rows;
}

export interface GridResult {
  rows: { key: string; label: string }[];
  cols: { key: string; label: string }[];
  cells: GridCell[];
}
export function computeGrid(d: DataLike, id: string, rowsG: Grain, colsG: Grain, opts?: MetricOptions): GridResult {
  const f = patch(d.filters, opts?.filters);
  const m = agg(d.ctx, f, rowsG, colsG);
  const na = naReason(id, f);
  const rk = new Set<string>(grainKeys(rowsG, d.ctx, f));
  const ck = new Set<string>(grainKeys(colsG, d.ctx, f));
  for (const k of m.keys()) {
    const [r, c] = k.split("|");
    rk.add(r);
    ck.add(c);
  }
  const rows = sortKeys(rowsG, [...rk], d.ctx).map((key) => ({ key, label: groupLabel(rowsG, key, d.ctx) }));
  const cols = sortKeys(colsG, [...ck], d.ctx).map((key) => ({ key, label: groupLabel(colsG, key, d.ctx) }));
  const cells: GridCell[] = [];
  for (const r of rows)
    for (const c of cols) {
      const a = m.get(`${r.key}|${c.key}`);
      cells.push({ row: r.key, col: c.key, value: na || !a ? null : metricValue(id, a, d.ctx) });
    }
  return { rows, cols, cells };
}

export interface PointsOptions extends MetricOptions {
  size?: string;
  colorKey?: (key: string, ctx: MetricCtx) => string | undefined;
}
export function computePoints(d: DataLike, xId: string, yId: string, by: Grain, opts?: PointsOptions): ScatterPoint[] {
  const f = patch(d.filters, opts?.filters);
  const m = agg(d.ctx, f, by);
  const out: ScatterPoint[] = [];
  for (const [key, a] of m) {
    const x = metricValue(xId, a, d.ctx);
    const y = metricValue(yId, a, d.ctx);
    if (x == null || y == null) continue;
    const size = opts?.size ? (metricValue(opts.size, a, d.ctx) ?? undefined) : undefined;
    out.push({ id: key, label: groupLabel(by, key, d.ctx), x, y, size, colorKey: opts?.colorKey?.(key, d.ctx), ref: key });
  }
  return out;
}

/* ---------------- hooks ---------------- */

export function useMetrics(ids: string[], opts?: MetricOptions): MetricValue[] {
  const d = useAdminData();
  const key = ids.join(",");
  const ok = JSON.stringify(opts ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => computeMetrics(d, ids, opts), [d.ctx, d.filters, d.compare, key, ok]);
}
export function useMetric(id: string, opts?: MetricOptions): MetricValue {
  return useMetrics([id], opts)[0];
}
export function useSeries(id: string, grain?: TimeGrain, opts?: MetricOptions): SeriesResult {
  const d = useAdminData();
  const ok = JSON.stringify(opts ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => ({ ...computeSeries(d, id, grain, opts), compareLabel: d.compare ? d.compareLabel : null }), [d.ctx, d.filters, d.compare, d.grain, id, grain, ok]);
}
export function useBreakdown(id: string, by: Grain, opts?: BreakdownOptions): BreakdownRow[] {
  const d = useAdminData();
  const ok = JSON.stringify(opts ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => computeBreakdown(d, id, by, opts), [d.ctx, d.filters, d.compare, id, by, ok]);
}
export function useGrid(id: string, rows: Grain, cols: Grain, opts?: MetricOptions): GridResult {
  const d = useAdminData();
  const ok = JSON.stringify(opts ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => computeGrid(d, id, rows, cols, opts), [d.ctx, d.filters, id, rows, cols, ok]);
}
export function usePoints(xId: string, yId: string, by: Grain, opts?: PointsOptions): ScatterPoint[] {
  const d = useAdminData();
  const ok = JSON.stringify({ ...opts, colorKey: opts?.colorKey ? String(opts.colorKey) : null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => computePoints(d, xId, yId, by, opts), [d.ctx, d.filters, xId, yId, by, ok]);
}
/** Raw accumulators for bespoke views (stage histograms, funnels). */
export function useAggregate(by: Grain, by2?: Grain, opts?: { filters?: Partial<Filters> }): Map<string, Acc> {
  const d = useAdminData();
  const ok = JSON.stringify(opts ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => agg(d.ctx, patch(d.filters, opts?.filters), by, by2), [d.ctx, d.filters, by, by2, ok]);
}

export { compareFilters, compareLabel };
