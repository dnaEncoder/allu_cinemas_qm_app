/* Time-of-day CV profiles for the Footfall page, built from the same dataset rows the registry
   aggregates (ds.cv.zones, ds.cv.queue, ds.cv.flows) and with the same rules: days whose camera
   coverage is under the Settings floor are left out, and today stops at "now". The registry gives
   period totals; these give the 15-minute shape of an average day in the range, which the floor
   plan's scrubber, the queue chart and the flow diagram need. */
import { CELL_ZONE, FLOOR_COLS, FLOOR_ROWS, HOTSPOTS, ZONE_IDS } from "../../data/floorplan";
import type { Dataset, ZoneId } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";

/** Trading day 10:00 → 02:00 in 15-minute slots. */
export const SLOT_START_MIN = 600;
export const SLOT_MIN = 15;
export const SLOTS = 64;

export function slotLabelMin(slot: number): number {
  return SLOT_START_MIN + slot * SLOT_MIN;
}

/* ---------------- usable days ---------------- */

export interface DaySet {
  days: number[];
  excluded: number[];
}

export function usableDays(ctx: MetricCtx, from: number, to: number): DaySet {
  const ds = ctx.ds;
  const floor = ctx.settings.cvCoverageFloor;
  const health = new Map(ds.cv.health.map((h) => [h.day, h.coverage]));
  const days: number[] = [];
  const excluded: number[] = [];
  for (let d = Math.max(0, from); d <= Math.min(to, ds.today); d++) {
    const c = health.get(d);
    if (c != null && c < floor) excluded.push(d);
    else days.push(d);
  }
  return { days, excluded };
}

/* ---------------- zone slots ---------------- */

export interface ZoneSlots {
  /** Time-weighted mean people present per zone per slot, across the usable days. */
  occ: Record<ZoneId, Float64Array>;
  /** Highest bucket peak per zone per slot. */
  peak: Record<ZoneId, Float64Array>;
  /** Occupancy-weighted median dwell (seconds) per zone per slot. */
  dwell: Record<ZoneId, Float64Array>;
  /** Slots that have any reading (today's future slots do not). */
  hasData: boolean[];
  /** Last slot with a reading. */
  lastSlot: number;
  days: number[];
  excluded: number[];
}

const cache = new Map<string, unknown>();
function memo<T>(key: string, make: () => T): T {
  if (cache.has(key)) return cache.get(key) as T;
  const v = make();
  cache.set(key, v);
  if (cache.size > 24) cache.delete(cache.keys().next().value!);
  return v;
}

const rec = () => Object.fromEntries(ZONE_IDS.map((z) => [z, new Float64Array(SLOTS)])) as Record<ZoneId, Float64Array>;

export function zoneSlots(ctx: MetricCtx, from: number, to: number): ZoneSlots {
  const ds = ctx.ds;
  return memo(`zs|${ds.id}|${from}|${to}|${ctx.nowMin}|${ctx.settings.cvCoverageFloor}`, () => {
    const { days, excluded } = usableDays(ctx, from, to);
    const occSum = rec();
    const occW = rec();
    const peak = rec();
    const dwS = rec();
    const dwW = rec();
    for (const d of days) {
      const cut = d === ds.today ? ctx.nowMin : Infinity;
      for (let zi = ds.index.zonesByDayStart[d]; zi < ds.index.zonesByDayStart[d + 1]; zi++) {
        const z = ds.cv.zones[zi];
        if (z.t >= cut) break;
        const s = Math.floor((z.t - SLOT_START_MIN) / SLOT_MIN);
        if (s < 0 || s >= SLOTS) continue;
        occSum[z.zone][s] += z.occupancyMean * z.len;
        occW[z.zone][s] += z.len;
        if (z.occupancyPeak > peak[z.zone][s]) peak[z.zone][s] = z.occupancyPeak;
        if (z.occupancyMean > 0) {
          dwS[z.zone][s] += z.dwellMedianSec * z.occupancyMean * z.len;
          dwW[z.zone][s] += z.occupancyMean * z.len;
        }
      }
    }
    const occ = rec();
    const dwell = rec();
    const hasData = new Array(SLOTS).fill(false);
    let lastSlot = -1;
    for (const z of ZONE_IDS)
      for (let s = 0; s < SLOTS; s++) {
        if (occW[z][s] > 0) {
          occ[z][s] = occSum[z][s] / occW[z][s];
          hasData[s] = true;
          if (s > lastSlot) lastSlot = s;
        }
        dwell[z][s] = dwW[z][s] > 0 ? dwS[z][s] / dwW[z][s] : 0;
      }
    return { occ, peak, dwell, hasData, lastSlot, days, excluded };
  });
}

