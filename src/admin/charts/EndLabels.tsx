/* Direct labels at line ends, collision-aware: labels are pushed apart vertically and
   joined to their line end with a thin leader when displaced. */
import { resolveLabels, type EndLabelItem } from "./labelLayout";

export function EndLabels({ items, top = 6, bottom, gap = 10 }: { items: EndLabelItem[]; top?: number; bottom: number; gap?: number }) {
  const placed = resolveLabels(items, 16, top, bottom);
  return (
    <g pointerEvents="none">
      {placed.map((p) => {
        const moved = Math.abs(p.ly - p.y) > 2;
        return (
          <g key={p.key}>
            {moved && <path d={`M${p.x + 5},${p.y}L${p.x + gap - 2},${p.ly}`} fill="none" style={{ stroke: "var(--fg-3)" }} strokeWidth={1} />}
            <text className="adm-label" x={p.x + gap} y={p.ly} dominantBaseline="central">
              {p.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}
