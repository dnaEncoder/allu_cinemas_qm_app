/* Collision-aware vertical label layout. */
export interface EndLabelItem {
  key: string;
  x: number;
  y: number;
  label: string;
  color: string;
}

export function resolveLabels(items: EndLabelItem[], minGap = 16, top = 0, bottom = Infinity): (EndLabelItem & { ly: number })[] {
  const sorted = [...items].sort((a, b) => a.y - b.y).map((it) => ({ ...it, ly: it.y }));
  for (let i = 1; i < sorted.length; i++) if (sorted[i].ly - sorted[i - 1].ly < minGap) sorted[i].ly = sorted[i - 1].ly + minGap;
  // Pull back inside the bottom edge, then re-space upwards.
  const over = sorted.length ? sorted[sorted.length - 1].ly - bottom : 0;
  if (over > 0) {
    sorted[sorted.length - 1].ly -= over;
    for (let i = sorted.length - 2; i >= 0; i--) if (sorted[i + 1].ly - sorted[i].ly < minGap) sorted[i].ly = sorted[i + 1].ly - minGap;
  }
  for (const s of sorted) s.ly = Math.max(top, s.ly);
  return sorted;
}
