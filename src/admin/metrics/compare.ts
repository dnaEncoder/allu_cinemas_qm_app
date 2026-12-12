/* Compare periods and deltas (plan §2.3, §6.5).
   - "prev": the period immediately before, shifted by whole weeks (ceil(len ÷ 7) × 7) so weekdays line up.
   - "4w":   the same period four weeks earlier.
   - A range ending today cuts the compare period's last day at the same minute ("so far today").
   - A today-only range compares against the average of the last four same weekdays, cut at the same minute. */
import type { Dataset } from "../data/types";
import * as F from "./format";
import type { CompareMode, Delta, Filters, MetricDef } from "./types";

export function compareFilters(f: Filters, mode: CompareMode, ds: Dataset, nowMin: number): Filters | null {
  if (mode === "none") return null;
  const len = f.to - f.from + 1;
  const endsToday = f.to >= ds.today;
  if (mode === "prev" && len === 1 && endsToday) {
    const stack = [7, 14, 21, 28].map((k) => ds.today - k).filter((d) => d >= 0);
    return stack.length ? { ...f, from: stack[stack.length - 1], to: stack[0], stackDays: stack, cutMin: nowMin } : null;
  }
  const shift = mode === "4w" ? 28 : Math.ceil(len / 7) * 7;
  const to = f.to - shift;
  if (to < 0) return null;
  const from = Math.max(0, f.from - shift);
  return { ...f, from, to, stackDays: undefined, cutMin: endsToday ? nowMin : undefined };
}

/** Additive metrics from a stacked compare are averaged over the stacked days. */
export function stackDivisor(cf: Filters | null): number {
  return cf?.stackDays?.length ?? 1;
}

export function compareLabel(f: Filters, mode: CompareMode, ds: Dataset): string | null {
  const len = f.to - f.from + 1;
  if (mode === "none") return null;
  if (mode === "prev" && len === 1 && f.to >= ds.today) return `vs avg of last 4 ${F.WEEKDAY_LONG[ds.weekday[ds.today]]}s`;
  const shift = mode === "4w" ? 28 : Math.ceil(len / 7) * 7;
  const from = Math.max(0, f.from - shift);
  const to = f.to - shift;
  if (to < 0) return null;
  const label = from === to ? F.dateWithDay(ds.days[from]) : F.dateRange(ds.days[from], ds.days[to]);
  return `vs ${label}`;
}

export function delta(cur: number | null, prev: number | null, def: MetricDef): Delta {
  const mode: Delta["mode"] = def.unit === "pct" ? "pp" : def.unit === "duration" ? "duration" : "abs";
  if (cur == null || prev == null) return { cur, prev, abs: null, rel: null, mode, dir: "flat", tone: "neutral", noChange: false, text: prev == null ? "No comparison" : DASHLESS };
  const abs = cur - prev;
  const rel = prev !== 0 ? abs / Math.abs(prev) : null;
  const eps = def.epsilon ?? 0;
  const noChange = Math.abs(abs) <= eps || (mode === "abs" && rel != null && Math.abs(rel) < 0.0005);
  const dir: Delta["dir"] = noChange ? "flat" : abs > 0 ? "up" : "down";
  const tone: Delta["tone"] = noChange || def.direction === "neutral" ? "neutral" : (dir === "up") === (def.direction === "up") ? "good" : "bad";
  let text: string;
  if (noChange) text = "No change";
  else if (mode === "pp") text = F.pp(abs);
  else if (mode === "duration") text = F.mss(abs, { signed: true });
  else {
    const a = def.format(abs, { signed: true, compact: Math.abs(abs) >= 100_000 });
    text = rel != null && def.unit !== "ratio" && def.unit !== "rating" && def.unit !== "decimal" ? `${a} (${F.pct(rel, 1, { signed: true })})` : a;
  }
  return { cur, prev, abs, rel, mode, dir, tone, noChange, text };
}
const DASHLESS = "No comparison";
