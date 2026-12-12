/* Sales page model: splits with compare deltas (honouring the Today "usual day" stack), time buckets,
   one raw pass over the slice's orders for the basket (order values, bought-together pairs, AOV of
   orders containing an item) and per-show spend per head for the dot strip. Every money figure is read
   the way metrics/aggregate.ts reads it (live repricing, cut at now, cancelled orders excluded), so
   totals here reconcile with the registry metrics on the tiles. */
import { useMemo } from "react";
import { CATEGORY_IDS, CATEGORY_LABEL, CHANNELS, DAY_PARTS, movieShort, screenName } from "../../data/entities";
import type { ProductCategory } from "@/types";
import type { ChannelId, DayPart } from "../../data/types";
import { agg, timeKeys, useAdminData, type AdminData } from "../../metrics/hooks";
import { delta as deltaOf, stackDivisor } from "../../metrics/compare";
import { getMetric, metricValue } from "../../metrics/registry";
import type { MetricCtx } from "../../metrics/context";
import type { Delta, Filters, Grain, TimeGrain } from "../../metrics/types";
import * as F from "../../metrics/format";

/* ---------------- words ---------------- */

/** Mid-sentence channel names. */
export const CHANNEL_WORD: Record<ChannelId, string> = { "app-seat": "seat delivery", "app-pickup": "app pickup", walkup: "walk-up" };
export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export const isCategory = (v: string): v is ProductCategory => (CATEGORY_IDS as string[]).includes(v);
export const isDayPart = (v: string): v is DayPart => DAY_PARTS.some((d) => d.id === v);
export const categoryWord = (id: string) => (id === "snacks" ? "nachos & snacks" : (CATEGORY_LABEL[id as ProductCategory] ?? id).toLowerCase());

/** The compare period as a phrase that follows "on" / "against": "13 Nov – 10 Dec", "the usual Friday by 7:42 PM". */
export function periodPhrase(d: Pick<AdminData, "compare" | "compareLabel" | "ds" | "now">): string | null {
  if (!d.compare || !d.compareLabel) return null;
  if (d.compare.stackDays?.length) return `the usual ${F.WEEKDAY_LONG[d.ds.weekday[d.ds.today]]} by ${F.clock(d.now)}`;
  return d.compareLabel.replace(/^vs /, "");
}

/** "+12%" / "−4%" for sentences (whole percent above 10%, one decimal below). */
export function relWord(rel: number): string {
  const a = Math.abs(rel);
  return `${rel >= 0 ? "+" : F.MINUS}${(a * 100).toFixed(a >= 0.1 ? 0 : 1)}%`;
}

/** Movers sentence over named parts with relative change: "Seat delivery grew 31% while walk-up fell 4%". */
export function moversSentence(parts: { label: string; rel: number | null }[], period: string, noun = "parts"): string | null {
  const r = parts.filter((p): p is { label: string; rel: number } => p.rel != null && Number.isFinite(p.rel)).sort((a, b) => b.rel - a.rel);
  if (r.length < 2) return null;
  const pc = (v: number) => `${(Math.abs(v) * 100).toFixed(Math.abs(v) >= 0.1 ? 0 : 1)}%`;
  const top = r[0];
  const low = r[r.length - 1];
  if (Math.abs(top.rel) < 0.005 && Math.abs(low.rel) < 0.005) return `Every one of the ${noun} held level with ${period}`;
  if (top.rel > 0 && low.rel < 0) return `${cap(top.label)} grew ${pc(top.rel)} against ${period} while ${low.label} fell ${pc(low.rel)}`;
  if (low.rel >= 0) return `All ${r.length} ${noun} grew against ${period}; ${top.label} fastest, up ${pc(top.rel)}`;
  return `All ${r.length} ${noun} fell against ${period}; ${low.label} most, down ${pc(low.rel)}`;
}

/* ---------------- splits with compare ---------------- */

export interface SplitRow {
  key: string;
  value: number | null;
  compare: number | null;
  delta: Delta | null;
}

/** A metric split by a non-time grain, with the compare value per key (additive metrics divided across
    the Today stack, like useMetrics) and a registry delta. `patch` narrows both slices (e.g. a channel). */
