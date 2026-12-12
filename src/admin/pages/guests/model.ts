/* Guest-level views the accumulator does not carry (plan §4.5): star distribution, low-rating reasons,
   redemptions by reward, behavioural segments and first-order cohorts. One pass over the app orders in
   scope, with the same rules as metrics/aggregate.ts (screen, film and channel filters; today revealed
   up to now; cancelled orders out), so totals reconcile with the registry: Σ stars = rated orders,
   mean of stars = `rating`, Σ rewards = `reward_redemptions`, Σ active segments = `active_guests`. */
import { useMemo } from "react";
import { MIN_MS, weekStartOf } from "../../data/calendar";
import { BASE_PRODUCTS } from "../../data/entities";
import type { OrderFact } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";
import { filterKey, useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import type { Filters } from "../../metrics/types";

/* ---------------- shared pass ---------------- */

export type ReasonKey = "late" | "cold" | "wrong" | "missing" | "other" | "none";
export const REASONS: { key: ReasonKey; label: string }[] = [
  { key: "late", label: "Late" },
  { key: "cold", label: "Cold food" },
  { key: "wrong", label: "Wrong item" },
  { key: "missing", label: "Missing item" },
  { key: "other", label: "Other issue" },
  { key: "none", label: "No reason given" },
];

/** Stars 1..5 at index 0..4. */
export type StarCounts = [number, number, number, number, number];
const zeroStars = (): StarCounts => [0, 0, 0, 0, 0];

export interface GuestStat {
  orders: number;
  net: number;
  scheduled: number;
  seat: number;
  covers: number;
  units: number;
  days: Set<number>;
  last: number;
  orderIdx: number[];
}

export interface SliceScan {
  /** Ratings by film key (movieId or "earlier"), by week start, and in total. */
  starsByFilm: Map<string, StarCounts>;
  starsByWeek: Map<number, StarCounts>;
  starsByDay: Map<number, StarCounts>;
  stars: StarCounts;
  reasons: Record<ReasonKey, number>;
  rewards: Map<string, number>;
  /** In-range app guests (identity only exists on app orders). */
  guests: Map<number, GuestStat>;
  appNet: number;
  /** Days the slice actually covers. */
  from: number;
  to: number;
}

function daysOf(f: Filters, today: number): number[] {
  if (f.stackDays?.length) return [...f.stackDays];
  const out: number[] = [];
  for (let d = Math.max(0, f.from); d <= Math.min(today, f.to); d++) out.push(d);
  return out;
}

/** The per-day cut, as metrics/aggregate.ts applies it. */
function cutFor(ctx: MetricCtx, f: Filters, d: number): number {
  const ds = ctx.ds;
  const stacked = !!f.stackDays?.length;
  const cutMin = stacked ? (f.cutMin ?? Infinity) : d === f.to && f.cutMin != null ? f.cutMin : Infinity;
  const cutLive = d === ds.today ? ctx.nowMin : Infinity;
  const cut = Math.min(cutMin, cutLive);
  return cut === Infinity ? Infinity : ds.dayStart[d] + cut * MIN_MS;
}

/** Visit every app order in the slice that counts (placed by the cut, not cancelled by it). */
function eachAppOrder(ctx: MetricCtx, f: Filters, days: number[], visit: (o: OrderFact, oi: number, cutMs: number) => void) {
  const ds = ctx.ds;
  const screens = f.screens.length ? new Set(f.screens) : null;
  const movies = f.movies.length ? new Set(f.movies.map((m) => m ?? "earlier")) : null;
  const channels = f.channels.length ? new Set(f.channels) : null;
  for (const d of days) {
    const cutMs = cutFor(ctx, f, d);
    for (let oi = ds.index.ordersByDayStart[d]; oi < ds.index.ordersByDayStart[d + 1]; oi++) {
      const o = ds.orders[oi];
      if (o.placedAt > cutMs) break;
      if (o.channel === "walkup" || o.guestId == null) continue;
      if (channels && !channels.has(o.channel)) continue;
      const sh = ds.shows[o.showIdx];
      if (screens && !screens.has(sh.screen)) continue;
      if (movies && !movies.has(sh.movieId ?? "earlier")) continue;
      if (o.cancelledAt != null && o.cancelledAt <= cutMs) continue;
      visit(o, oi, cutMs);
    }
  }
}

function netOf(ctx: MetricCtx, o: OrderFact, oi: number): number {
  const live = ctx.live;
  return live && o.day === ctx.ds.today ? live.net[oi - live.orderFrom] : o.net;
}

function reasonOf(ctx: MetricCtx, o: OrderFact, done: number): ReasonKey {
  switch (o.issue) {
    case "late":
      return "late";
    case "cold":
      return "cold";
    case "wrong-item":
      return "wrong";
    case "missing-item":
      return "missing";
    case "other":
      return "other";
    default: {
      const missed = o.window === "interval" && done > ctx.intervalOf(o.showIdx).end;
      return o.late || missed ? "late" : "none";
    }
  }
}

export function scanSlice(ctx: MetricCtx, f: Filters): SliceScan {
  const ds = ctx.ds;
  const days = daysOf(f, ds.today);
  const out: SliceScan = {
    starsByFilm: new Map(),
    starsByWeek: new Map(),
    starsByDay: new Map(),
    stars: zeroStars(),
    reasons: { late: 0, cold: 0, wrong: 0, missing: 0, other: 0, none: 0 },
    rewards: new Map(),
    guests: new Map(),
    appNet: 0,
    from: days[0] ?? f.from,
    to: days[days.length - 1] ?? f.to,
  };
  eachAppOrder(ctx, f, days, (o, oi, cutMs) => {
    const net = netOf(ctx, o, oi);
    out.appNet += net;
    if (o.voucherRewardId) out.rewards.set(o.voucherRewardId, (out.rewards.get(o.voucherRewardId) ?? 0) + 1);
    let g = out.guests.get(o.guestId!);
    if (!g) {
      g = { orders: 0, net: 0, scheduled: 0, seat: 0, covers: 0, units: 0, days: new Set(), last: -1, orderIdx: [] };
      out.guests.set(o.guestId!, g);
    }
    g.orders++;
    g.net += net;
    if (o.scheduled) g.scheduled++;
    if (o.channel === "app-seat") g.seat++;
    g.covers += o.covers;
    for (let k = 0; k < o.lineCount; k++) g.units += ds.lines[o.lineStart + k].quantity;
    g.days.add(o.day);
    g.last = Math.max(g.last, o.day);
    g.orderIdx.push(oi);
    // Ratings count once the order is in the guest's hands (same rule as the `rating` metric).
    const done = o.doneAt != null && o.doneAt <= cutMs ? o.doneAt : null;
    if (done != null && o.rating > 0) {
      const s = o.rating - 1;
      out.stars[s]++;
      const fk = ds.shows[o.showIdx].movieId ?? "earlier";
      const wk = weekStartOf(ds.weekday, o.day);
      (out.starsByFilm.get(fk) ?? out.starsByFilm.set(fk, zeroStars()).get(fk)!)[s]++;
      (out.starsByWeek.get(wk) ?? out.starsByWeek.set(wk, zeroStars()).get(wk)!)[s]++;
      (out.starsByDay.get(o.day) ?? out.starsByDay.set(o.day, zeroStars()).get(o.day)!)[s]++;
      if (o.rating <= 2) out.reasons[reasonOf(ctx, o, done)]++;
    }
  });
  return out;
}

/* ---------------- segments ---------------- */

export type SegmentKey = "preorder" | "seat" | "family" | "solo" | "rest" | "lapsed";
export const SEGMENTS: { key: SegmentKey; label: string; rule: string }[] = [
  { key: "preorder", label: "Interval pre-orderers", rule: "Half or more of their orders scheduled for the interval" },
  { key: "seat", label: "Seat-delivery regulars", rule: "Two or more orders, three in four to the seat" },
  { key: "family", label: "Combo families", rule: "Orders feed three or more people on average" },
  { key: "solo", label: "Lone snackers", rule: "One person, two items or fewer per order" },
  { key: "rest", label: "Everyone else", rule: "Active guests matching none of the above" },
  { key: "lapsed", label: "Lapsed 30d+", rule: "Ordered in the 60 days before, nothing in the last 30" },
];

export function segmentOf(g: GuestStat): Exclude<SegmentKey, "lapsed"> {
  if (g.orders >= 2 && g.seat * 4 >= g.orders * 3) return "seat";
  if (g.scheduled > 0 && g.scheduled * 2 >= g.orders) return "preorder";
  if (g.covers >= g.orders * 3) return "family";
  if (g.covers <= g.orders && g.units <= g.orders * 2) return "solo";
  return "rest";
}

export interface SegmentRow {
  key: SegmentKey;
  label: string;
  rule: string;
  guests: number;
  /** Share of the period's active guests (null for lapsed: they are not active). */
  guestShare: number | null;
  aov: number | null;
  visits: number | null;
  /** Share of app net sales in the period (null for lapsed). */
  salesShare: number | null;
  /** Median days from the last order to the end of the range. */
  sinceLast: number | null;
  favourite: string | null;
  favouriteShare: number | null;
  net: number;
  orders: number;
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1];
}

