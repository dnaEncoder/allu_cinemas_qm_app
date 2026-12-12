/* Vertical crosshair snapped to the nearest x. */
export function Crosshair({ x, y0, y1 }: { x: number | null; y0: number; y1: number }) {
  if (x == null) return null;
  return <line x1={Math.round(x) + 0.5} x2={Math.round(x) + 0.5} y1={y0} y2={y1} style={{ stroke: "var(--fg-3)" }} strokeWidth={1} pointerEvents="none" />;
}
