/* Annotation: a hairline across the plot with a small pin on the top edge. */
export function Annotation({ x, y0, y1, label, active, onHover }: { x: number; y0: number; y1: number; label: string; active?: boolean; onHover?: (on: boolean) => void }) {
  return (
    <g>
      <line x1={Math.round(x) + 0.5} x2={Math.round(x) + 0.5} y1={y0} y2={y1} style={{ stroke: "var(--fg-3)", strokeOpacity: active ? 0.9 : 0.45 }} strokeWidth={1} pointerEvents="none" />
      <circle cx={x} cy={y0} r={active ? 4.5 : 3.5} style={{ fill: "var(--fg-2)", stroke: "var(--viz-surface)" }} strokeWidth={2} pointerEvents="none" />
      {/* generous hit target for the pin */}
      <circle cx={x} cy={y0} r={12} fill="transparent" onPointerEnter={() => onHover?.(true)} onPointerLeave={() => onHover?.(false)}>
        <title>{label}</title>
      </circle>
    </g>
  );
}
