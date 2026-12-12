/* Stream A shared: today's live slice (plan §2.5, §4.1 Tonight band). Everything reads the same
   dataset, store revision and clock as the reports, revealed up to "now":
   - today's metrics against "the usual" (average of the last 4 same weekdays, cut at the same minute);
   - open orders right now and how many are late by the counter's own urgency rules;
   - the CV queue now against the usual queue at this time on this weekday;
   - every interval today with its state (served %, live, next, later). */
import { useMemo } from "react";
import { MIN_MS } from "../../../data/calendar";
import { movieShort, screenName } from "../../../data/entities";
import type { OrderFact } from "../../../data/types";
import { trailingStrike } from "../../../metrics/derived";
import { agg, computeMetrics, useAdminData, type AdminData } from "../../../metrics/hooks";
import { compareFilters, compareLabel } from "../../../metrics/compare";
import type { MetricCtx } from "../../../metrics/context";
import type { Filters, MetricValue } from "../../../metrics/types";

export const OPEN_MIN = 600; // 10:00
export const CLOSE_MIN = 26 * 60; // 02:00 next day

/** Counter urgency (src/counter/selectors.ts): new > 3 min, preparing > 1.5 × target,
    seat ready > 4 min without a runner, pickup ready > 8 min uncollected, out > 7 min. */
export function isLateAt(o: OrderFact, now: number): boolean {
  const start = o.releasedAt ?? o.placedAt;
  if (o.acceptedAt == null || o.acceptedAt > now) return now - start > 3 * MIN_MS;
  if (o.readyAt == null || o.readyAt > now) return (now - o.acceptedAt) / Math.max(MIN_MS, o.prepTargetMs) > 1.5;
  if (o.channel === "app-seat") {
    if (o.outAt == null || o.outAt > now) return now - o.readyAt > 4 * MIN_MS;
    return now - o.outAt > 7 * MIN_MS;
  }
  return now - o.readyAt > 8 * MIN_MS;
}

export function orderPasses(ctx: MetricCtx, f: Filters, o: OrderFact): boolean {
  const sh = ctx.ds.shows[o.showIdx];
  if (f.screens.length && !f.screens.includes(sh.screen)) return false;
  if (f.movies.length && !f.movies.includes(sh.movieId)) return false;
  if (f.channels.length && !f.channels.includes(o.channel)) return false;
  return true;
}

export type IntervalState = "done" | "live" | "next" | "later" | "cancelled";
export interface IntervalChip {
  showIdx: number;
  screen: number;
  label: string;
  start: number;
  end: number;
  state: IntervalState;
  /** Served before the interval ended (done) or so far (live). */
  served: number | null;
  orders: number;
  missed: number;
}

export interface TodayView {
  isOpen: boolean;
  phase: "before" | "open" | "after";
  today: number;
  filters: Filters;
  compare: Filters | null;
  compareText: string | null;
  metrics: Record<string, MetricValue>;
  open: { open: number; late: number };
  queue: { len: number; waitMs: number; usual: number | null; at: number } | null;
  next: { showIdx: number; label: string; screen: number; start: number; inMin: number; expected: number; preorders: number } | null;
  current: IntervalChip | null;
  intervals: IntervalChip[];
  firstShow: number | null;
}

const TODAY_IDS = ["net_sales", "orders", "sph", "aov", "served_in_interval", "strike_rate"];

