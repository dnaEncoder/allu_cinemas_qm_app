/* Alert rules (plan §4.7). Computed from the same selectors as the reports, reading thresholds from
   Settings, so a Manage edit can clear an alert live (fix the recipe cost and the food-cost alert goes). */
import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { MIN_MS } from "../data/calendar";
import { movieShort, screenName } from "../data/entities";
import { useAdminStore, type AlertState } from "../state/store";
import { globalSearchOf } from "../state/filters";
import type { AlertRuleId } from "../state/settings";
import type { Severity } from "../ui/meta";
import { collisionLoad } from "./derived";
import * as F from "./format";
import { agg, useAdminData, type AdminData } from "./hooks";
import { metricValue } from "./registry";
import type { Filters } from "./types";

export type AlertCategory = "Sales" | "Operations" | "Menu" | "Discounts" | "CV" | "Data";
export const ALERT_CATEGORIES: AlertCategory[] = ["Sales", "Operations", "Menu", "Discounts", "CV", "Data"];

export interface Alert {
  /** Stable id: rule + entity ("interval_service:1432"). Used for snooze and dismiss. */
  key: string;
  rule: AlertRuleId;
  severity: Exclude<Severity, "ok" | "info">;
  category: AlertCategory;
  /** When it happened (ms). */
  at: number;
  /** One sentence with real numbers. */
  title: string;
  /** Evidence line. */
  evidence: string;
  /** Deep link with the exact filters (path + query). */
  href: string;
  /** Button label for the deep link ("See interval"). */
  action: string;
  /** Rank within severity (bigger = worse). */
  weight: number;
}

const SEV_ORDER = { critical: 0, serious: 1, warning: 2 } as const;

type Ctx = Pick<AdminData, "ctx" | "filters">;

/** Alerts are computed without dimension filters, so their links carry the alert's own scope: the
    current screen / film / channel filters are dropped and only the alert's (via `extra`) are set. */
function link(path: string, base: URLSearchParams, extra?: Record<string, string>): string {
  const sp = new URLSearchParams(globalSearchOf(base).slice(1));
  for (const k of ["s", "m", "ch"]) sp.delete(k);
  if (extra) for (const [k, v] of Object.entries(extra)) sp.set(k, v);
  const s = sp.toString();
  return s ? `${path}?${s}` : path;
}
function dayRange(iso: string): string {
  return iso.replaceAll("-", "") + "-" + iso.replaceAll("-", "");
}

