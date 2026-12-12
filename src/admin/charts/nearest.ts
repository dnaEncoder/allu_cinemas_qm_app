/* Nearest-point search with uniform grid bucketing, so the pointer never has to land on a dot. */
export interface NearestIndex {
  find: (x: number, y: number, maxDist?: number) => number;
}

export function buildNearest(points: { x: number; y: number; hidden?: boolean }[], cell = 32): NearestIndex {
  const grid = new Map<string, number[]>();
  points.forEach((p, i) => {
    if (p.hidden || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    const k = `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`;
    const arr = grid.get(k);
    if (arr) arr.push(i);
    else grid.set(k, [i]);
  });
  return {
    find(x, y, maxDist = 32) {
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      const reach = Math.ceil(maxDist / cell);
      let best = -1;
      let bestD = maxDist * maxDist;
      for (let gx = cx - reach; gx <= cx + reach; gx++)
        for (let gy = cy - reach; gy <= cy + reach; gy++) {
          const arr = grid.get(`${gx}:${gy}`);
          if (!arr) continue;
          for (const i of arr) {
            const dx = points[i].x - x;
            const dy = points[i].y - y;
            const d = dx * dx + dy * dy;
            if (d <= bestD) {
              bestD = d;
              best = i;
            }
          }
        }
      return best;
    },
  };
}

/** Index of the nearest x in a sorted array (binary search). */
export function nearestX(xs: number[], x: number): number {
  if (xs.length === 0) return -1;
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < x) lo = mid;
    else hi = mid;
  }
  return Math.abs(xs[lo] - x) <= Math.abs(xs[hi] - x) ? lo : hi;
}
