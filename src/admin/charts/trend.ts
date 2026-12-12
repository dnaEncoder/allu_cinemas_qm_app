/* Least squares and Pearson r for trend lines and insight strips. */
export interface Fit {
  slope: number;
  intercept: number;
  r: number;
  n: number;
}

export function leastSquares(xs: number[], ys: number[]): Fit | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    const y = ys[i];
    sx += x;
    sy += y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
  }
  const vx = n * sxx - sx * sx;
  const vy = n * syy - sy * sy;
  if (vx === 0) return null;
  const slope = (n * sxy - sx * sy) / vx;
  const intercept = (sy - slope * sx) / n;
  const r = vy === 0 ? 0 : (n * sxy - sx * sy) / Math.sqrt(vx * vy);
  return { slope, intercept, r, n };
}

/** Plain words for |r|: <0.2 "no clear", <0.4 "weak", <0.7 "moderate", else "strong". */
export function rWords(r: number): "no clear" | "weak" | "moderate" | "strong" {
  const a = Math.abs(r);
  return a < 0.2 ? "no clear" : a < 0.4 ? "weak" : a < 0.7 ? "moderate" : "strong";
}

/** Median of numbers (ignores non-finite). */
export function median(vals: number[]): number | null {
  const v = vals.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
