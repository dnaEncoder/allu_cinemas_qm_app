/* FloorPlan (§7): a schematic lobby plan on the plot well. Zone outlines 1px fg-3, outer walls heavier;
   heat cells as rounded squares in the gold sequential ramp (gold light on a dark floor), clipped to the plan;
   zone labels direct in text tokens; a scale legend and a "Schematic, not to scale" note.
   Zone hover: 2px fg outline + tooltip; linked with the page's zone table through activeZone / onZone. */
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useDisplay } from "../state/theme";
import { ChartFrame } from "./ChartFrame";
import { ChartTooltip, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { ScaleLegend } from "./ScaleLegend";
import { inkForSeq, seqColor, seqColors, seqStep } from "./palette";
import { textWidth } from "./measure";

export interface FloorZone {
  id: string;
  label: string;
  /** SVG path in grid units (cols × rows). */
  path: string;
  /** Label anchor in grid units. */
  labelAt: [number, number];
  /** Bounding rect [x0, y0, x1, y1] in grid units; lets a label too wide for a narrow zone turn vertical. */
  rect?: [number, number, number, number];
}

export interface FloorPlanProps {
  zones: FloorZone[];
  /** Grid size (default 40 × 24). */
  cols?: number;
  rows?: number;
  /** Person-seconds per cell, row-major (index = row × cols + col). */
  heat?: { cells: ArrayLike<number>; max?: number };
  /** Per-zone figure for occupancy / dwell modes. */
  values?: Partial<Record<string, number>>;
  mode: "heat" | "occupancy" | "dwell";
  activeZone?: string | null;
  onZone?: (id: string | null) => void;
  valueFormat?: (v: number) => string;
  /** Custom zone tooltip body. */
  zoneTooltip?: (id: string) => ReactNode;
  /** Outer wall outline (grid units). Defaults to the union of zone outlines. */
  walls?: string;
  height: number;
  legendLabel?: string;
  note?: string;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function FloorPlan({
  zones,
  cols = 40,
  rows = 24,
  heat,
  values,
  mode,
  activeZone,
  onZone,
  valueFormat = (v) => Math.round(v).toLocaleString("en-IN"),
  zoneTooltip,
  walls,
  height,
  legendLabel,
  note = "Schematic, not to scale",
  tableView,
  ariaLabel,
  className,
}: FloorPlanProps) {
  const theme = useDisplay((s) => s.theme);
  const svgRef = useRef<SVGSVGElement>(null);
  const clipId = `adm-fp-${useId().replace(/:/g, "")}`;
  const [hover, setHover] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const heatMax = useMemo(() => {
    if (!heat) return 0;
    if (heat.max != null) return heat.max;
    let m = 0;
    for (let i = 0; i < heat.cells.length; i++) m = Math.max(m, heat.cells[i]);
    return m;
  }, [heat]);
  const valMax = values ? Math.max(0, ...Object.values(values).map((v) => v ?? 0)) : 0;

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "zone", header: "Zone" },
          { key: "value", header: mode === "dwell" ? "Dwell" : mode === "occupancy" ? "Occupancy" : "Value", align: "right" },
        ]}
        rows={zones.map((z) => ({ zone: z.label, value: values?.[z.id] != null ? valueFormat(values[z.id]!) : "–" }))}
      />
    );
  }

  const focusZone = hover ?? activeZone ?? null;
  const legend =
    mode === "heat" ? (
      <ScaleLegend colors={seqColors("seq-b")} min="Quiet" max="Busy" label={legendLabel ?? "Person-seconds"} />
    ) : (
      <ScaleLegend colors={seqColors("seq-b")} min={valueFormat(0)} max={valueFormat(valMax)} label={legendLabel ?? (mode === "dwell" ? "Median dwell" : "Mean occupancy")} />
    );

  return (
    <div className={className}>
      <ChartFrame
        ref={svgRef}
        height={height}
        ariaLabel={ariaLabel ?? `Lobby floor plan, ${mode} view`}
        onKeyDown={(e) => {
          const i = focusZone ? zones.findIndex((z) => z.id === focusZone) : -1;
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const n = e.key === "ArrowRight" ? (i + 1) % zones.length : (i - 1 + zones.length) % zones.length;
            setHover(zones[n].id);
            const r = svgRef.current?.getBoundingClientRect();
            if (r) setAnchor({ x: r.left + r.width / 2, y: r.top + 20 });
          } else if (e.key === "Enter" && focusZone) onZone?.(focusZone === activeZone ? null : focusZone);
          else if (e.key === "Escape") {
            setHover(null);
            onZone?.(null);
          }
        }}
        onBlur={() => setHover(null)}
        onPointerLeave={() => {
          setHover(null);
          setAnchor(null);
        }}
      >
        {(width) => {
          const s = Math.min((width - 16) / cols, (height - 16) / rows);
          const ox = (width - cols * s) / 2;
          const oy = (height - rows * s) / 2;
          const cell = s * 0.84;
          const heatCells: ReactNode[] = [];
          if (mode === "heat" && heat && heatMax > 0) {
            for (let r = 0; r < rows; r++)
              for (let c = 0; c < cols; c++) {
                const v = heat.cells[r * cols + c] ?? 0;
                if (v <= heatMax * 0.02) continue;
                heatCells.push(
                  <rect key={`${r}-${c}`} x={c * s + (s - cell) / 2} y={r * s + (s - cell) / 2} width={cell} height={cell} rx={Math.min(3, cell / 4)} style={{ fill: seqColor("seq-b", v / heatMax) }} />,
                );
              }
          }
          return (
            <g transform={`translate(${ox},${oy})`}>
              <defs>
                <clipPath id={clipId} transform={`scale(${s})`}>
                  {zones.map((z) => (
                    <path key={z.id} d={z.path} />
                  ))}
                </clipPath>
              </defs>
              {zones.map((z) => {
                const v = values?.[z.id];
                const fill = mode !== "heat" && v != null && valMax > 0 ? seqColor("seq-b", v / valMax) : "var(--viz-surface)";
                return (
                  <path
                    key={z.id}
                    d={z.path}
                    transform={`scale(${s})`}
                    className="adm-anim"
                    style={{ fill, stroke: "var(--fg-3)", cursor: onZone ? "pointer" : undefined }}
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                    onPointerMove={(e) => {
                      setHover(z.id);
                      setAnchor({ x: e.clientX, y: e.clientY });
                    }}
                    onClick={onZone ? () => onZone(activeZone === z.id ? null : z.id) : undefined}
                  />
                );
              })}
              <g clipPath={`url(#${clipId})`} pointerEvents="none">
                {heatCells}
              </g>
              {walls && <path d={walls} transform={`scale(${s})`} fill="none" style={{ stroke: "var(--fg-2)" }} strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
              {focusZone &&
                zones
                  .filter((z) => z.id === focusZone)
                  .map((z) => (
                    <path key="hl" d={z.path} transform={`scale(${s})`} fill="none" style={{ stroke: activeZone === z.id && !hover ? "var(--mark)" : "var(--fg)" }} strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                  ))}
              {(() => {
                // Greedy label placement: the active zone wins, then zones in order; a label that
                // would collide is left to the tooltip and the table view.
                const boxes: { x: number; y: number; w: number; h: number }[] = [];
                const order = [...zones].sort((a, b) => (b.id === activeZone ? 1 : 0) - (a.id === activeZone ? 1 : 0));
                const shown = new Set<string>();
                for (const z of order) {
                  const hasVal = mode !== "heat" && values?.[z.id] != null;
                  const w = Math.max(textWidth(z.label, 12, 600), hasVal ? textWidth(valueFormat(values![z.id]!), 12, 600) : 0) + 4;
                  const h = hasVal ? 32 : 16;
                  // A label wider than its zone but shorter than it turns vertical (the narrow counter).
                  const rot = vertical(z, w, s);
                  const box = rot ? { x: z.labelAt[0] * s - h / 2, y: z.labelAt[1] * s - w / 2, w: h, h: w } : { x: z.labelAt[0] * s - w / 2, y: z.labelAt[1] * s - h / 2, w, h };
                  if (boxes.some((q) => !(box.x + box.w < q.x || q.x + q.w < box.x || box.y + box.h < q.y || q.y + q.h < box.y))) continue;
                  boxes.push(box);
                  shown.add(z.id);
                }
                return zones.filter((z) => shown.has(z.id));
              })().map((z) => {
                const v = values?.[z.id];
                const inFill = mode !== "heat" && v != null && valMax > 0;
                const ink = inFill ? inkForSeq("seq-b", seqStep(v! / valMax), theme) : "var(--fg)";
                const lx = z.labelAt[0] * s;
                const ly = z.labelAt[1] * s;
                const showVal = mode !== "heat" && v != null;
                return (
                  <g key={`l${z.id}`} pointerEvents="none" transform={vertical(z, Math.max(textWidth(z.label, 12, 600), showVal ? textWidth(valueFormat(v!), 12, 600) : 0) + 4, s) ? `rotate(-90 ${lx} ${ly})` : undefined}>
                    <text
                      x={lx}
                      y={ly - (showVal ? 7 : 0)}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="adm-label"
                      style={inFill ? { fill: ink } : { paintOrder: "stroke", stroke: "var(--viz-surface)", strokeWidth: 4, strokeLinejoin: "round" }}
                    >
                      {z.label}
                    </text>
                    {showVal && (
                      <text x={lx} y={ly + 9} textAnchor="middle" dominantBaseline="central" className="adm-tick" style={{ fill: inFill ? ink : "var(--fg-2)", fontWeight: 600 }}>
                        {valueFormat(v!)}
                      </text>
                    )}
                  </g>
                );
              })}
              <ChartTooltip anchor={hover ? anchor : null}>
                {hover && (
                  <>
                    <TipTitle>{zones.find((z) => z.id === hover)?.label}</TipTitle>
                    {zoneTooltip ? zoneTooltip(hover) : values?.[hover] != null ? <TipRow swatch="none" value={valueFormat(values[hover]!)} label={mode === "dwell" ? "median dwell" : "mean occupancy"} /> : <TipRow swatch="none" value="No reading" muted />}
                  </>
                )}
              </ChartTooltip>
            </g>
          );
        }}
      </ChartFrame>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {legend}
        <span className="text-caption text-fg-3">{note}</span>
      </div>
    </div>
  );
}

function vertical(z: { rect?: [number, number, number, number] }, labelW: number, s: number): boolean {
  if (!z.rect) return false;
  const zw = (z.rect[2] - z.rect[0]) * s;
  const zh = (z.rect[3] - z.rect[1]) * s;
  return labelW > zw - 4 && zh > zw && labelW <= zh - 8;
}
