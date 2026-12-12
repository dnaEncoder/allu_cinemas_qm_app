/* Show Timings model (plan §4.10): effective show times under overrides, lock and edit rules,
   per-show expected orders, the interval-collision load (with a what-if layer for previews and
   suggestions), and the generated takeaways. Pure functions over MetricCtx; no React.

   The load comes from metrics/derived.ts `collisionLoad` (the same table the Alerts page reads).
   Previews and suggestions never rebuild a context: they take that table and move one show's
   interval-window contribution, with the same constants derived.ts uses (56% of a show's expected
   orders spread evenly over the window from 10 min before the interval to its end). */
import { MIN_MS } from "../../data/calendar";
import { RELEASE_LEAD_MIN, DOORS_LEAD_MIN, INTERVAL_WINDOW_LEAD_MIN, movieShort, screenName } from "../../data/entities";
import type { ShowFact, ShowOverride } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";
import { collisionLoad, trailingStrike, type CollisionSlot } from "../../metrics/derived";
import * as F from "../../metrics/format";

export const SLOT_MS = 5 * MIN_MS;
/** Share of a show's expected orders that land in its interval window (derived.ts). */
const INTERVAL_SHARE = 0.56;
/** Interval lengths the projection booth supports. */
export const LENGTHS = [10, 15, 20] as const;
/** How far a local override may move the interval from the box-office position. */
export const MAX_DRIFT_MIN = 30;

/** The trading day on the time axis: 10:00 → 02:00 (collisionLoad's slots). */
export function dayDomain(ctx: MetricCtx, day: number): [number, number] {
  const d0 = ctx.ds.dayStart[day];
  return [d0 + 600 * MIN_MS, d0 + 1560 * MIN_MS];
}

/* ------------------------------------------------------------------ */
/* Effective times                                                     */
/* ------------------------------------------------------------------ */

export interface ShowTimes {
  idx: number;
  sh: ShowFact;
  doors: number;
  start: number;
  ivStart: number;
  ivEnd: number;
  end: number;
  /** Pre-order release (counter RELEASE_LEAD_MS before the interval). */
  release: number;
  shiftMin: number;
  offsetMin: number;
  lenMin: number;
  /** Box-office (as scheduled) values. */
  bo: { start: number; ivStart: number; ivEnd: number; end: number; offsetMin: number; lenMin: number };
  /** The override in force (null when none, or when it no longer applies). */
  ov: ShowOverride | null;
  locked: boolean;
}

/** An override only applies to today's shows that have not started (metrics/context.ts intervalOf). */
export function isLocked(ctx: MetricCtx, idx: number): boolean {
  const sh = ctx.ds.shows[idx];
  return sh.cancelled || sh.day < ctx.ds.today || sh.startAt <= ctx.now;
}

export function boOf(sh: ShowFact) {
  const offsetMin = Math.round((sh.intervalStartAt - sh.startAt) / MIN_MS);
  const lenMin = Math.round((sh.intervalEndAt - sh.intervalStartAt) / MIN_MS);
  return { start: sh.startAt, ivStart: sh.intervalStartAt, ivEnd: sh.intervalEndAt, end: sh.endAt, offsetMin, lenMin };
}

/** Times for a show under its current override, or under `what` (a hypothetical override). */
export function timesOf(ctx: MetricCtx, idx: number, what?: ShowOverride | null): ShowTimes {
  const sh = ctx.ds.shows[idx];
  const bo = boOf(sh);
  const locked = isLocked(ctx, idx);
  const stored = ctx.showOverrides[sh.id] ?? null;
  const ov = locked ? null : what !== undefined ? what : stored;
  const shiftMin = ov?.startShiftMin ?? 0;
  const offsetMin = ov?.intervalOffsetMin ?? bo.offsetMin;
  const lenMin = ov?.intervalLenMin ?? bo.lenMin;
  const start = sh.startAt + shiftMin * MIN_MS;
  const ivStart = start + offsetMin * MIN_MS;
  const ivEnd = ivStart + lenMin * MIN_MS;
  const end = sh.endAt + shiftMin * MIN_MS + (lenMin - bo.lenMin) * MIN_MS;
  return {
    idx,
    sh,
    doors: start - DOORS_LEAD_MIN * MIN_MS,
    start,
    ivStart,
    ivEnd,
    end,
    release: ivStart - RELEASE_LEAD_MIN * MIN_MS,
    shiftMin,
    offsetMin,
    lenMin,
    bo,
    ov: locked ? null : stored,
    locked,
  };
}

export function dayShows(ctx: MetricCtx, day: number): number[] {
  const out: number[] = [];
  for (let i = ctx.ds.index.showsByDayStart[day]; i < ctx.ds.index.showsByDayStart[day + 1]; i++) out.push(i);
  return out;
}