export function computeSplit(d: Pick<AdminData, "ctx" | "filters" | "compare">, id: string, by: Grain, patch?: Partial<Filters>): Map<string, SplitRow> {
  const def = getMetric(id);
  const f = patch ? { ...d.filters, ...patch } : d.filters;
  const cf = d.compare ? (patch ? { ...d.compare, ...patch } : d.compare) : null;
  const cur = agg(d.ctx, f, by);
  const prev = cf ? agg(d.ctx, cf, by) : null;
  const n = stackDivisor(cf);
  const keys = new Set<string>(cur.keys());
  const out = new Map<string, SplitRow>();
  for (const k of keys) {
    const a = cur.get(k)!;
    const value = metricValue(id, a, d.ctx);
    const pa = prev?.get(k);
    let pv = pa ? metricValue(id, pa, d.ctx) : null;
    if (pv != null && n > 1 && def.additive) pv /= n;
    out.set(k, { key: k, value, compare: pv, delta: cf ? deltaOf(value, pv, def) : null });
  }
  return out;
}

export function useSplit(id: string, by: Grain, patch?: Partial<Filters>): Map<string, SplitRow> {
  const d = useAdminData();
  const pk = JSON.stringify(patch ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => computeSplit(d, id, by, patch), [d.ctx, d.filters, d.compare, id, by, pk]);
}

/** Channels in the global channel filter (all three when unfiltered). */
export function useChannelsInScope() {
  const { filters } = useAdminData();
  return useMemo(() => (filters.channels.length ? CHANNELS.filter((c) => filters.channels.includes(c.id)) : CHANNELS), [filters.channels]);
}

/* ---------------- time buckets ---------------- */

/** Tick / tooltip label for a time bucket. */
export function bucketLabel(grain: TimeGrain, t: number, n: number): string {
  if (grain === "hour") return F.hourLabel(new Date(t).getHours());
  if (grain === "week") return F.dateShort(t);
  return n <= 10 ? F.dateWithDay(t) : F.dateShort(t);
}

export interface CategorySeries {
  key: ProductCategory;
  label: string;
  points: { t: number; v: number | null }[];
  compare: { t: number; v: number | null }[] | null;
  total: number;
  prevTotal: number | null;
}

/** Net sales per category per time bucket, with the compare period aligned by position (or, for Today,
    the usual weekday hour by hour), mirroring computeSeries. */
export function useCategorySeries(): CategorySeries[] {
  const { ctx, ds, filters, compare, grain } = useAdminData();
  return useMemo(() => {
    const keys = timeKeys(grain, ctx, filters);
    const cur = agg(ctx, filters, grain, "category");
    const out: CategorySeries[] = [];
    const nStack = stackDivisor(compare);
    const prevStack = compare?.stackDays?.length ? agg(ctx, compare, "hourOfDay", "category") : null;
    const prev = compare && !compare.stackDays?.length ? agg(ctx, compare, grain, "category") : null;
    const shift = compare ? filters.from - compare.from : 0;
    const totals = agg(ctx, filters, "category");
    const prevTotals = compare ? agg(ctx, compare, "category") : null;
    for (const c of CATEGORY_IDS) {
      const points = keys.map((k) => {
        const a = cur.get(`${k.key}|${c}`);
        return { t: k.t, v: a ? (metricValue("net_sales", a, ctx) ?? 0) : 0 };
      });
      let cmp: CategorySeries["compare"] = null;
      if (prevStack && grain === "hour") {
        cmp = [];
        for (let h = 10; h < 26; h++) {
          const a = prevStack.get(`${h}|${c}`);
          cmp.push({ t: ds.dayStart[ds.today] + h * 3_600_000, v: a ? (metricValue("net_sales", a, ctx) ?? 0) / nStack : 0 });
        }
      } else if (prev) {
        cmp = keys.map((k) => {
          const pk = grain === "hour" ? `${k.day - shift}:${k.key.split(":")[1]}` : String(Number(k.key) - shift);
          const a = prev.get(`${pk}|${c}`);
          return { t: k.t, v: a ? (metricValue("net_sales", a, ctx) ?? 0) : 0 };
        });
      }
      const ta = totals.get(c);
      const pa = prevTotals?.get(c);
      out.push({
        key: c,
        label: CATEGORY_LABEL[c],
        points,
        compare: cmp,
        total: ta ? (metricValue("net_sales", ta, ctx) ?? 0) : 0,
        prevTotal: compare ? (pa ? (metricValue("net_sales", pa, ctx) ?? 0) / nStack : 0) : null,
      });
    }
    return out;
  }, [ctx, ds, filters, compare, grain]);
}

/* ---------------- raw order pass ---------------- */

