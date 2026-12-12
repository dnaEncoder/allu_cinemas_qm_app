/* Per-code figures for the list and the detail page. Every number is a registry metric computed with
   Filters.promo = code (plan §3.7) over either the selected range or the code's whole run; the page
   totals are sums of those, so a tile and its table always agree. */
import { useMemo } from "react";
import type { DiscountDef } from "../../data/types";
import type { Acc } from "../../metrics/acc";
import { delta } from "../../metrics/compare";
import type { MetricCtx } from "../../metrics/context";
import { agg, computeMetrics, useAdminData } from "../../metrics/hooks";
import { getMetric } from "../../metrics/registry";
import type { Delta, Filters, MetricValue } from "../../metrics/types";
import { forEachOrder } from "../menu/common";
import { runWindow } from "./model";
import "./metrics";

export type Basis = "range" | "run";

export const CODE_METRICS = ["redemptions", "redemption_rate", "disc_cost", "disc_aov_lift", "disc_incremental", "disc_roi", "disc_margin_after", "new_guest_share", "min_spend_stretch"] as const;
export type CodeMetricId = (typeof CODE_METRICS)[number];

export interface CodeStats {
  def: DiscountDef;
  /** Window the figures cover (null: the code had no days in it). */
  window: { from: number; to: number } | null;
  m: Record<CodeMetricId, MetricValue>;
}

/** Filters for one code: the global slice (range basis) or its whole run (dimension filters kept). */
export function codeFilters(base: Filters, d: DiscountDef, basis: Basis, today: number): { filters: Partial<Filters>; window: { from: number; to: number } | null; noCompare: boolean } {
  if (basis === "range") {
    const run = runWindow(d, today);
    const ov = run && run.from <= base.to && run.to >= base.from ? { from: Math.max(run.from, base.from), to: Math.min(run.to, base.to) } : null;
    return { filters: { promo: d.code }, window: ov, noCompare: false };
  }
  const run = runWindow(d, today);
  return { filters: { promo: d.code, ...(run ? { from: run.from, to: run.to, cutMin: undefined } : {}) }, window: run, noCompare: true };
}

export function useCodeStats(discounts: DiscountDef[], basis: Basis): CodeStats[] {
  const d = useAdminData();
  return useMemo(
    () =>
      discounts.map((def) => {
        const cf = codeFilters(d.filters, def, basis, d.ds.today);
        const vals = computeMetrics(d, [...CODE_METRICS], { filters: cf.filters, noCompare: cf.noCompare });
        const m = Object.fromEntries(CODE_METRICS.map((id, i) => [id, vals[i]])) as CodeStats["m"];
        return { def, window: cf.window, m };
      }),
    [d, discounts, basis],
  );
}

/** A summed figure across codes, shaped like a MetricValue for KpiTile. */
export interface SumFigure {
  value: number | null;
  compare: number | null;
  delta: Delta | null;
  spark: (number | null)[];
}

function sumSpark(rows: MetricValue[]): (number | null)[] {
  const n = Math.max(0, ...rows.map((r) => r.spark.length));
  return Array.from({ length: n }, (_, i) => rows.reduce((s, r) => s + (r.spark[i] ?? 0), 0));
}

export function sumOf(stats: CodeStats[], id: "redemptions" | "disc_cost", hasCompare: boolean): SumFigure {
  const rows = stats.map((s) => s.m[id]);
  const value = rows.reduce((s, r) => s + (r.value ?? 0), 0);
  const compare = hasCompare ? rows.reduce((s, r) => s + (r.compare ?? 0), 0) : null;
  return { value, compare, delta: hasCompare ? delta(value, compare, getMetric(id)) : null, spark: sumSpark(rows) };
}

/** Blended ROI: Σ incremental ÷ Σ cost over codes with a matched baseline. */
export function blendedRoi(stats: CodeStats[], hasCompare: boolean): SumFigure {
  const part = (pick: (m: MetricValue) => number | null) => {
    let inc = 0;
    let cost = 0;
    for (const s of stats) {
      const i = pick(s.m.disc_incremental);
      const c = pick(s.m.disc_cost);
      if (i == null || !c) continue;
      inc += i;
      cost += c;
    }
    return cost ? inc / cost : null;
  };
  const value = part((m) => m.value);
  const compare = hasCompare ? part((m) => m.compare) : null;
  const dl = hasCompare ? delta(value, compare, getMetric("disc_roi")) : null;
  // Ratios format unsigned; a delta needs its sign.
  if (dl && dl.abs != null && !dl.noChange && dl.abs > 0) dl.text = `+${dl.text}`;
  return { value, compare, delta: dl, spark: [] };
}

/* ---------------- detail: ROI workings, basket shape, what they buy ---------------- */

const CELLS_BASE = (a: Acc) => {
  if (!a.cellRedeemN || !a.cellBaseN || !a.redeemOrders) return null;
  let n = 0;
  let net = 0;
  let con = 0;
  for (let c = 0; c < a.cellRedeemN.length; c++) {
    const r = a.cellRedeemN[c];
    if (!r || !a.cellBaseN[c]) continue;
    n += r;
    net += (r * a.cellBaseNet![c]) / a.cellBaseN[c];
    con += (r * a.cellBaseContribution![c]) / a.cellBaseN[c];
  }
  return n ? { matched: n, aov: net / n, contribution: con / n } : null;
};

