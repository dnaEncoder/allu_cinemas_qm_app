/* Precomputed tables behind the cross-source composites (plan §3.11). Each is cached on the dataset
   (history-only inputs) or on the metric context key (inputs that move with edits or the clock). */
import { MIN_MS } from "../data/calendar";
import { BASE_PRODUCTS } from "../data/entities";
import type { Dataset } from "../data/types";
import type { MetricCtx } from "./context";

const dsCache = new WeakMap<Dataset, Map<string, unknown>>();
function onDs<T>(ds: Dataset, key: string, make: () => T): T {
  let m = dsCache.get(ds);
  if (!m) dsCache.set(ds, (m = new Map()));
  if (!m.has(key)) m.set(key, make());
  return m.get(key) as T;
}
let ctxKey = "";
let ctxStore = new Map<string, unknown>();
function onCtx<T>(ctx: MetricCtx, key: string, make: () => T): T {
  if (ctx.key !== ctxKey) {
    ctxKey = ctx.key;
    ctxStore = new Map();
  }
  if (!ctxStore.has(key)) ctxStore.set(key, make());
  return ctxStore.get(key) as T;
}

/** Trailing (28 completed days) strike rate and covers per order, venue-wide. */
export function trailingStrike(ds: Dataset): { strike: number; coversPerOrder: number } {
  return onDs(ds, "strike", () => {
    let covers = 0;
    let orders = 0;
    let admits = 0;
    const from = Math.max(0, ds.today - 28);
    for (let i = ds.index.ordersByDayStart[from]; i < ds.index.ordersByDayStart[ds.today]; i++) {
      const o = ds.orders[i];
      if (o.cancelledAt != null) continue;
      covers += o.covers;
      orders++;
    }
    for (let i = ds.index.showsByDayStart[from]; i < ds.index.showsByDayStart[ds.today]; i++) admits += ds.shows[i].admits;
    return { strike: admits ? covers / admits : 0.38, coversPerOrder: orders ? covers / orders : 2 };
  });
}

/** Net sales per show (live-adjusted, cut at now), for SPH comparisons. */
export function showNet(ctx: MetricCtx): Float64Array {
  return onCtx(ctx, "showNet", () => {
    const ds = ctx.ds;
    const out = new Float64Array(ds.shows.length);
    const now = ctx.now;
    for (let i = 0; i < ds.orders.length; i++) {
      const o = ds.orders[i];
      if (o.day === ds.today && o.placedAt > now) continue;
      if (o.cancelledAt != null && (o.day < ds.today || o.cancelledAt <= now)) continue;
      const live = ctx.live && o.day === ds.today ? ctx.live.net[i - ctx.live.orderFrom] : o.net;
      out[o.showIdx] += live;
    }
    return out;
  });
}

/** Best SPH per film class × day-part over the trailing 28 days (shows with ≥ 40 admits). */
export function bestSph(ctx: MetricCtx): Map<string, number> {
  return onCtx(ctx, "bestSph", () => {
    const ds = ctx.ds;
    const net = showNet(ctx);
    const best = new Map<string, number[]>();
    const from = Math.max(0, ds.today - 28);
    for (let i = ds.index.showsByDayStart[from]; i < ds.index.showsByDayStart[ds.today]; i++) {
      const sh = ds.shows[i];
      if (sh.cancelled || sh.admits < 40) continue;
      const k = `${sh.filmClass}|${sh.dayPart}`;
      const arr = best.get(k) ?? [];
      arr.push(net[i] / sh.admits);
      best.set(k, arr);
    }
    // "Best" = the 90th percentile, so one freak show does not set an unreachable bar.
    const out = new Map<string, number>();
    for (const [k, arr] of best) {
      arr.sort((a, b) => a - b);
      out.set(k, arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.9))]);
    }
    return out;
  });
}

/** Typical net sales per trading minute for each product × weekday × hour (10..25). */
export function itemRate(ds: Dataset): Float64Array {
  return onDs(ds, "itemRate", () => {
    const P = BASE_PRODUCTS.length;
    const out = new Float64Array(P * 7 * 16);
    const dayCount = new Float64Array(7);
    for (let d = 0; d < ds.today; d++) dayCount[ds.weekday[d]]++;
    for (let i = 0; i < ds.index.ordersByDayStart[ds.today]; i++) {
      const o = ds.orders[i];
      if (o.cancelledAt != null) continue;
      const h = Math.floor((o.placedAt - ds.dayStart[o.day]) / 3_600_000);
      if (h < 10 || h > 25) continue;
      const ratio = o.gross > 0 ? o.net / o.gross : 0;
      for (let k = 0; k < o.lineCount; k++) {
        const l = ds.lines[o.lineStart + k];
        out[(l.productIdx * 7 + ds.weekday[o.day]) * 16 + (h - 10)] += l.unitPricePaid * l.quantity * ratio;
      }
    }
    for (let p = 0; p < P; p++) for (let w = 0; w < 7; w++) for (let h = 0; h < 16; h++) out[(p * 7 + w) * 16 + h] /= Math.max(1, dayCount[w]) * 60;
    return out;
  });
}
export function itemRateAt(ds: Dataset, productIdx: number, weekday: number, hour: number): number {
  if (productIdx >= BASE_PRODUCTS.length || hour < 10 || hour > 25) return 0;
  return itemRate(ds)[(productIdx * 7 + weekday) * 16 + (hour - 10)];
}