/* ---------------- heat ---------------- */

/** Each cell's share of its zone's person-seconds: hot spots (where people stand) over a thin floor.
    Same hot spots as the CV generator, with a lighter floor so standing spots read as light. */
const CELL_WEIGHT: Float64Array = (() => {
  const raw = new Float64Array(FLOOR_COLS * FLOOR_ROWS);
  const zoneSum = new Map<ZoneId, number>();
  for (let r = 0; r < FLOOR_ROWS; r++)
    for (let c = 0; c < FLOOR_COLS; c++) {
      const i = r * FLOOR_COLS + c;
      const z = CELL_ZONE[i];
      if (!z) continue;
      let w = 0.06;
      for (const [hx, hy, s] of HOTSPOTS[z] ?? []) {
        const dx = c + 0.5 - hx;
        const dy = r + 0.5 - hy;
        w += Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
      }
      raw[i] = w;
      zoneSum.set(z, (zoneSum.get(z) ?? 0) + w);
    }
  const out = new Float64Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    const z = CELL_ZONE[i];
    if (z) out[i] = raw[i] / zoneSum.get(z)!;
  }
  return out;
})();

/** Person-seconds per floor cell in a 15-minute slot of the average day, or summed over the day (slot null). */
export function heatCells(zs: ZoneSlots, slot: number | null): Float64Array {
  const out = new Float64Array(FLOOR_COLS * FLOOR_ROWS);
  for (let i = 0; i < out.length; i++) {
    const z = CELL_ZONE[i];
    if (!z) continue;
    let occ = 0;
    if (slot == null) for (let s = 0; s < SLOTS; s++) occ += zs.occ[z][s];
    else occ = zs.occ[z][slot];
    out[i] = occ * SLOT_MIN * 60 * CELL_WEIGHT[i];
  }
  return out;
}

/** Shared colour ceiling for the heat layer across every slot, so playback frames compare. The 99th
    percentile, not the max: one crowd spilling out of a show would otherwise dim every other frame. */
export function heatMaxForSlots(zs: ZoneSlots): number {
  const vals: number[] = [];
  for (let i = 0; i < CELL_WEIGHT.length; i++) {
    const z = CELL_ZONE[i];
    if (!z) continue;
    for (let s = 0; s < SLOTS; s++) {
      const v = zs.occ[z][s] * SLOT_MIN * 60 * CELL_WEIGHT[i];
      if (v > 0) vals.push(v);
    }
  }
  if (!vals.length) return 0;
  vals.sort((x, y) => x - y);
  return vals[Math.floor((vals.length - 1) * 0.99)];
}

/* ---------------- queue through the day ---------------- */

export interface QueueProfile {
  /** Bucket length in minutes (5 when every day in range has fine buckets, else 15). */
  len: number;
  /** Bucket start, minutes from midnight. */
  t: number[];
  mean: (number | null)[];
  p10: (number | null)[];
  p90: (number | null)[];
  peak: (number | null)[];
  abandonRate: (number | null)[];
  joined: number[];
  abandoned: number[];
  days: number[];
  excluded: number[];
}

