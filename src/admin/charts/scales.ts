/* Scale maths: linear, band, time, sqrt, log and nice ticks. The whole reason no chart library is needed. */
import { clock as clockLabel, dateShort, hourLabel } from "../metrics/format";

export interface LinearScale {
  (v: number): number;
  domain: [number, number];
  range: [number, number];
  invert: (px: number) => number;
}

export function linear(domain: [number, number], range: [number, number]): LinearScale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0 || 1;
  const f = ((v: number) => r0 + ((v - d0) / span) * (r1 - r0)) as LinearScale;
  f.domain = domain;
  f.range = range;
  f.invert = (px: number) => d0 + ((px - r0) / (r1 - r0 || 1)) * span;
  return f;
}

/** Log10 scale (values ≤ 0 clamp to the domain floor). */
export function log(domain: [number, number], range: [number, number]): LinearScale {
  const lo = Math.max(1e-9, domain[0]);
  const hi = Math.max(lo * 10, domain[1]);
  const inner = linear([Math.log10(lo), Math.log10(hi)], range);
  const f = ((v: number) => inner(Math.log10(Math.max(lo, v)))) as LinearScale;
  f.domain = [lo, hi];
  f.range = range;
  f.invert = (px: number) => 10 ** inner.invert(px);
  return f;
}

/** Square-root scale for bubble radii. */
export function sqrt(domain: [number, number], range: [number, number]): (v: number) => number {
  const [d0, d1] = domain;
  const s0 = Math.sqrt(Math.max(0, d0));
  const s1 = Math.sqrt(Math.max(0, d1));
  return (v: number) => {
    if (s1 === s0) return (range[0] + range[1]) / 2;
    return range[0] + ((Math.sqrt(Math.max(0, v)) - s0) / (s1 - s0)) * (range[1] - range[0]);
  };
}

/** Time scale on ms epoch (linear maths with calendar-aware ticks; see timeTicks). */
export const time = linear;

export interface BandScale {
  (key: string): number;
  bandwidth: number;
  step: number;
  keys: string[];
  /** index of key at pixel position */
  indexAt: (px: number) => number;
}

export function band(keys: string[], range: [number, number], paddingInner = 0.3, paddingOuter = 0.15): BandScale {
  const n = keys.length;
  const [r0, r1] = range;
  const total = r1 - r0;
  const step = n > 0 ? total / Math.max(1, n - paddingInner + paddingOuter * 2) : total;
  const bw = step * (1 - paddingInner);
  const start = r0 + step * paddingOuter;
  const idx = new Map(keys.map((k, i) => [k, i]));
  const f = ((key: string) => start + (idx.get(key) ?? 0) * step) as BandScale;
  f.bandwidth = Math.max(0, bw);
  f.step = step;
  f.keys = keys;
  f.indexAt = (px: number) => Math.max(0, Math.min(n - 1, Math.floor((px - start + (step - bw) / 2) / step)));
  return f;
}

/** Clean round tick values covering [min, max]. Returns the extended nice domain too. */
export function niceTicks(min: number, max: number, count = 5): { ticks: number[]; min: number; max: number; step: number } {
  if (!isFinite(min) || !isFinite(max)) return { ticks: [0], min: 0, max: 1, step: 1 };
  if (min === max) {
    if (min === 0) return { ticks: [0, 1], min: 0, max: 1, step: 1 };
    const pad = Math.abs(min) * 0.1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = nice * mag;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step * 1e-6; v += step) ticks.push(Number(v.toFixed(10)));
  return { ticks, min: lo, max: hi, step };
}

/** Ticks for a domain that starts at zero when all data is non-negative (bars always include 0). */
export function niceDomain(values: number[], opts?: { zero?: boolean; count?: number; pad?: number }) {
  const finite = values.filter((v) => Number.isFinite(v));
  let min = finite.length ? Math.min(...finite) : 0;
  let max = finite.length ? Math.max(...finite) : 1;
  if (opts?.zero !== false) {
    min = Math.min(0, min);
    max = Math.max(0, max);
  } else if (opts?.pad) {
    const p = (max - min || Math.abs(max) || 1) * opts.pad;
    min -= p;
    max += p;
  }
  return niceTicks(min, max, opts?.count ?? 5);
}

const HOUR = 3_600_000;
const DAY = 86_400_000;

export interface TimeTick {
  t: number;
  label: string;
}

/** Calendar-aware ticks: hours for ≤2 days, days/weeks up to ~4 months, months beyond. `maxTicks` limits density. */
export function timeTicks(t0: number, t1: number, maxTicks = 8): TimeTick[] {
  const span = t1 - t0;
  if (span <= 0) return [{ t: t0, label: dateShort(t0) }];
  if (span < 2 * HOUR) {
    // Under an hour or two: minute ticks (5, 10, 15, 30 min), labelled as clock times.
    const MIN = 60_000;
    const stepM = [1, 2, 5, 10, 15, 30].find((s) => span / (s * MIN) <= maxTicks) ?? 30;
    const out: TimeTick[] = [];
    for (let t = Math.ceil(t0 / (stepM * MIN)) * stepM * MIN; t <= t1; t += stepM * MIN) out.push({ t, label: clockLabel(t) });
    return out;
  }
  if (span <= 2.2 * DAY) {
    const steps = [1, 2, 3, 4, 6, 12];
    const stepH = steps.find((s) => span / (s * HOUR) <= maxTicks) ?? 12;
    const d = new Date(t0);
    d.setMinutes(0, 0, 0);
    let t = d.getTime();
    if (t < t0) t += HOUR;
    const out: TimeTick[] = [];
    for (; t <= t1; t += HOUR) {
      const h = new Date(t).getHours();
      if (h % stepH === 0) out.push({ t, label: h === 0 ? dateShort(t) : hourLabel(h) });
    }
    return out;
  }
  if (span <= 130 * DAY) {
    const steps = [1, 2, 7, 14, 28];
    const stepD = steps.find((s) => span / (s * DAY) <= maxTicks) ?? 28;
    const d = new Date(t0);
    d.setHours(0, 0, 0, 0);
    let t = d.getTime();
    if (t < t0 - 1) t += DAY;
    const out: TimeTick[] = [];
    // Weekly steps align to Mondays so weekends read as a pattern.
    if (stepD >= 7) while (new Date(t).getDay() !== 1 && t <= t1) t += DAY;
    for (; t <= t1 + 1; ) {
      out.push({ t, label: dateShort(t) });
      const n = new Date(t);
      n.setDate(n.getDate() + stepD);
      t = n.getTime();
    }
    return out;
  }
  const out: TimeTick[] = [];
  const d = new Date(t0);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  if (d.getTime() < t0) d.setMonth(d.getMonth() + 1);
  for (; d.getTime() <= t1; d.setMonth(d.getMonth() + 1)) out.push({ t: d.getTime(), label: dateShort(d.getTime()) });
  return out;
}

/** Thin out labels so neighbours never overlap (keeps first, drops others greedily). */
export function thinTicks<T extends { x: number; w: number }>(ticks: T[], gap = 8): T[] {
  const out: T[] = [];
  let lastRight = -Infinity;
  for (const tk of ticks) {
    const left = tk.x - tk.w / 2;
    if (left >= lastRight + gap) {
      out.push(tk);
      lastRight = tk.x + tk.w / 2;
    }
  }
  return out;
}