interface OrderVisit {
  /** List value of the order (before discounts). */
  gross: number;
  net: number;
  /** Distinct catalog indices in the order. */
  items: number[];
}

/** Walks the slice's paid, non-cancelled orders exactly as aggregate() counts them. */
function forEachOrder(ctx: MetricCtx, f: Filters, fn: (v: OrderVisit) => void): void {
  const ds = ctx.ds;
  const live = ctx.live;
  const screens = f.screens.length ? new Set(f.screens) : null;
  const movies = f.movies.length ? new Set(f.movies.map((m) => m ?? "earlier")) : null;
  const channels = f.channels.length ? new Set(f.channels) : null;
  const days: number[] = [];
  if (f.stackDays?.length) days.push(...f.stackDays);
  else for (let d = Math.max(0, f.from); d <= Math.min(ds.today, f.to); d++) days.push(d);
  const lastDay = f.stackDays?.length ? -1 : f.to;
  const seen = new Set<number>();
  for (const d of days) {
    const cutMin = f.stackDays?.length ? (f.cutMin ?? Infinity) : d === lastDay && f.cutMin != null ? f.cutMin : Infinity;
    const cut = Math.min(cutMin, d === ds.today ? ctx.nowMin : Infinity);
    const cutMs = cut === Infinity ? Infinity : ds.dayStart[d] + cut * 60_000;
    const isLive = live != null && d === ds.today;
    for (let oi = ds.index.ordersByDayStart[d]; oi < ds.index.ordersByDayStart[d + 1]; oi++) {
      const o = ds.orders[oi];
      if (o.placedAt > cutMs) break;
      const sh = ds.shows[o.showIdx];
      if (screens && !screens.has(sh.screen)) continue;
      if (movies && !movies.has(sh.movieId ?? "earlier")) continue;
      if (channels && !channels.has(o.channel)) continue;
      if (o.cancelledAt != null && o.cancelledAt <= cutMs) continue;
      const li = isLive ? oi - live!.orderFrom : -1;
      seen.clear();
      for (let k = 0; k < o.lineCount; k++) {
        const lIdx = o.lineStart + k;
        const lj = isLive ? lIdx - live!.lineFrom : -1;
        const qty = isLive ? live!.lineQty[lj] : ds.lines[lIdx].quantity;
        if (qty <= 0) continue;
        seen.add(isLive ? live!.lineProduct[lj] : ds.lines[lIdx].productIdx);
      }
      fn({ gross: isLive ? live!.gross[li] : o.gross, net: isLive ? live!.net[li] : o.net, items: [...seen] });
    }
  }
}

export interface Pair {
  a: number;
  b: number;
  n: number;
  lift: number;
}

export interface BasketModel {
  orders: number;
  /** Order values before discounts, sorted ascending. */
  values: Float64Array;
  median: number | null;
  /** Orders containing each catalog index, and Σ order net over those orders. */
  withCount: Float64Array;
  withNet: Float64Array;
  /** Most frequent companion per catalog index (-1 = none) and the share of its orders that carried it. */
  partner: Int32Array;
  partnerShare: Float64Array;
  /** Top pairs by lift, above a support floor. */
  pairs: Pair[];
}

export function computeBasket(ctx: MetricCtx, f: Filters): BasketModel {
  const n = Math.max(ctx.catalog.length, 1);
  const vals: number[] = [];
  const withCount = new Float64Array(n);
  const withNet = new Float64Array(n);
  const pair = new Map<number, number>();
  forEachOrder(ctx, f, (v) => {
    vals.push(v.gross);
    const it = v.items;
    for (let i = 0; i < it.length; i++) {
      const a = it[i];
      if (a >= n) continue;
      withCount[a]++;
      withNet[a] += v.net;
      for (let j = i + 1; j < it.length; j++) {
        const b = it[j];
        if (b >= n) continue;
        const key = a < b ? a * 4096 + b : b * 4096 + a;
        pair.set(key, (pair.get(key) ?? 0) + 1);
      }
    }
  });
  const values = Float64Array.from(vals).sort();
  const N = values.length;
  const partner = new Int32Array(n).fill(-1);
  const partnerN = new Float64Array(n);
  const partnerShare = new Float64Array(n);
  const pairs: Pair[] = [];
  const floor = Math.max(8, N * 0.004);
  for (const [key, c] of pair) {
    const a = Math.floor(key / 4096);
    const b = key % 4096;
    if (c > partnerN[a]) {
      partnerN[a] = c;
      partner[a] = b;
    }
    if (c > partnerN[b]) {
      partnerN[b] = c;
      partner[b] = a;
    }
    if (c >= floor && withCount[a] && withCount[b]) pairs.push({ a, b, n: c, lift: (c * N) / (withCount[a] * withCount[b]) });
  }
  for (let i = 0; i < n; i++) partnerShare[i] = withCount[i] ? partnerN[i] / withCount[i] : 0;
  pairs.sort((x, y) => y.lift - x.lift || y.n - x.n);
  return { orders: N, values, median: N ? (N % 2 ? values[(N - 1) / 2] : (values[N / 2 - 1] + values[N / 2]) / 2) : null, withCount, withNet, partner, partnerShare, pairs: pairs.slice(0, 5) };
}