export type ShowStatus = "scheduled" | "doors" | "running" | "interval" | "ended" | "cancelled";

export function statusOf(t: ShowTimes, now: number, isToday: boolean): ShowStatus {
  if (t.sh.cancelled) return "cancelled";
  if (!isToday) return "ended";
  if (now < t.doors) return "scheduled";
  if (now < t.start) return "doors";
  if (now < t.ivStart) return "running";
  if (now < t.ivEnd) return "interval";
  if (now < t.end) return "running";
  return "ended";
}

export const STATUS_WORD: Record<ShowStatus, string> = {
  scheduled: "Scheduled",
  doors: "Doors open",
  running: "Running",
  interval: "Interval",
  ended: "Ended",
  cancelled: "Cancelled",
};

export function showLabel(sh: ShowFact, start = sh.startAt): string {
  return `${movieShort(sh.movieId)} ${F.clock(start)}`;
}

/* ------------------------------------------------------------------ */
/* Edit rules                                                          */
/* ------------------------------------------------------------------ */

export interface EditBounds {
  minOffset: number;
  maxOffset: number;
  /** Why the start can't go earlier / later (shown beside the stepper). */
  minReason: string;
  maxReason: string;
}

const round5 = (m: number) => Math.round(m / 5) * 5;

/** Interval offsets a manager may set: within ±30 min of the box-office split, between 35% and
 *  70% of the film, and never so early that the counter's pre-order release has already passed. */
export function editBounds(ctx: MetricCtx, idx: number, shiftMin: number): EditBounds {
  const sh = ctx.ds.shows[idx];
  const bo = boOf(sh);
  const runtime = (sh.endAt - sh.startAt) / MIN_MS - bo.lenMin;
  const filmLo = round5(runtime * 0.35);
  const filmHi = round5(runtime * 0.7);
  let minOffset = Math.max(bo.offsetMin - MAX_DRIFT_MIN, filmLo);
  let minReason = minOffset === filmLo ? "No earlier than 35% into the film" : `No more than ${MAX_DRIFT_MIN} min before the box-office split`;
  const maxOffset = Math.min(bo.offsetMin + MAX_DRIFT_MIN, filmHi);
  const maxReason = maxOffset === filmHi ? "No later than 70% into the film" : `No more than ${MAX_DRIFT_MIN} min after the box-office split`;
  // Release lead: the counter releases interval pre-orders 10 min before; that moment must be ahead.
  const start = sh.startAt + shiftMin * MIN_MS;
  const leadMin = Math.ceil((ctx.now + (RELEASE_LEAD_MIN + 1) * MIN_MS - start) / (5 * MIN_MS)) * 5;
  if (sh.day === ctx.ds.today && leadMin > minOffset) {
    minOffset = leadMin;
    minReason = `Pre-orders release ${RELEASE_LEAD_MIN} min before the interval, so it can't start sooner`;
  }
  return { minOffset, maxOffset, minReason, maxReason };
}

/* ------------------------------------------------------------------ */
/* Load                                                                */
/* ------------------------------------------------------------------ */

/** Expected concession orders for a whole show: admits × trailing strike ÷ covers per order. */
export function expectedOrders(ctx: MetricCtx, idx: number): number {
  const sh = ctx.ds.shows[idx];
  if (sh.cancelled) return 0;
  const { strike, coversPerOrder } = trailingStrike(ctx.ds);
  return (sh.admits * strike) / coversPerOrder;
}

export interface LoadSlot extends CollisionSlot {
  ratio: number;
}

function withRatio(slots: CollisionSlot[]): LoadSlot[] {
  return slots.map((s) => ({ ...s, ratio: s.capacity > 0 ? s.expected / s.capacity : 0 }));
}

/** The day's load as the rest of the admin sees it. */
export function baseLoad(ctx: MetricCtx, day: number): LoadSlot[] {
  return withRatio(collisionLoad(ctx, day));
}

function addWindow(ctx: MetricCtx, slots: LoadSlot[], day: number, idx: number, ivStart: number, ivEnd: number, sign: 1 | -1) {
  const sh = ctx.ds.shows[idx];
  if (sh.cancelled) return;
  const { strike, coversPerOrder } = trailingStrike(ctx.ds);
  const base = ctx.ds.dayStart[day];
  const winFrom = ivStart - INTERVAL_WINDOW_LEAD_MIN * MIN_MS;
  const n = Math.max(1, Math.round((ivEnd - winFrom) / SLOT_MS));
  const per = (((sh.admits * strike) / coversPerOrder) * INTERVAL_SHARE) / n;
  for (let t = winFrom; t < ivEnd; t += SLOT_MS) {
    const k = Math.floor((t - base) / SLOT_MS) - 120;
    if (k < 0 || k >= slots.length) continue;
    const s = slots[k];
    s.expected = Math.max(0, s.expected + sign * per);
    if (sign > 0) {
      if (!s.shows.includes(idx)) s.shows = [...s.shows, idx];
    } else s.shows = s.shows.filter((x) => x !== idx);
    s.ratio = s.capacity > 0 ? s.expected / s.capacity : 0;
  }
}

