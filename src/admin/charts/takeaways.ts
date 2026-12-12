/* Sentence builders for card takeaways. A static subtitle like "Sales over time" is never acceptable:
   these state the finding, generated from the data. */
import { pct, pp, MINUS } from "../metrics/format";
import { rWords } from "./trend";

const WEEKDAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

function sum(vs: (number | null)[]): number {
  let s = 0;
  for (const v of vs) if (v != null && Number.isFinite(v)) s += v;
  return s;
}

/** "Up 6.2% on the previous 28 days; Saturdays carry 24% of the week". */
export function trendTakeaway(opts: {
  points: { t: number; v: number | null }[];
  compare?: { t: number; v: number | null }[] | null;
  periodLabel?: string;
  /** Add the strongest weekday's share (daily series only). */
  weekdays?: boolean;
  /** For ratio metrics where totals don't add: compare averages instead of sums. */
  mode?: "sum" | "mean";
}): string {
  const { points, compare, periodLabel = "the previous period", weekdays = true, mode = "sum" } = opts;
  const vals = points.map((p) => p.v);
  const count = vals.filter((v) => v != null).length;
  if (count === 0) return "No data in this range";
  const cur = mode === "sum" ? sum(vals) : sum(vals) / count;
  const parts: string[] = [];
  if (compare && compare.some((p) => p.v != null)) {
    const cv = compare.map((p) => p.v);
    const cc = cv.filter((v) => v != null).length;
    const prev = mode === "sum" ? sum(cv) : sum(cv) / Math.max(1, cc);
    if (prev) {
      const rel = (cur - prev) / Math.abs(prev);
      parts.push(Math.abs(rel) < 0.005 ? `Flat on ${periodLabel}` : `${rel > 0 ? "Up" : "Down"} ${pct(Math.abs(rel))} on ${periodLabel}`);
    }
  }
  if (weekdays && points.length >= 7) {
    const by = new Array(7).fill(0);
    for (const p of points) if (p.v != null) by[new Date(p.t).getDay()] += p.v;
    const total = sum(by);
    if (total > 0) {
      const top = by.indexOf(Math.max(...by));
      parts.push(`${WEEKDAYS[top]} carry ${pct(by[top] / total, 0)} of the week`);
    }
  }
  if (!parts.length) {
    const peak = points.reduce((a, b) => ((b.v ?? -Infinity) > (a.v ?? -Infinity) ? b : a));
    return `Peak ${new Date(peak.t).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
  }
  const s = parts.join("; ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Caramel Popcorn leads with ₹1.2L, 18% of the total". */
export function leaderTakeaway(rows: { label: string; value: number | null }[], format: (v: number) => string, noun = "the total"): string {
  const valid = rows.filter((r) => r.value != null) as { label: string; value: number }[];
  if (!valid.length) return "No data in this range";
  const top = valid.reduce((a, b) => (b.value > a.value ? b : a));
  const total = valid.reduce((a, b) => a + b.value, 0);
  return `${top.label} leads with ${format(top.value)}${total > 0 ? `, ${pct(top.value / total, 0)} of ${noun}` : ""}`;
}

/** "Walk-up carries 52% of sales; app seat delivery 21%". */
export function shareTakeaway(parts: { label: string; value: number }[], noun = "sales"): string {
  const total = parts.reduce((a, b) => a + b.value, 0);
  if (!total) return "No data in this range";
  const sorted = [...parts].sort((a, b) => b.value - a.value);
  const first = `${sorted[0].label} carries ${pct(sorted[0].value / total, 0)} of ${noun}`;
  return sorted[1] ? `${first}; ${sorted[1].label.toLowerCase()} ${pct(sorted[1].value / total, 0)}` : first;
}

/** "Weak negative relationship (r = −0.34, n = 361). Each extra minute of p90 wait goes with ₹2.1 lower SPH." */
export function correlationTakeaway(opts: {
  r: number;
  n: number;
  slope: number;
  xUnitLabel: string;
  yLabel: string;
  formatSlope: (v: number) => string;
}): string {
  const { r, n, slope, xUnitLabel, yLabel, formatSlope } = opts;
  if (n < 8) return `Too few points to judge a relationship (n = ${n})`;
  const words = rWords(r);
  const rs = `r = ${r < 0 ? MINUS : ""}${Math.abs(r).toFixed(2)}, n = ${n.toLocaleString("en-IN")}`;
  if (words === "no clear") return `No clear relationship (${rs})`;
  const dir = r < 0 ? "negative" : "positive";
  const cap = words.charAt(0).toUpperCase() + words.slice(1);
  return `${cap} ${dir} relationship (${rs}). Each extra ${xUnitLabel} goes with ${formatSlope(Math.abs(slope))} ${slope < 0 ? "lower" : "higher"} ${yLabel}`;
}

/** "Biggest drop: Added to cart → Reached payment (28% lost)". */
export function funnelTakeaway(stages: { label: string; value: number }[]): string {
  if (stages.length < 2) return "Not enough stages to compare";
  let worst = 1;
  let worstLoss = -1;
  for (let i = 1; i < stages.length; i++) {
    const prev = stages[i - 1].value;
    const loss = prev > 0 ? 1 - stages[i].value / prev : 0;
    if (loss > worstLoss) {
      worstLoss = loss;
      worst = i;
    }
  }
  const overall = stages[0].value > 0 ? stages[stages.length - 1].value / stages[0].value : 0;
  return `${pct(overall, 0)} make it from ${stages[0].label.toLowerCase()} to ${stages[stages.length - 1].label.toLowerCase()}; the biggest drop is ${stages[worst - 1].label.toLowerCase()} → ${stages[worst].label.toLowerCase()} (${pct(worstLoss, 0)} lost)`;
}

/** "Most baskets land between ₹300 and ₹400; 18% sit just above the ₹349 minimum". */
export function distributionTakeaway(bins: { from: number; to: number; count: number }[], format: (v: number) => string, noun = "values"): string {
  const total = bins.reduce((a, b) => a + b.count, 0);
  if (!total) return "No data in this range";
  const top = bins.reduce((a, b) => (b.count > a.count ? b : a));
  return `Most ${noun} land between ${format(top.from)} and ${format(top.to)} (${pct(top.count / total, 0)})`;
}

/** "Largest gap: Loaded Cheese Fries, 2:10 over target". */
export function gapTakeaway(rows: { label: string; a: number; b: number }[], format: (v: number) => string, words = { over: "over", under: "under", noun: "target" }): string {
  if (!rows.length) return "No data in this range";
  const top = rows.reduce((x, y) => (Math.abs(y.b - y.a) > Math.abs(x.b - x.a) ? y : x));
  const d = top.b - top.a;
  return `Largest gap: ${top.label}, ${format(Math.abs(d))} ${d >= 0 ? words.over : words.under} ${words.noun}`;
}

/** Percentage-point delta sentence helper: "Up 2.1pp". */
export function ppSentence(delta: number): string {
  return Math.abs(delta) < 0.0005 ? "No change" : `${delta > 0 ? "Up" : "Down"} ${pp(Math.abs(delta)).replace("+", "")}`;
}
