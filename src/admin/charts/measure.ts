/* Text measurement for label fitting (never clip a label: measure first). */
let ctx: CanvasRenderingContext2D | null = null;
const cache = new Map<string, number>();

const FAMILY = '"Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif';

/** Width in px of `text` at `size` px and `weight` in Inter. Falls back to a conservative estimate. */
export function textWidth(text: string, size = 12, weight = 500): number {
  const key = `${size}|${weight}|${text}`;
  const hit = cache.get(key);
  if (hit != null) return hit;
  let w: number;
  try {
    if (!ctx && typeof document !== "undefined") ctx = document.createElement("canvas").getContext("2d");
    if (ctx) {
      ctx.font = `${weight} ${size}px ${FAMILY}`;
      w = ctx.measureText(text).width;
    } else w = text.length * size * 0.6;
  } catch {
    w = text.length * size * 0.6;
  }
  // Inter can load after the first measurement; pad slightly so nothing clips.
  w = Math.ceil(w * 1.04 + 1);
  if (cache.size > 4000) cache.clear();
  cache.set(key, w);
  return w;
}

/** Max width over labels. */
export function maxTextWidth(labels: string[], size = 12, weight = 500): number {
  let m = 0;
  for (const l of labels) m = Math.max(m, textWidth(l, size, weight));
  return m;
}

/** Truncate with an ellipsis to fit `max` px (used only where a tooltip/table carries the full text). */
export function fitText(text: string, max: number, size = 12, weight = 500): string {
  if (textWidth(text, size, weight) <= max) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (textWidth(text.slice(0, mid) + "…", size, weight) <= max) lo = mid;
    else hi = mid - 1;
  }
  return lo <= 0 ? "" : text.slice(0, lo) + "…";
}