/** The day's load with some shows under hypothetical overrides. */
export function loadWith(ctx: MetricCtx, day: number, base: LoadSlot[], changes: { idx: number; ov: ShowOverride | null }[]): LoadSlot[] {
  if (!changes.length) return base;
  const slots = base.map((s) => ({ ...s }));
  for (const c of changes) {
    if (isLocked(ctx, c.idx)) continue;
    const cur = timesOf(ctx, c.idx);
    const next = timesOf(ctx, c.idx, c.ov);
    addWindow(ctx, slots, day, c.idx, cur.ivStart, cur.ivEnd, -1);
    addWindow(ctx, slots, day, c.idx, next.ivStart, next.ivEnd, 1);
  }
  return slots;
}

/** Slots that count for "ahead" figures: all of a past day, only the future of today. */
export function aheadSlots(ctx: MetricCtx, day: number, slots: LoadSlot[]): LoadSlot[] {
  return day === ctx.ds.today ? slots.filter((s) => s.t + SLOT_MS > ctx.now) : slots;
}

export function peakOf(slots: LoadSlot[]): LoadSlot | null {
  let p: LoadSlot | null = null;
  for (const s of slots) if (s.expected > 0 && (!p || s.ratio > p.ratio)) p = s;
  return p;
}

/** Contiguous runs of slots above the alert threshold (the Alerts page's collision rule). */
export function overRuns(slots: LoadSlot[], threshold: number): { from: number; to: number; peak: LoadSlot }[] {
  const out: { from: number; to: number; peak: LoadSlot }[] = [];
  let i = 0;
  while (i < slots.length) {
    if (slots[i].ratio <= threshold) {
      i++;
      continue;
    }
    let j = i;
    let peak = slots[i];
    while (j < slots.length && slots[j].ratio > threshold) {
      if (slots[j].ratio > peak.ratio) peak = slots[j];
      j++;
    }
    out.push({ from: i, to: j - 1, peak });
    i = j;
  }
  return out;
}

/** Interval windows (the actual intervals, not the order window) that overlap each other. */
export function overlappingIntervals(times: ShowTimes[]): [ShowTimes, ShowTimes][] {
  const live = times.filter((t) => !t.sh.cancelled).sort((a, b) => a.ivStart - b.ivStart);
  const out: [ShowTimes, ShowTimes][] = [];
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length && live[j].ivStart < live[i].ivEnd; j++) out.push([live[i], live[j]]);
  return out;
}

/* ------------------------------------------------------------------ */
/* Suggestion                                                          */
/* ------------------------------------------------------------------ */

export interface Suggestion {
  idx: number;
  deltaMin: number;
  ov: ShowOverride;
  before: number;
  after: number;
  /** "Moving Garfield's interval 10 min later drops the peak to 84%" */
  text: string;
}

/** Around slot k: try moving each unlocked overlapping show's interval by ±5…15 min; keep the move
 *  that lowers the local peak most (ties: the smaller move). Null when nothing helps. */