function favouriteOf(ctx: MetricCtx, orderIdx: Iterable<number>): { name: string | null; share: number | null } {
  const ds = ctx.ds;
  const live = ctx.live;
  const units = new Map<number, number>();
  let total = 0;
  for (const oi of orderIdx) {
    const o = ds.orders[oi];
    const isLive = live != null && o.day === ds.today;
    for (let k = 0; k < o.lineCount; k++) {
      const li = o.lineStart + k;
      const p = isLive ? live!.lineProduct[li - live!.lineFrom] : ds.lines[li].productIdx;
      const q = isLive ? live!.lineQty[li - live!.lineFrom] : ds.lines[li].quantity;
      if (q <= 0) continue;
      units.set(p, (units.get(p) ?? 0) + q);
      total += q;
    }
  }
  let best = -1;
  let bestN = 0;
  for (const [p, n] of units) if (n > bestN) [best, bestN] = [p, n];
  if (best < 0) return { name: null, share: null };
  const prod = ctx.catalog[best]?.product ?? BASE_PRODUCTS[best];
  return { name: prod?.name ?? null, share: total ? bestN / total : null };
}

export function buildSegments(ctx: MetricCtx, f: Filters, scan: SliceScan): SegmentRow[] {
  const groups = new Map<SegmentKey, GuestStat[]>();
  for (const s of SEGMENTS) groups.set(s.key, []);
  for (const g of scan.guests.values()) groups.get(segmentOf(g))!.push(g);
  const end = scan.to;
  const active = scan.guests.size;

  // Lapsed: an order in the 60 days before the last 30, none in the last 30 (same filters).
  const lapsedFrom = Math.max(0, end - 89);
  const lapsedTo = end - 30;
  const lapsed = new Map<number, GuestStat>();
  const recent = new Set<number>();
  if (lapsedTo >= lapsedFrom) {
    const days: number[] = [];
    for (let d = lapsedFrom; d <= end; d++) days.push(d);
    eachAppOrder(ctx, { ...f, from: lapsedFrom, to: end, stackDays: undefined, cutMin: undefined }, days, (o, oi) => {
      if (o.day > lapsedTo) {
        recent.add(o.guestId!);
        return;
      }
      let g = lapsed.get(o.guestId!);
      if (!g) {
        g = { orders: 0, net: 0, scheduled: 0, seat: 0, covers: 0, units: 0, days: new Set(), last: -1, orderIdx: [] };
        lapsed.set(o.guestId!, g);
      }
      g.orders++;
      g.net += netOf(ctx, o, oi);
      g.days.add(o.day);
      g.last = Math.max(g.last, o.day);
      g.orderIdx.push(oi);
    });
    for (const id of recent) lapsed.delete(id);
  }
  groups.set("lapsed", [...lapsed.values()]);

  return SEGMENTS.map((s) => {
    const gs = groups.get(s.key)!;
    const orders = gs.reduce((a, g) => a + g.orders, 0);
    const net = gs.reduce((a, g) => a + g.net, 0);
    const fav = favouriteOf(ctx, (function* () {
      for (const g of gs) yield* g.orderIdx;
    })());
    const isLapsed = s.key === "lapsed";
    return {
      key: s.key,
      label: s.label,
      rule: s.rule,
      guests: gs.length,
      guestShare: isLapsed ? null : active ? gs.length / active : null,
      aov: orders ? net / orders : null,
      visits: gs.length ? gs.reduce((a, g) => a + g.days.size, 0) / gs.length : null,
      salesShare: isLapsed ? null : scan.appNet ? net / scan.appNet : null,
      sinceLast: median(gs.map((g) => end - g.last)),
      favourite: fav.name,
      favouriteShare: fav.share,
      net,
      orders,
    };
  });
}