/** Expected orders per 5-minute slot (10:00 → 02:00, 192 slots) for a day, from BO admits × trailing
    strike, spread over each show's pre-show (32%), interval (56%) and after-interval (12%) windows.
    Honours interval overrides. */
export const SLOT_COUNT = 192;
export function expectedSlots(ctx: MetricCtx, day: number): Float64Array {
  return onCtx(ctx, `exp:${day}`, () => {
    const ds = ctx.ds;
    const { strike, coversPerOrder } = trailingStrike(ds);
    const out = new Float64Array(SLOT_COUNT);
    const base = ds.dayStart[day] + 600 * MIN_MS;
    const put = (from: number, to: number, n: number) => {
      const span = Math.max(MIN_MS, to - from);
      for (let t = from; t < to; t += 5 * MIN_MS) {
        const k = Math.floor((t - base) / (5 * MIN_MS));
        if (k >= 0 && k < SLOT_COUNT) out[k] += (n * Math.min(5 * MIN_MS, to - t)) / span;
      }
    };
    for (let i = ds.index.showsByDayStart[day]; i < ds.index.showsByDayStart[day + 1]; i++) {
      const sh = ds.shows[i];
      if (sh.cancelled) continue;
      const orders = (sh.admits * strike) / coversPerOrder;
      const iv = ctx.intervalOf(i);
      put(sh.startAt - 30 * MIN_MS, sh.startAt, orders * 0.32);
      put(iv.start - 10 * MIN_MS, iv.end, orders * 0.56);
      put(iv.end, iv.end + 30 * MIN_MS, orders * 0.12);
    }
    return out;
  });
}

/** Interval collision load (plan §3.11): for each 5-minute slot of a day, Σ over shows in their interval
    window of admits × trailing strike ÷ covers per order, against counter capacity. */
export interface CollisionSlot {
  t: number;
  expected: number;
  capacity: number;
  shows: number[];
}
export function collisionLoad(ctx: MetricCtx, day: number): CollisionSlot[] {
  return onCtx(ctx, `coll:${day}`, () => {
    const ds = ctx.ds;
    const { strike, coversPerOrder } = trailingStrike(ds);
    const slots: CollisionSlot[] = [];
    const base = ds.dayStart[day];
    const cap = ctx.settings.costing.counterCapacityPerStaff;
    for (let m = 600; m < 1560; m += 5) {
      const t = base + m * MIN_MS;
      const st = ctx.staffAt(day, Math.floor(m / 60));
      slots.push({ t, expected: 0, capacity: st.counter * cap + st.runners * cap * 0.5, shows: [] });
    }
    for (let i = ds.index.showsByDayStart[day]; i < ds.index.showsByDayStart[day + 1]; i++) {
      const sh = ds.shows[i];
      if (sh.cancelled) continue;
      const iv = ctx.intervalOf(i);
      const winFrom = iv.start - 10 * MIN_MS;
      const n = Math.max(1, Math.round((iv.end - winFrom) / (5 * MIN_MS)));
      const per = ((sh.admits * strike) / coversPerOrder) * 0.56 / n;
      for (let t = winFrom; t < iv.end; t += 5 * MIN_MS) {
        const k = Math.floor((t - base) / (5 * MIN_MS)) - 120;
        if (k < 0 || k >= slots.length) continue;
        slots[k].expected += per;
        slots[k].shows.push(i);
      }
    }
    return slots;
  });
}

/** Peak CV queue length inside each show's interval window (10 min before start → end). */
export function intervalQueuePeak(ctx: MetricCtx, showIdx: number): number | null {
  const ds = ctx.ds;
  const sh = ds.shows[showIdx];
  const iv = ctx.intervalOf(showIdx);
  const d = sh.day;
  let peak = -1;
  const from = (iv.start - 10 * MIN_MS - ds.dayStart[d]) / MIN_MS;
  const to = (iv.end - ds.dayStart[d]) / MIN_MS;
  for (let qi = ds.index.queueByDayStart[d]; qi < ds.index.queueByDayStart[d + 1]; qi++) {
    const q = ds.cv.queue[qi];
    if (q.t + q.len <= from) continue;
    if (q.t >= to) break;
    if (q.lenPeak > peak) peak = q.lenPeak;
  }
  return peak < 0 ? null : peak;
}