export function useBasket(): BasketModel {
  const { ctx, filters } = useAdminData();
  return useMemo(() => computeBasket(ctx, filters), [ctx, filters]);
}

/** Share of values in [lo, hi). */
export function shareBetween(values: Float64Array, lo: number, hi: number): number {
  if (!values.length) return 0;
  let c = 0;
  for (const v of values) if (v >= lo && v < hi) c++;
  return c / values.length;
}

/* ---------------- shows ---------------- */

export interface ShowDot {
  idx: number;
  movieKey: string;
  dayPart: DayPart;
  sph: number;
  admits: number;
  net: number;
  label: string;
}

const MIN_ADMITS = 20;

/** One dot per show with enough admits whose interval has finished (inside the slice's cut). */
function showDots(ctx: MetricCtx, f: Filters): ShowDot[] {
  const ds = ctx.ds;
  const by = agg(ctx, f, "show");
  const out: ShowDot[] = [];
  for (const [k, a] of by) {
    const idx = Number(k);
    const sh = ds.shows[idx];
    if (!sh || sh.cancelled) continue;
    const ivEnd = ctx.intervalOf(idx).end;
    if (ivEnd > ctx.now) continue;
    const onCutDay = f.stackDays?.length ? f.stackDays.includes(sh.day) : sh.day === f.to;
    if (f.cutMin != null && onCutDay && (ivEnd - ds.dayStart[sh.day]) / 60_000 > f.cutMin) continue;
    if (a.admits < MIN_ADMITS) continue;
    const sph = metricValue("sph", a, ctx);
    if (sph == null) continue;
    out.push({
      idx,
      movieKey: sh.movieId ?? "earlier",
      dayPart: sh.dayPart,
      sph,
      admits: a.admits,
      net: metricValue("net_sales", a, ctx) ?? 0,
      label: `${screenName(sh.screen)} · ${F.clock(sh.startAt)}, ${F.dateWithDay(ds.days[sh.day])}`,
    });
  }
  return out;
}

export interface FilmRow {
  key: string;
  label: string;
  dots: ShowDot[];
  median: number | null;
  compareMedian: number | null;
  compareN: number;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function useShowRows(dayPart: DayPart | null): { rows: FilmRow[]; all: ShowDot[]; allCompare: ShowDot[] } {
  const { ctx, filters, compare } = useAdminData();
  const cur = useMemo(() => showDots(ctx, filters), [ctx, filters]);
  const prev = useMemo(() => (compare ? showDots(ctx, compare) : []), [ctx, compare]);
  return useMemo(() => {
    const keep = (s: ShowDot) => dayPart == null || s.dayPart === dayPart;
    const all = cur.filter(keep);
    const allCompare = prev.filter(keep);
    const keys = [...new Set(all.map((s) => s.movieKey))];
    const rows = keys.map((key) => {
      const dots = all.filter((s) => s.movieKey === key).sort((a, b) => a.sph - b.sph);
      const cd = allCompare.filter((s) => s.movieKey === key);
      return { key, label: key === "earlier" ? "Earlier titles" : movieShort(key), dots, median: median(dots.map((s) => s.sph)), compareMedian: median(cd.map((s) => s.sph)), compareN: cd.length };
    });
    rows.sort((a, b) => (a.key === "earlier" ? 1 : b.key === "earlier" ? -1 : (b.median ?? 0) - (a.median ?? 0)));
    return { rows, all, allCompare };
  }, [cur, prev, dayPart]);
}

/** Days in the slice, for "these N days" phrasing. */
export function rangeDays(f: Filters, today: number): number {
  return Math.max(1, Math.min(f.to, today) - f.from + 1);
}

