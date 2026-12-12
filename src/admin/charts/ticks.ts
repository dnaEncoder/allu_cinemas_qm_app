/* Axis tick helpers shared by every chart.
   - tickLabels: one axis, one unit. A compact formatter gives "₹50K" next to "₹1L"; when the labels of an
     axis mix K / L / Cr (or a bare figure), they are re-expressed in the unit of the largest tick
     ("₹0.5L · ₹1L · ₹1.5L"), with just enough decimals to keep them distinct.
   - durationTicks: nice steps for durations (10 s, 15 s, 30 s, 1 / 2 / 5 / 10 / 15 / 30 min, 1 h…) rather
     than decimal steps that land on 0:12 or 1:48. */
import { niceTicks } from "./scales";

const COMPACT = /^([^\d]*?)([\d.,]+)(K|L|Cr)?$/;
const DIV: Record<string, number> = { K: 1_000, L: 100_000, Cr: 10_000_000 };

export function tickLabels(values: number[], fmt: (v: number) => string): string[] {
  const labels = values.map(fmt);
  const parsed = labels.map((l) => COMPACT.exec(l.trim()));
  const units = new Set<string>();
  values.forEach((v, i) => {
    if (v !== 0 && parsed[i]) units.add(parsed[i]![3] ?? "");
  });
  if (units.size < 2 || parsed.some((p) => !p)) return labels;
  let top = 0;
  values.forEach((v, i) => {
    if (Math.abs(v) > Math.abs(values[top])) top = i;
  });
  const unit = parsed[top]![3];
  if (!unit) return labels;
  const div = DIV[unit];
  // Prefix without its sign ("₹", "+₹" → "₹").
  const prefix = parsed[top]![1].replace(/^[+\-−]/, "");
  let dp = 0;
  while (dp < 2 && values.some((v) => Math.abs(Number((v / div).toFixed(dp)) - v / div) > 1e-9)) dp++;
  return values.map((v, i) => (v === 0 ? labels[i] : `${v < 0 ? "−" : ""}${prefix}${Math.abs(v / div).toFixed(dp)}${unit}`));
}

const DURATION_STEPS_MS = [1_000, 5_000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 900_000, 1_800_000, 3_600_000, 7_200_000];

/** Nice ticks for a duration axis. `unitMs` is how many ms one plotted unit is (60 000 when plotting minutes). */
export function durationTicks(min: number, max: number, count = 5, unitMs = 1): { ticks: number[]; min: number; max: number; step: number } {
  if (!isFinite(min) || !isFinite(max) || max <= min) return niceTicks(min, max, count);
  const spanMs = (max - min) * unitMs;
  const stepMs = DURATION_STEPS_MS.find((s) => spanMs / s <= count) ?? niceTicks(0, spanMs, count).step;
  const step = stepMs / unitMs;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step * 1e-6; v += step) ticks.push(Number(v.toFixed(10)));
  return { ticks, min: lo, max: hi, step };
}