export function suggestFor(ctx: MetricCtx, day: number, base: LoadSlot[], k: number): Suggestion | null {
  const s = base[k];
  if (!s || s.shows.length < 2) return null;
  const lo = Math.max(0, k - 8);
  const hi = Math.min(base.length - 1, k + 8);
  const localPeak = (slots: LoadSlot[]) => {
    let m = 0;
    for (let i = lo; i <= hi; i++) m = Math.max(m, slots[i].ratio);
    return m;
  };
  const before = localPeak(base);
  let best: Suggestion | null = null;
  for (const idx of s.shows) {
    if (isLocked(ctx, idx)) continue;
    const cur = timesOf(ctx, idx);
    const b = editBounds(ctx, idx, cur.shiftMin);
    for (const d of [5, -5, 10, -10, 15, -15]) {
      const offset = cur.offsetMin + d;
      if (offset < b.minOffset || offset > b.maxOffset) continue;
      const ov: ShowOverride = { ...(cur.ov ?? {}), intervalOffsetMin: offset, intervalLenMin: cur.lenMin, source: "override" };
      const after = localPeak(loadWith(ctx, day, base, [{ idx, ov }]));
      if (after < before - 0.005 && (!best || after < best.after - 0.0005)) {
        const name = movieShort(ctx.ds.shows[idx].movieId);
        best = {
          idx,
          deltaMin: d,
          ov,
          before,
          after,
          text: `Moving ${name}'s interval ${Math.abs(d)} min ${d > 0 ? "later" : "earlier"} drops the peak to ${F.pct(after, 0)}`,
        };
      }
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Takeaways                                                           */
/* ------------------------------------------------------------------ */

export function timelineTakeaway(ctx: MetricCtx, day: number, times: ShowTimes[]): string {
  const live = times.filter((t) => !t.sh.cancelled);
  if (!live.length) return "No shows on the schedule for this day";
  const pairs = overlappingIntervals(live);
  const screens = new Set(live.map((t) => t.sh.screen)).size;
  const head = `${live.length} shows on ${screens} screens`;
  const isToday = day === ctx.ds.today;
  if (isToday) {
    const next = live.filter((t) => t.ivStart > ctx.now).sort((a, b) => a.ivStart - b.ivStart)[0];
    const clash = pairs.find(([a, b]) => Math.max(a.ivEnd, b.ivEnd) > ctx.now);
    if (clash) return `${head}; ${showLabel(clash[0].sh, clash[0].start)} and ${showLabel(clash[1].sh, clash[1].start)} share the interval at ${F.clock(clash[1].ivStart)}`;
    if (next) return `${head}; next interval ${movieShort(next.sh.movieId)} at ${F.clock(next.ivStart)}, in ${F.minutesLabel((next.ivStart - ctx.now) / MIN_MS)}`;
    return `${head}; every interval tonight has played`;
  }
  if (pairs.length) return `${head}; ${pairs.length === 1 ? "one pair of intervals" : `${pairs.length} pairs of intervals`} overlapped, first at ${F.clock(pairs[0][1].ivStart)}`;
  return `${head}; no two intervals overlapped`;
}

export function loadTakeaway(ctx: MetricCtx, day: number, slots: LoadSlot[], threshold: number, actualPeak?: { t: number; v: number } | null): string {
  const ahead = aheadSlots(ctx, day, slots);
  const peak = peakOf(ahead);
  const isToday = day === ctx.ds.today;
  if (!peak) return isToday ? "No interval load left tonight" : "No interval load on this day";
  const runs = overRuns(ahead, threshold);
  const when = `${F.clock(peak.t)}`;
  if (runs.length) {
    const n = runs.reduce((a, r) => a + r.to - r.from + 1, 0);
    return `${n} five-minute ${n === 1 ? "slot" : "slots"} ${isToday ? "ahead " : ""}over capacity, peaking at ${F.pct(runs[0].peak.ratio, 0)} at ${F.clock(runs[0].peak.t)}`;
  }
  const head = `${isToday ? "Peak ahead" : "Expected peak"} ${F.dec1(peak.expected)} orders per 5 min at ${when}, ${F.pct(peak.ratio, 0)} of counter capacity`;
  if (actualPeak && !isToday) return `${head}; the actual peak was ${F.count(actualPeak.v)} at ${F.clock(actualPeak.t)}`;
  return head;
}

export function screenLabel(n: number): string {
  return screenName(n);
}

/** The load around one show's interval (70 min before the earlier window → 40 min after the later
 *  end), now and under a previewed override, plus the peak in the show's own window. */
export function intervalWindow(ctx: MetricCtx, idx: number, preview: ShowOverride | null) {
  const day = ctx.ds.shows[idx].day;
  const t = timesOf(ctx, idx);
  const pt = preview ? timesOf(ctx, idx, preview) : t;
  const base = baseLoad(ctx, day);
  const after = preview ? loadWith(ctx, day, base, [{ idx, ov: preview }]) : null;
  const k0 = Math.max(0, Math.floor((Math.min(t.ivStart, pt.ivStart) - 70 * MIN_MS - base[0].t) / SLOT_MS));
  const k1 = Math.min(base.length - 1, Math.ceil((Math.max(t.ivEnd, pt.ivEnd) + 40 * MIN_MS - base[0].t) / SLOT_MS));
  const slots = base.slice(k0, k1 + 1);
  const previewSlots = after ? after.slice(k0, k1 + 1) : null;
  const own = (previewSlots ?? slots).filter((s) => s.shows.includes(idx));
  const peak = peakOf(own);
  const others = peak ? peak.shows.filter((x) => x !== idx) : [];
  return { k0, k1, slots, previewSlots, peak, others, domain: [slots[0].t, slots[slots.length - 1].t + SLOT_MS] as [number, number] };
}
