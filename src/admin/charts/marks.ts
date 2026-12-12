/* Mark geometry: bars with a 4px rounded data end and a square baseline. */

/** Vertical bar between baseline y0 and data end y1 (either direction), x..x+w. */
export function vBarPath(x: number, w: number, y0: number, y1: number, r = 4): string {
  const h = Math.abs(y1 - y0);
  if (h < 0.5 || w <= 0) return "";
  const rr = Math.max(0, Math.min(r, w / 2, h));
  if (y1 < y0) {
    // grows up
    return `M${x},${y0}V${y1 + rr}A${rr},${rr} 0 0 1 ${x + rr},${y1}H${x + w - rr}A${rr},${rr} 0 0 1 ${x + w},${y1 + rr}V${y0}Z`;
  }
  return `M${x},${y0}V${y1 - rr}A${rr},${rr} 0 0 0 ${x + rr},${y1}H${x + w - rr}A${rr},${rr} 0 0 0 ${x + w},${y1 - rr}V${y0}Z`;
}

/** Horizontal bar between baseline x0 and data end x1 (either direction), y..y+h. */
export function hBarPath(y: number, h: number, x0: number, x1: number, r = 4): string {
  const w = Math.abs(x1 - x0);
  if (w < 0.5 || h <= 0) return "";
  const rr = Math.max(0, Math.min(r, h / 2, w));
  if (x1 > x0) {
    return `M${x0},${y}H${x1 - rr}A${rr},${rr} 0 0 1 ${x1},${y + rr}V${y + h - rr}A${rr},${rr} 0 0 1 ${x1 - rr},${y + h}H${x0}Z`;
  }
  return `M${x0},${y}H${x1 + rr}A${rr},${rr} 0 0 0 ${x1},${y + rr}V${y + h - rr}A${rr},${rr} 0 0 0 ${x1 + rr},${y + h}H${x0}Z`;
}

/** Plain rect path (interior stacked segments: no rounding). */
export function rectPath(x: number, y: number, w: number, h: number): string {
  if (w <= 0 || h <= 0) return "";
  return `M${x},${y}h${w}v${h}h${-w}Z`;
}

/** Line path through points; nulls break the line. */
export function linePath(pts: { x: number; y: number | null }[]): string {
  let d = "";
  let pen = false;
  for (const p of pts) {
    if (p.y == null || !Number.isFinite(p.y)) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** Closed area path between a line and a baseline (or a lower line); nulls split segments. */
export function areaPath(pts: { x: number; y: number | null; y0?: number | null }[], baseY: number): string {
  let d = "";
  let seg: { x: number; y: number; y0: number }[] = [];
  const flush = () => {
    if (seg.length > 1) {
      d += `M${seg[0].x.toFixed(1)},${seg[0].y.toFixed(1)}`;
      for (let i = 1; i < seg.length; i++) d += `L${seg[i].x.toFixed(1)},${seg[i].y.toFixed(1)}`;
      for (let i = seg.length - 1; i >= 0; i--) d += `L${seg[i].x.toFixed(1)},${seg[i].y0.toFixed(1)}`;
      d += "Z";
    }
    seg = [];
  };
  for (const p of pts) {
    if (p.y == null || !Number.isFinite(p.y) || (p.y0 !== undefined && (p.y0 == null || !Number.isFinite(p.y0)))) {
      flush();
      continue;
    }
    seg.push({ x: p.x, y: p.y, y0: p.y0 ?? baseY });
  }
  flush();
  return d;
}