/* ---------------- cohorts ---------------- */

export interface CohortGrid {
  rows: { key: string; label: string; size: number }[];
  cols: { key: string; label: string }[];
  cells: { row: string; col: string; value: number | null; note?: string }[];
  /** Guest-weighted mean return per weeks-since column. */
  colMeans: (number | null)[];
}

/** First history day treated as a clean cohort start: before it, "first order" mostly means "first seen". */
export const COHORT_FLOOR = 28;
const MAX_ROWS = 10;
const MIN_ROWS = 9;
const MAX_COLS = 8;

export function buildCohorts(ctx: MetricCtx, f: Filters): CohortGrid {
  const ds = ctx.ds;
  const end = Math.min(f.to, ds.today);
  const lastWeek = weekStartOf(ds.weekday, end);
  const floorWeek = weekStartOf(ds.weekday, COHORT_FLOOR) + (ds.weekday[COHORT_FLOOR] === 1 ? 0 : 7);
  // Cohorts: first-order weeks in the range, at least MIN_ROWS, at most MAX_ROWS, each with ≥ 1 week after it.
  const newest = lastWeek - 7;
  let oldest = Math.min(weekStartOf(ds.weekday, Math.max(0, f.from)), newest - (MIN_ROWS - 1) * 7);
  oldest = Math.max(oldest, newest - (MAX_ROWS - 1) * 7, floorWeek);
  const weeks: number[] = [];
  for (let w = oldest; w <= newest; w += 7) weeks.push(w);
  if (!weeks.length) return { rows: [], cols: [], cells: [], colMeans: [] };

  // Order days per guest (filters applied), from the oldest cohort through the range end.
  const days: number[] = [];
  for (let d = Math.max(0, oldest); d <= end; d++) days.push(d);
  const byGuest = new Map<number, Set<number>>();
  const firstPass = new Set<number>();
  const fd = ds.index.guestFirstDay;
  eachAppOrder(ctx, { ...f, from: oldest, to: end, stackDays: undefined, cutMin: undefined }, days, (o) => {
    const id = o.guestId!;
    if (o.day === fd[id]) firstPass.add(id);
    let s = byGuest.get(id);
    if (!s) byGuest.set(id, (s = new Set()));
    s.add(o.day);
  });

  const ncols = Math.min(MAX_COLS, weeks.length);
  const cols = Array.from({ length: ncols }, (_, i) => ({ key: String(i + 1), label: `Wk ${i + 1}` }));
  const members = new Map<number, number[]>(weeks.map((w) => [w, []]));
  for (const id of firstPass) {
    const w = weekStartOf(ds.weekday, fd[id]);
    members.get(w)?.push(id);
  }
  const cells: CohortGrid["cells"] = [];
  const sums = new Array(ncols).fill(0);
  const ns = new Array(ncols).fill(0);
  const rows = weeks.map((w) => {
    const ids = members.get(w)!;
    for (let k = 1; k <= ncols; k++) {
      const ws = w + 7 * k;
      if (ws > end || ids.length < 5) {
        cells.push({ row: String(w), col: String(k), value: null, note: ws > end ? "Not reached yet" : "Too few guests" });
        continue;
      }
      const we = Math.min(ws + 6, end);
      let back = 0;
      for (const id of ids) {
        const s = byGuest.get(id)!;
        for (let d = ws; d <= we; d++)
          if (s.has(d)) {
            back++;
            break;
          }
      }
      const v = back / ids.length;
      cells.push({ row: String(w), col: String(k), value: v, note: `${back} of ${ids.length} guests${we < ws + 6 ? `; week in progress (${we - ws + 1} of 7 days)` : ""}` });
      if (we === ws + 6) {
        sums[k - 1] += back;
        ns[k - 1] += ids.length;
      }
    }
    return { key: String(w), label: `w/c ${F.dateShort(ds.days[w])}`, size: ids.length };
  });
  return { rows, cols, cells, colMeans: sums.map((s, i) => (ns[i] ? s / ns[i] : null)) };
}

/* ---------------- hooks (memoised on the metric context and the slice) ---------------- */

const cache = new Map<string, unknown>();
function memo<T>(key: string, make: () => T): T {
  if (cache.has(key)) return cache.get(key) as T;
  const v = make();
  cache.set(key, v);
  if (cache.size > 24) cache.delete(cache.keys().next().value!);
  return v;
}

export function useSliceScan(compare = false): SliceScan | null {
  const { ctx, filters, compare: cf } = useAdminData();
  const f = compare ? cf : filters;
  return useMemo(() => (f ? memo(`scan|${ctx.key}|${filterKey(f)}`, () => scanSlice(ctx, f)) : null), [ctx, f]);
}

export function useSegments(): SegmentRow[] {
  const { ctx, filters } = useAdminData();
  const scan = useSliceScan();
  return useMemo(() => memo(`seg|${ctx.key}|${filterKey(filters)}`, () => buildSegments(ctx, filters, scan!)), [ctx, filters, scan]);
}

export function useCohorts(): CohortGrid {
  const { ctx, filters } = useAdminData();
  return useMemo(() => memo(`coh|${ctx.key}|${filterKey(filters)}`, () => buildCohorts(ctx, filters)), [ctx, filters]);
}