/** Median CV queue wait (ms) inside a show's interval window, weighted by parties served. */
export function intervalQueueWait(ctx: MetricCtx, showIdx: number): number {
  const ds = ctx.ds;
  const cache = onCtx(ctx, "ivWait", () => new Float64Array(ds.shows.length).fill(-1));
  if (cache[showIdx] >= 0) return cache[showIdx];
  const sh = ds.shows[showIdx];
  const iv = ctx.intervalOf(showIdx);
  const d = sh.day;
  const from = (iv.start - 10 * MIN_MS - ds.dayStart[d]) / MIN_MS;
  const to = (iv.end - ds.dayStart[d]) / MIN_MS;
  let w = 0;
  let n = 0;
  for (let qi = ds.index.queueByDayStart[d]; qi < ds.index.queueByDayStart[d + 1]; qi++) {
    const q = ds.cv.queue[qi];
    if (q.t + q.len <= from) continue;
    if (q.t >= to) break;
    w += q.waitMedianSec * q.reachedCounter;
    n += q.reachedCounter;
  }
  return (cache[showIdx] = n ? (w / n) * 1000 : 0);
}

/** p90 CV queue wait (ms) inside a show's interval window: the parties-served-weighted mean of the
    5-minute buckets' p90s (a close stand-in for the pooled p90 at these bucket sizes). Null without CV. */
export function intervalQueueWaitP90(ctx: MetricCtx, showIdx: number): number | null {
  const ds = ctx.ds;
  const sh = ds.shows[showIdx];
  const iv = ctx.intervalOf(showIdx);
  const d = sh.day;
  const from = (iv.start - 10 * MIN_MS - ds.dayStart[d]) / MIN_MS;
  const to = (iv.end - ds.dayStart[d]) / MIN_MS;
  let w = 0;
  let n = 0;
  for (let qi = ds.index.queueByDayStart[d]; qi < ds.index.queueByDayStart[d + 1]; qi++) {
    const q = ds.cv.queue[qi];
    if (q.t + q.len <= from) continue;
    if (q.t >= to) break;
    w += q.waitP90Sec * q.reachedCounter;
    n += q.reachedCounter;
  }
  return n ? (w / n) * 1000 : null;
}

/** Per-guest totals across the whole window (LTV, first-order lateness). */
export interface GuestTable {
  net: Float64Array;
  firstLate: Int8Array; // -1 = no first order, 0 = on time, 1 = late or missed
  firstDay: Int16Array;
}
export function guestTable(ds: Dataset): GuestTable {
  return onDs(ds, "guests", () => {
    const n = ds.guests.length;
    const net = new Float64Array(n);
    const firstLate = new Int8Array(n).fill(-1);
    for (let i = 0; i < ds.orders.length; i++) {
      const o = ds.orders[i];
      if (o.guestId == null || o.cancelledAt != null) continue;
      net[o.guestId] += o.net;
      if (firstLate[o.guestId] < 0 && o.doneAt != null) {
        const sh = ds.shows[o.showIdx];
        const missed = o.window === "interval" && o.doneAt > sh.intervalEndAt;
        firstLate[o.guestId] = o.late || missed ? 1 : 0;
      }
    }
    return { net, firstLate, firstDay: ds.index.guestFirstDay };
  });
}

/** Repeat within N days of a first order, for guests whose first order was late vs on time. */
export function waitToReorder(ds: Dataset, fromDay: number, toDay: number, withinDays = 30): { late: number; onTime: number; nLate: number; nOnTime: number } | null {
  const g = guestTable(ds);
  let late = 0;
  let nLate = 0;
  let ok = 0;
  let nOk = 0;
  for (let id = 0; id < g.firstDay.length; id++) {
    const fd = g.firstDay[id];
    if (fd < fromDay || fd > toDay || fd > ds.today - 7 || g.firstLate[id] < 0) continue;
    const days = ds.index.guestOrderDays.get(id)!;
    const back = days.some((d) => d > fd && d <= fd + withinDays);
    if (g.firstLate[id] === 1) {
      nLate++;
      if (back) late++;
    } else {
      nOk++;
      if (back) ok++;
    }
  }
  if (nLate < 10 || nOk < 10) return null;
  return { late: late / nLate, onTime: ok / nOk, nLate, nOnTime: nOk };
}