export function computeToday(d: Pick<AdminData, "ds" | "ctx" | "filters" | "grain">, dayOverride?: number): TodayView {
  const { ds, ctx } = d;
  const today = dayOverride ?? ds.today;
  const now = ctx.now;
  const nowMin = ctx.nowMin;
  const phase: TodayView["phase"] = dayOverride != null ? "after" : nowMin < OPEN_MIN ? "before" : nowMin >= CLOSE_MIN ? "after" : "open";
  const f: Filters = { from: today, to: today, screens: d.filters.screens, movies: d.filters.movies, channels: d.filters.channels };
  const cmp = dayOverride != null ? compareFilters(f, "prev", ds, 26 * 60) : compareFilters(f, "prev", ds, nowMin);
  const vals = computeMetrics({ ctx, filters: f, compare: cmp, grain: "hour" }, TODAY_IDS, { noSpark: false });
  const metrics = Object.fromEntries(vals.map((m) => [m.id, m]));

  // Open orders now.
  let open = 0;
  let late = 0;
  if (dayOverride == null) {
    for (let i = ds.index.ordersByDayStart[today]; i < ds.index.ordersByDayStart[today + 1]; i++) {
      const o = ds.orders[i];
      if (o.placedAt > now) break;
      if (o.cancelledAt != null && o.cancelledAt <= now) continue;
      if (!orderPasses(ctx, f, o)) continue;
      const start = o.releasedAt ?? o.placedAt;
      if (start > now) continue;
      if (o.doneAt != null && o.doneAt <= now) continue;
      open++;
      if (isLateAt(o, now)) late++;
    }
  }

  // CV queue now vs the usual at this minute on this weekday.
  let queue: TodayView["queue"] = null;
  if (dayOverride == null && phase === "open") {
    // Mean of the buckets in the last 10 minutes (a single 5-min bucket is too twitchy for "now").
    const near = (day: number) => {
      let len = 0;
      let wait = 0;
      let n = 0;
      for (let qi = ds.index.queueByDayStart[day]; qi < ds.index.queueByDayStart[day + 1]; qi++) {
        const q = ds.cv.queue[qi];
        if (q.t > nowMin) break;
        if (q.t < nowMin - 10) continue;
        len += q.lenMean;
        wait += q.waitMedianSec;
        n++;
      }
      return n ? { len: len / n, wait: wait / n } : null;
    };
    const q = near(today);
    if (q) {
      const usual = [7, 14, 21, 28].map((k) => (today - k >= 0 ? near(today - k) : null)).filter((x): x is NonNullable<typeof x> => x != null);
      queue = { len: q.len, waitMs: q.wait * 1000, usual: usual.length ? usual.reduce((a, b) => a + b.len, 0) / usual.length : null, at: now };
    }
  }

  // Intervals today.
  const byInterval = agg(ctx, f, "interval");
  const s0 = ds.index.showsByDayStart[today];
  const s1 = ds.index.showsByDayStart[today + 1];
  const chips: IntervalChip[] = [];
  for (let i = s0; i < s1; i++) {
    const sh = ds.shows[i];
    if (f.screens.length && !f.screens.includes(sh.screen)) continue;
    if (f.movies.length && !f.movies.includes(sh.movieId)) continue;
    const iv = ctx.intervalOf(i);
    const a = byInterval.get(String(i));
    const n = a ? a.intervalServed + a.intervalMissed : 0;
    const state: IntervalState = sh.cancelled ? "cancelled" : iv.end <= now ? "done" : iv.start <= now ? "live" : "later";
    chips.push({ showIdx: i, screen: sh.screen, label: `${movieShort(sh.movieId)}`, start: iv.start, end: iv.end, state, served: n ? a!.intervalServed / n : null, orders: n, missed: a?.intervalMissed ?? 0 });
  }
  chips.sort((x, y) => x.start - y.start);
  const nextChip = chips.find((c) => c.state === "later");
  if (nextChip) nextChip.state = "next";

  let next: TodayView["next"] = null;
  if (nextChip && dayOverride == null) {
    const sh = ds.shows[nextChip.showIdx];
    const { strike, coversPerOrder } = trailingStrike(ds);
    let pre = 0;
    for (const oi of ds.index.ordersByShow[nextChip.showIdx]) {
      const o = ds.orders[oi];
      if (o.placedAt <= now && o.scheduled && (o.cancelledAt == null || o.cancelledAt > now)) pre++;
    }
    next = {
      showIdx: nextChip.showIdx,
      label: `${screenName(sh.screen)} · ${movieShort(sh.movieId)}`,
      screen: sh.screen,
      start: nextChip.start,
      inMin: Math.max(0, Math.round((nextChip.start - now) / MIN_MS)),
      expected: Math.round(((sh.admits * strike) / coversPerOrder) * 0.56),
      preorders: pre,
    };
  }
  const first = s1 > s0 ? ds.shows[s0].startAt : null;
  return {
    isOpen: phase === "open",
    phase,
    today,
    filters: f,
    compare: cmp,
    compareText: cmp ? compareLabel(f, "prev", ds) : null,
    metrics,
    open: { open, late },
    queue,
    next,
    current: chips.find((c) => c.state === "live") ?? null,
    intervals: chips,
    firstShow: first,
  };
}

export function useToday(dayOverride?: number): TodayView {
  const d = useAdminData();
  return useMemo(() => computeToday(d, dayOverride), [d, dayOverride]);
}