export function computeAlerts(d: Ctx, search: URLSearchParams, state: Record<string, AlertState> = {}): Alert[] {
  const { ctx } = d;
  const ds = ctx.ds;
  const st = ctx.settings;
  const rules = st.alerts;
  // Alerts look at the date range only; dimension filters narrow reports, not the inbox.
  const f: Filters = { from: d.filters.from, to: d.filters.to, screens: [], movies: [], channels: [] };
  const out: Alert[] = [];

  /* Interval served late, per interval. */
  if (rules.interval_service.enabled) {
    const byShow = agg(ctx, f, "interval");
    const rows: Alert[] = [];
    for (const [key, a] of byShow) {
      const n = a.intervalServed + a.intervalMissed;
      if (n < (rules.interval_service.param ?? 8)) continue;
      const served = a.intervalServed / n;
      if (served >= rules.interval_service.threshold) continue;
      const sh = ds.shows[Number(key)];
      const staff = ctx.staffAt(sh.day, Math.floor((ctx.intervalOf(Number(key)).start - ds.dayStart[sh.day]) / 3_600_000));
      rows.push({
        key: `interval_service:${sh.id}`,
        rule: "interval_service",
        severity: served < rules.interval_service.threshold - 0.1 ? "critical" : "serious",
        category: "Operations",
        at: ctx.intervalOf(Number(key)).end,
        title: `${screenName(sh.screen)} · ${movieShort(sh.movieId)} ${F.clock(sh.startAt)}, ${F.dateShort(ds.days[sh.day])}: ${F.pct(1 - served, 0)} of interval orders were served after the interval ended`,
        evidence: `${a.intervalMissed} orders late · peak ${a.peakOpenMax} open orders · ${staff.runners} runner${staff.runners === 1 ? "" : "s"} on shift`,
        href: link("/admin/operations", search, { r: dayRange(ds.days[sh.day]), s: String(sh.screen), "op.interval": String(sh.id) }),
        action: "See interval",
        weight: 1 - served,
      });
    }
    rows.sort((x, y) => y.weight - x.weight);
    out.push(...rows.slice(0, 6));
  }

  /* Food cost over category target, per item (at today's recipes). */
  if (rules.food_cost.enabled) {
    ctx.catalog.forEach((it, i) => {
      if (it.archived) return;
      const fc = ctx.cost.defaultCost(i);
      if (fc == null || it.price <= 0) return;
      const pct = fc / it.price;
      const target = st.targets.foodCostPct[it.product.category];
      if (pct <= target + rules.food_cost.threshold / 100) return;
      out.push({
        key: `food_cost:${it.product.id}`,
        rule: "food_cost",
        severity: pct > target + 0.05 ? "serious" : "warning",
        category: "Menu",
        at: ctx.now,
        title: `${it.product.name} food cost is ${F.pct(pct, 1)} (target ≤ ${F.pct(target, 0)})`,
        evidence: `Cost ${F.inr2(fc)} on a ${F.inr(it.price)} price · margin ${F.inr2(it.price - fc)} per unit`,
        href: link(`/admin/recipes/${it.product.id}`, search),
        action: "Open recipe",
        weight: pct - target,
      });
    });
  }

  /* Discount ROI below threshold over the range. */
  if (rules.discount_roi.enabled) {
    for (const dc of ctx.discounts) {
      if (dc.startDay > f.to || (dc.endDay != null && dc.endDay < f.from)) continue;
      const a = agg(ctx, { ...f, promo: dc.code }, "total").get("all");
      if (!a || a.redeemOrders < 20) continue;
      const roi = metricValue("disc_roi", a, ctx);
      if (roi == null || roi >= rules.discount_roi.threshold) continue;
      out.push({
        key: `discount_roi:${dc.code}`,
        rule: "discount_roi",
        severity: roi < rules.discount_roi.threshold * 0.6 ? "serious" : "warning",
        category: "Discounts",
        at: ctx.now,
        title: `${dc.code} ROI is ${F.ratio(roi, 1)} over ${f.to - f.from + 1} days`,
        evidence: `${F.count(a.redeemOrders)} redemptions · ${F.inr(a.redeemDisc)} given · est. incremental contribution ${F.inr((metricValue("disc_incremental", a, ctx) ?? 0))}`,
        href: link(`/admin/discounts/${dc.code}`, search),
        action: "See discount",
        weight: rules.discount_roi.threshold - roi,
      });
    }
  }

  /* Long stock-out (ongoing at now). */
  if (rules.stockout.enabled && f.to >= ds.today) {
    const minMs = rules.stockout.threshold * 3_600_000;
    const ongoing = new Map<number, number>();
    for (const so of ds.stockouts) if (so.from <= ctx.now && so.to > ctx.now) ongoing.set(so.productIdx, Math.min(ongoing.get(so.productIdx) ?? Infinity, so.from));
    for (const [p, spans] of ctx.liveUnavailable) for (const [a, b] of spans) if (a <= ctx.now && b >= ctx.now) ongoing.set(p, Math.min(ongoing.get(p) ?? Infinity, a));
    const items = agg(ctx, f, "item");
    for (const [p, from] of ongoing) {
      const dur = ctx.now - from;
      if (dur < minMs) continue;
      const it = ctx.catalog[p];
      if (!it || it.archived) continue;
      const loss = items.get(it.product.id)?.stockoutLoss ?? 0;
      out.push({
        key: `stockout:${it.product.id}`,
        rule: "stockout",
        severity: "warning",
        category: "Menu",
        at: from,
        title: `${it.product.name} unavailable ${dur >= 86_400_000 ? `${Math.round(dur / 86_400_000)} days` : F.minutesLabel(dur / MIN_MS)}, est. ${F.inrCompact(loss)} lost`,
        evidence: `Marked unavailable ${F.dateShort(from)} ${F.clock(from)} · typical sales at this hour lost while out`,
        href: link("/admin/menu", search, { "mn.item": it.product.id }),
        action: "Open in Menu",
        weight: loss,
      });
    }
  }

  /* CV: long queue runs, daily abandonment, reconciliation. */
  const health = new Map(ds.cv.health.map((h) => [h.day, h]));
  for (let day = Math.max(0, f.from); day <= Math.min(f.to, ds.today); day++) {
    const h = health.get(day);
    if (h && h.coverage < st.cvCoverageFloor) continue;
    const cut = day === ds.today ? ctx.nowMin : Infinity;
    if (rules.queue_length.enabled && day >= f.to - 6) {
      let runStart = -1;
      let runPeak = 0;
      const flush = (endMin: number) => {
        const len = endMin - runStart;
        if (runStart >= 0 && len >= (rules.queue_length.param ?? 9)) {
          const at = ds.dayStart[day] + runStart * MIN_MS;
          out.push({
            key: `queue_length:${day}:${runStart}`,
            rule: "queue_length",
            severity: "warning",
            category: "CV",
            at,
            title: `Queue above ${rules.queue_length.threshold} people for ${Math.round(len)} min from ${F.clock(at)}, ${F.dateShort(ds.days[day])}`,
            evidence: `Peak ${runPeak} people in the concession queue (CV preview)`,
            href: link("/admin/footfall", search, { r: dayRange(ds.days[day]) }),
            action: "See footfall",
            weight: len,
          });
        }
        runStart = -1;
        runPeak = 0;
      };
      for (let qi = ds.index.queueByDayStart[day]; qi < ds.index.queueByDayStart[day + 1]; qi++) {
        const q = ds.cv.queue[qi];
        if (q.t >= cut) break;
        if (q.lenMean > rules.queue_length.threshold || q.lenPeak > rules.queue_length.threshold * 1.25) {
          if (runStart < 0) runStart = q.t;
          runPeak = Math.max(runPeak, q.lenPeak);
        } else if (runStart >= 0) flush(q.t);
      }
      if (runStart >= 0) flush(Math.min(cut, 26 * 60));
    }
    if (day === ds.today) continue;
    if (rules.queue_abandon.enabled) {
      let joined = 0;
      let ab = 0;
      for (let qi = ds.index.queueByDayStart[day]; qi < ds.index.queueByDayStart[day + 1]; qi++) {
        joined += ds.cv.queue[qi].joined;
        ab += ds.cv.queue[qi].abandoned;
      }
      const r = joined ? ab / joined : 0;
      if (joined >= 50 && r > rules.queue_abandon.threshold)
        out.push({
          key: `queue_abandon:${day}`,
          rule: "queue_abandon",
          severity: "warning",
          category: "CV",
          at: ds.dayStart[day] + 22 * 3_600_000,
          title: `${F.pct(r, 0)} of people left the queue before the counter on ${F.dateWithDay(ds.days[day])}`,
          evidence: `${F.count(ab)} of ${F.count(joined)} who joined · threshold ${F.pct(rules.queue_abandon.threshold, 0)}`,
          href: link("/admin/footfall", search, { r: dayRange(ds.days[day]) }),
          action: "See footfall",
          weight: r,
        });
    }
    if (rules.reconciliation.enabled && h && h.admits > 0) {
      const ratio = h.entries / h.admits;
      const lo = rules.reconciliation.threshold;
      const hi = rules.reconciliation.param ?? 1.15;
      if (ratio < lo - 0.04 || ratio > hi + 0.04)
        out.push({
          key: `reconciliation:${day}`,
          rule: "reconciliation",
          severity: "warning",
          category: "Data",
          at: ds.dayStart[day] + 23 * 3_600_000,
          title: `CV entries were ${F.ratio(ratio, 2)} admits on ${F.dateShort(ds.days[day])} (expected ${lo.toFixed(2)}–${hi.toFixed(2)})`,
          evidence: `${F.count(h.entries)} CV entries · ${F.count(h.admits)} admits · camera coverage ${F.pct(h.coverage, 0)}`,
          href: link("/admin/footfall", search, { r: dayRange(ds.days[day]) }),
          action: "See footfall",
          weight: Math.abs(ratio - (lo + hi) / 2),
        });
    }
  }

  /* Low rating per film. */
  if (rules.low_rating.enabled) {
    for (const [key, a] of agg(ctx, f, "movie")) {
      if (a.rated < (rules.low_rating.param ?? 25)) continue;
      const r = a.ratingSum / a.rated;
      if (r >= rules.low_rating.threshold) continue;
      out.push({
        key: `low_rating:${key}`,
        rule: "low_rating",
        severity: "serious",
        category: "Operations",
        at: ctx.now,
        title: `Orders during ${key === "earlier" ? "earlier titles" : movieShort(key)} average ${F.rating(r)}`,
        evidence: `${F.count(a.rated)} ratings · ${F.pct(a.lowRatings / a.rated, 0)} rated 2 or below`,
        href: link("/admin/guests", search, { m: key }),
        action: "See ratings",
        weight: rules.low_rating.threshold - r,
      });
    }
  }

  /* Interval collision ahead today. */
  if (rules.interval_collision.enabled && f.to >= ds.today) {
    const slots = collisionLoad(ctx, ds.today);
    let i = 0;
    while (i < slots.length) {
      const s = slots[i];
      if (s.t <= ctx.now || s.expected <= s.capacity * rules.interval_collision.threshold) {
        i++;
        continue;
      }
      let j = i;
      let peak = s;
      const shows = new Set<number>();
      while (j < slots.length && slots[j].expected > slots[j].capacity * rules.interval_collision.threshold) {
        if (slots[j].expected / slots[j].capacity > peak.expected / peak.capacity) peak = slots[j];
        slots[j].shows.forEach((x) => shows.add(x));
        j++;
      }
      const names = [...shows].map((x) => `${movieShort(ds.shows[x].movieId)} ${F.clock(ds.shows[x].startAt)}`);
      out.push({
        key: `interval_collision:${ds.today}:${s.t}`,
        rule: "interval_collision",
        severity: peak.expected > peak.capacity * 1.3 ? "serious" : "warning",
        category: "Operations",
        at: s.t,
        title: `Intervals collide at ${F.clock(s.t)}: ${F.dec1(peak.expected)} expected orders per 5 min against capacity ${F.dec1(peak.capacity)}`,
        evidence: names.join(" · "),
        href: link("/admin/shows", search),
        action: "See show timings",
        weight: peak.expected / peak.capacity,
      });
      i = j;
    }
  }

  /* Labour cost over target. */
  if (rules.labour_pct.enabled) {
    const a = agg(ctx, f, "total").get("all");
    const v = a ? metricValue("labour_pct", a, ctx) : null;
    if (v != null && v > st.targets.labourPct + rules.labour_pct.threshold / 100)
      out.push({
        key: `labour_pct:${f.from}-${f.to}`,
        rule: "labour_pct",
        severity: "warning",
        category: "Sales",
        at: ctx.now,
        title: `Labour cost is ${F.pct(v, 1)} of net sales (target ${F.pct(st.targets.labourPct, 0)})`,
        evidence: `${F.inr(a!.labourCost)} rostered labour on ${F.inr(a!.net)} net sales`,
        href: link("/admin/operations", search),
        action: "See staffing",
        weight: v,
      });
  }

  return out
    .filter((a) => {
      const s = state[a.key];
      return !s || (!s.dismissedAt && !(s.snoozedUntil && s.snoozedUntil > ctx.now));
    })
    .sort((x, y) => SEV_ORDER[x.severity] - SEV_ORDER[y.severity] || y.weight - x.weight || y.at - x.at);
}

/** Open alerts for the current range (respects snooze and dismiss). */
export function useAlerts(): Alert[] {
  const { ctx, filters } = useAdminData();
  const state = useAdminStore((s) => s.alertsState);
  const loc = useLocation();
  const search = useMemo(() => new URLSearchParams(loc.search), [loc.search]);
  return useMemo(() => computeAlerts({ ctx, filters }, search, state), [ctx, filters, search, state]);
}