export function queueProfile(ctx: MetricCtx, from: number, to: number): QueueProfile {
  const ds = ctx.ds;
  return memo(`qp|${ds.id}|${from}|${to}|${ctx.nowMin}|${ctx.settings.cvCoverageFloor}`, () => {
    const { days, excluded } = usableDays(ctx, from, to);
    // Fine (5-min) buckets exist for the last 7 days and today; mix → 15-min slots.
    let fine = true;
    for (const d of days) {
      const q0 = ds.index.queueByDayStart[d];
      if (q0 < ds.index.queueByDayStart[d + 1] && ds.cv.queue[q0].len !== 5) fine = false;
    }
    const len = fine ? 5 : 15;
    const n = (16 * 60) / len;
    const perDay: number[][] = Array.from({ length: n }, () => []);
    const peak: number[] = new Array(n).fill(-1);
    const joined = new Array(n).fill(0);
    const abandoned = new Array(n).fill(0);
    for (const d of days) {
      const cut = d === ds.today ? ctx.nowMin : Infinity;
      const sum = new Float64Array(n);
      const w = new Float64Array(n);
      for (let qi = ds.index.queueByDayStart[d]; qi < ds.index.queueByDayStart[d + 1]; qi++) {
        const q = ds.cv.queue[qi];
        if (q.t >= cut) break;
        const k = Math.floor((q.t - SLOT_START_MIN) / len);
        if (k < 0 || k >= n) continue;
        sum[k] += q.lenMean * q.len;
        w[k] += q.len;
        if (q.lenPeak > peak[k]) peak[k] = q.lenPeak;
        joined[k] += q.joined;
        abandoned[k] += q.abandoned;
      }
      for (let k = 0; k < n; k++) if (w[k] > 0) perDay[k].push(sum[k] / w[k]);
    }
    const q = (arr: number[], p: number) => {
      const s = [...arr].sort((a, b) => a - b);
      const i = (s.length - 1) * p;
      const lo = Math.floor(i);
      const hi = Math.ceil(i);
      return s[lo] + (s[hi] - s[lo]) * (i - lo);
    };
    const t: number[] = [];
    const mean: (number | null)[] = [];
    const p10: (number | null)[] = [];
    const p90: (number | null)[] = [];
    const pk: (number | null)[] = [];
    const ar: (number | null)[] = [];
    for (let k = 0; k < n; k++) {
      t.push(SLOT_START_MIN + k * len);
      const v = perDay[k];
      if (!v.length) {
        mean.push(null);
        p10.push(null);
        p90.push(null);
        pk.push(null);
        ar.push(null);
        continue;
      }
      mean.push(v.reduce((a, b) => a + b, 0) / v.length);
      p10.push(v.length >= 3 ? q(v, 0.1) : null);
      p90.push(v.length >= 3 ? q(v, 0.9) : null);
      pk.push(peak[k] >= 0 ? peak[k] : null);
      ar.push(joined[k] >= 20 ? abandoned[k] / joined[k] : null);
    }
    return { len, t, mean, p10, p90, peak: pk, abandonRate: ar, joined, abandoned, days, excluded };
  });
}

/* ---------------- flows ---------------- */

export type FlowKey = "ticket_check" | "concession_queue" | "lounge" | "washrooms" | "lobby" | "screen" | "exit";

export function flowTotals(ctx: MetricCtx, from: number, to: number): { from: FlowKey; to: FlowKey; value: number }[] {
  const ds = ctx.ds;
  return memo(`fl|${ds.id}|${from}|${to}|${ctx.settings.cvCoverageFloor}`, () => {
    const { days } = usableDays(ctx, from, to);
    const set = new Set(days);
    const m = new Map<string, number>();
    for (const f of ds.cv.flows) {
      if (!set.has(f.day)) continue;
      // Today's flows are a whole-day projection in the generator; leave today out unless it is the only day.
      if (f.day === ds.today && days.length > 1) continue;
      const k = `${f.from}>${f.to}`;
      m.set(k, (m.get(k) ?? 0) + f.count);
    }
    return [...m].map(([k, value]) => {
      const [a, b] = k.split(">") as [FlowKey, FlowKey];
      return { from: a, to: b, value };
    });
  });
}

/* ---------------- interval windows on an average day ---------------- */

/** Interval windows (minutes from midnight, incl. the 10-minute pre-order lead) from one day's schedule. */
export function intervalWindowsOf(ctx: MetricCtx, day: number): { from: number; to: number; screen: number }[] {
  const ds = ctx.ds;
  const out: { from: number; to: number; screen: number }[] = [];
  for (let i = ds.index.showsByDayStart[day]; i < ds.index.showsByDayStart[day + 1]; i++) {
    const sh = ds.shows[i];
    if (sh.cancelled) continue;
    const iv = ctx.intervalOf(i);
    out.push({ from: (iv.start - ds.dayStart[day]) / 60_000, to: (iv.end - ds.dayStart[day]) / 60_000, screen: sh.screen });
  }
  return out.sort((a, b) => a.from - b.from);
}

/** Merge overlapping windows (for shading). */
export function mergeWindows(w: { from: number; to: number }[]): { from: number; to: number; n: number }[] {
  const out: { from: number; to: number; n: number }[] = [];
  for (const x of [...w].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && x.from <= last.to) {
      last.to = Math.max(last.to, x.to);
      last.n++;
    } else out.push({ from: x.from, to: x.to, n: 1 });
  }
  return out;
}

export type { Dataset };
