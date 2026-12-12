/* Axes and gridlines: hairline solid gridlines in --viz-grid (horizontal by default),
   a baseline in --viz-axis, ticks in caption size with tabular figures in fg-2. */
import { textWidth } from "./measure";
import { thinTicks } from "./scales";

export interface YTick {
  value: number;
  y: number;
  label: string;
}

/** Horizontal gridlines with right-aligned y labels left of x0. `labels={false}` keeps the grid only. */
export function YAxis({ ticks, x0, x1, labels = true, zeroY }: { ticks: YTick[]; x0: number; x1: number; labels?: boolean; zeroY?: number }) {
  return (
    <g aria-hidden>
      {ticks.map((t) => (
        <line key={`g${t.value}`} x1={x0} x2={x1} y1={Math.round(t.y) + 0.5} y2={Math.round(t.y) + 0.5} style={{ stroke: "var(--viz-grid)" }} strokeWidth={1} />
      ))}
      {zeroY != null && <line x1={x0} x2={x1} y1={Math.round(zeroY) + 0.5} y2={Math.round(zeroY) + 0.5} style={{ stroke: "var(--viz-axis)" }} strokeWidth={1} />}
      {labels &&
        ticks.map((t) => (
          <text key={`l${t.value}`} className="adm-tick" x={x0 - 8} y={t.y} textAnchor="end" dominantBaseline="central">
            {t.label}
          </text>
        ))}
    </g>
  );
}

export interface XTick {
  x: number;
  label: string;
}

/** Baseline + bottom tick labels, thinned so neighbours never collide and clamped inside [0, width]. */
export function XAxis({ ticks, y, x0, x1, width, baseline = true, gridTop }: { ticks: XTick[]; y: number; x0: number; x1: number; width: number; baseline?: boolean; gridTop?: number }) {
  // Clamp each label inside [0, width] first, then thin on the clamped positions so an edge
  // label pulled inwards can never land on its neighbour.
  const measured = ticks.map((t) => {
    const w = textWidth(t.label, 12, 500);
    return { ...t, tx: t.x, w, x: Math.max(w / 2 + 1, Math.min(width - w / 2 - 1, t.x)) };
  });
  const shown = thinTicks(measured, 10).map((t) => ({ ...t, cx: t.x, x: t.tx }));
  return (
    <g aria-hidden>
      {gridTop != null &&
        shown.map((t) => (
          <line key={`v${t.x}`} x1={Math.round(t.x) + 0.5} x2={Math.round(t.x) + 0.5} y1={gridTop} y2={y} style={{ stroke: "var(--viz-grid)" }} />
        ))}
      {baseline && <line x1={x0} x2={x1} y1={Math.round(y) + 0.5} y2={Math.round(y) + 0.5} style={{ stroke: "var(--viz-axis)" }} strokeWidth={1} />}
      {shown.map((t) => {
        return (
          <text key={`t${t.x}`} className="adm-tick" x={t.cx} y={y + 16} textAnchor="middle">
            {t.label}
          </text>
        );
      })}
    </g>
  );
}

/** Vertical gridlines + left value labels for horizontal-bar charts (value axis at the bottom). */
export function GridLines({ xs, y0, y1 }: { xs: number[]; y0: number; y1: number }) {
  return (
    <g aria-hidden>
      {xs.map((x) => (
        <line key={x} x1={Math.round(x) + 0.5} x2={Math.round(x) + 0.5} y1={y0} y2={y1} style={{ stroke: "var(--viz-grid)" }} />
      ))}
    </g>
  );
}

/** Rotated axis title (Scatter shows axis titles; other forms rely on the card title). */
export function AxisTitle({ x, y, label, vertical }: { x: number; y: number; label: string; vertical?: boolean }) {
  return (
    <text
      className="adm-tick"
      x={x}
      y={y}
      textAnchor="middle"
      transform={vertical ? `rotate(-90 ${x} ${y})` : undefined}
      style={{ fontWeight: 600, fill: "var(--fg-2)" }}
    >
      {label}
    </text>
  );
}