export interface Workings {
  orders: number;
  newGuests: number;
  matched: number;
  /** Contribution per redeeming order before the code (net + code discount − cogs). */
  perOrder: number;
  basePerOrder: number | null;
  lift: number | null;
  existing: number;
  liftTotal: number | null;
  newContribution: number;
  cost: number;
  incremental: number | null;
  roi: number | null;
}

/** The same figures the registry's disc_incremental / disc_roi use, laid out step by step. */
export function workingsOf(ctx: MetricCtx, f: Filters): Workings | null {
  const a = agg(ctx, f, "total").get("all");
  if (!a || !a.redeemOrders) return null;
  const b = CELLS_BASE(a);
  const perOrder = (a.redeemNet + a.redeemDisc - a.redeemCogs) / a.redeemOrders;
  const existing = a.redeemOrders - a.redeemNewGuest;
  const lift = b ? perOrder - b.contribution : null;
  const liftTotal = lift != null ? lift * existing : null;
  const incremental = liftTotal != null ? liftTotal + a.redeemNewContribution : null;
  return {
    orders: a.redeemOrders,
    newGuests: a.redeemNewGuest,
    matched: b?.matched ?? 0,
    perOrder,
    basePerOrder: b?.contribution ?? null,
    lift,
    existing,
    liftTotal,
    newContribution: a.redeemNewContribution,
    cost: a.redeemDisc,
    incremental,
    roi: incremental != null && a.redeemDisc ? incremental / a.redeemDisc : null,
  };
}

export interface BasketShape {
  binWidth: number;
  bins: { from: number; to: number; with: number; without: number }[];
  withN: number;
  withoutN: number;
  withMedian: number | null;
  withoutMedian: number | null;
  /** Baskets without a code inside [min, min + 50] (the stretch band). */
  withoutStretch: number;
}

/** Basket (before the code) of redeeming orders against app orders that used no code, ₹50 bins. */
export function basketShape(ctx: MetricCtx, f: Filters, code: string, min: number | null): BasketShape {
  const w: number[] = [];
  const wo: number[] = [];
  forEachOrder(
    ctx,
    f,
    (v) => {
      if (v.o.channel === "walkup") return;
      if (v.promo === code) w.push(v.gross);
      else if (v.promo == null) wo.push(v.gross);
    },
    { lines: false },
  );
  const binWidth = 50;
  const all = [...w, ...wo].sort((a, b) => a - b);
  const p97 = all.length ? all[Math.floor(all.length * 0.97)] : 0;
  const top = Math.max(binWidth * 4, Math.ceil(p97 / binWidth) * binWidth);
  const n = top / binWidth;
  const bins = Array.from({ length: n }, (_, i) => ({ from: i * binWidth, to: (i + 1) * binWidth, with: 0, without: 0 }));
  const put = (x: number, k: "with" | "without") => (bins[Math.min(n - 1, Math.floor(x / binWidth))][k] += 1);
  for (const x of w) put(x, "with");
  for (const x of wo) put(x, "without");
  const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
  const withoutStretch = min ? wo.filter((x) => x >= min && x <= min + 50).length : 0;
  return { binWidth, bins, withN: w.length, withoutN: wo.length, withMedian: med(w), withoutMedian: med(wo), withoutStretch };
}

export interface OverIndexRow {
  id: string;
  name: string;
  index: number;
  shareWith: number;
  shareWithout: number;
  unitsWith: number;
}

/** Items whose share of units is higher in redeeming orders than in app orders without a code. */
export function overIndexed(ctx: MetricCtx, f: Filters, code: string): { rows: OverIndexRow[]; ordersWith: number } {
  const uw = new Map<number, number>();
  const uo = new Map<number, number>();
  let tw = 0;
  let to = 0;
  let ordersWith = 0;
  forEachOrder(ctx, f, (v) => {
    if (v.o.channel === "walkup") return;
    const mine = v.promo === code;
    if (!mine && v.promo != null) return;
    if (mine) ordersWith++;
    for (const l of v.lines) {
      if (!l.qty) continue;
      const m = mine ? uw : uo;
      m.set(l.productIdx, (m.get(l.productIdx) ?? 0) + l.qty);
      if (mine) tw += l.qty;
      else to += l.qty;
    }
  });
  const rows: OverIndexRow[] = [];
  const floor = Math.max(4, ordersWith * 0.03);
  for (const [p, u] of uw) {
    const sw = tw ? u / tw : 0;
    const so = to ? (uo.get(p) ?? 0) / to : 0;
    if (u < floor || !so) continue;
    const it = ctx.catalog[p];
    rows.push({ id: it?.product.id ?? String(p), name: it?.product.name ?? `Item ${p}`, index: sw / so, shareWith: sw, shareWithout: so, unitsWith: u });
  }
  rows.sort((a, b) => b.index - a.index);
  return { rows, ordersWith };
}
