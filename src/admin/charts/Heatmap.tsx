/* Heatmap (§7): rounded-2 cells with a 2px gap; values printed when a cell is ≥ 36px wide, in ink chosen
   by the cell's luminance; null cells hatched neutral; a ScaleLegend is always present.
   Hover: per-cell tooltip; the hovered cell is outlined 2px fg and its row/column headers turn bold. */
import { useMemo, useRef, useState } from "react";
import { useDisplay } from "../state/theme";
import { ChartFrame } from "./ChartFrame";
import { toClient } from "./svgPoint";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { ScaleLegend } from "./ScaleLegend";
import { fitText, maxTextWidth, textWidth } from "./measure";
import { DIVERGING_STOPS, divergingColor, divergingStep, inkForDiverging, inkForSeq, seqColor, seqColors, seqStep, type HeatScale } from "./palette";
import { HATCH_NULL } from "./hatch";
import { relDeltaText } from "./interaction";

export interface HeatCell {
  row: string;
  col: string;
  value: number | null;
  compare?: number | null;
  note?: string;
}

export interface HeatmapProps {
  rows: { key: string; label: string }[];
  cols: { key: string; label: string }[];
  cells: HeatCell[];
  scale: HeatScale;
  /** Diverging midpoint (e.g. the target). Default 0. */
  mid?: number;
  /** Fix the colour domain (otherwise min/max of the data). */
  domain?: [number, number];
  showValues?: boolean | "auto";
  valueFormat: (v: number) => string;
  onSelect?: (row: string, col: string) => void;
  /** Row height in px (default 28). Total height = rows × rowHeight + column header band. */
  rowHeight?: number;
  legendLabel?: string;
  compareLabel?: string;
  selected?: { row: string; col: string } | null;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

const GAP = 2;

export function Heatmap(props: HeatmapProps) {
  const { rows, cols, cells, scale, mid = 0, domain, showValues = "auto", valueFormat, onSelect, rowHeight = 28, legendLabel, compareLabel = "Compare", selected, tableView, ariaLabel, className } = props;
  const theme = useDisplay((s) => s.theme);
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);

  const map = useMemo(() => new Map(cells.map((c) => [`${c.row}|${c.col}`, c])), [cells]);
  const vals = cells.map((c) => c.value).filter((v): v is number => v != null && Number.isFinite(v));
  const lo = domain?.[0] ?? (vals.length ? Math.min(...vals) : 0);
  const hi = domain?.[1] ?? (vals.length ? Math.max(...vals) : 1);
  const dev = Math.max(Math.abs(hi - mid), Math.abs(lo - mid)) || 1;

  const fillFor = (v: number) => {
    if (scale === "diverging") return { fill: divergingColor((v - mid) / dev), ink: inkForDiverging(divergingStep((v - mid) / dev), theme) };
    const t = hi === lo ? 0.5 : (v - lo) / (hi - lo);
    return { fill: seqColor(scale, t), ink: inkForSeq(scale, seqStep(t), theme) };
  };

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[{ key: "__row", header: "" }, ...cols.map((c) => ({ key: c.key, header: c.label, align: "right" as const }))]}
        rows={rows.map((r) => {
          const o: Record<string, unknown> = { __row: r.label };
          for (const c of cols) {
            const cell = map.get(`${r.key}|${c.key}`);
            o[c.key] = cell?.value == null ? "–" : valueFormat(cell.value);
          }
          return o;
        })}
      />
    );
  }

  const header = 22;
  const height = rows.length * rowHeight + header + 4;
  const hc = hover ? map.get(`${rows[hover.r].key}|${cols[hover.c].key}`) : null;
  const legend = (
    <ScaleLegend
      className="mt-2"
      label={legendLabel}
      colors={scale === "diverging" ? DIVERGING_STOPS : seqColors(scale)}
      min={valueFormat(lo)}
      max={valueFormat(hi)}
      mid={scale === "diverging" ? valueFormat(mid) : undefined}
    />
  );

  return (
    <div className={className}>
      <ChartFrame
        ref={svgRef}
        height={height}
        ariaLabel={ariaLabel ?? `Heatmap, ${rows.length} rows by ${cols.length} columns`}
        onKeyDown={(e) => {
          const cur = hover ?? { r: 0, c: -1 };
          let next = { ...cur };
          if (e.key === "ArrowRight") next.c = Math.min(cols.length - 1, cur.c + 1);
          else if (e.key === "ArrowLeft") next.c = Math.max(0, cur.c - 1);
          else if (e.key === "ArrowDown") next.r = Math.min(rows.length - 1, cur.r + 1);
          else if (e.key === "ArrowUp") next.r = Math.max(0, cur.r - 1);
          else if (e.key === "Escape") {
            setHover(null);
            setAnchor(null);
            return;
          } else if ((e.key === "Enter" || e.key === " ") && hover && onSelect) {
            e.preventDefault();
            onSelect(rows[hover.r].key, cols[hover.c].key);
            return;
          } else return;
          e.preventDefault();
          if (next.c < 0) next = { r: next.r, c: 0 };
          setHover(next);
          setAnchor(null);
        }}
        onBlur={() => {
          setHover(null);
          setAnchor(null);
        }}
        onPointerLeave={() => {
          setHover(null);
          setAnchor(null);
        }}
      >
        {(width) => {
          const labelW = Math.min(width * 0.3, Math.max(40, maxTextWidth(rows.map((r) => r.label)) + 12));
          const x0 = labelW;
          const cw = (width - x0 - 4) / Math.max(1, cols.length);
          const print = showValues === true || (showValues === "auto" && cw >= 36);
          const colLabels = cols.map((c) => ({ ...c, w: textWidth(c.label) }));
          const every = Math.max(1, Math.ceil(Math.max(...colLabels.map((c) => c.w), 1) / Math.max(1, cw - 4)));
          let cellAnchor: { x: number; y: number } | null = null;
          return (
            <>
              {colLabels.map((c, ci) =>
                ci % every === 0 ? (
                  <text key={c.key} className="adm-tick" {...edgeAnchor(x0 + ci * cw + cw / 2, c.w, x0, width)} y={14} style={hover?.c === ci ? { fill: "var(--fg)", fontWeight: 650 } : undefined}>
                    {c.label}
                  </text>
                ) : null,
              )}
              {rows.map((r, ri) => (
                <text key={r.key} className="adm-tick" x={x0 - 8} y={header + ri * rowHeight + rowHeight / 2} textAnchor="end" dominantBaseline="central" style={hover?.r === ri ? { fill: "var(--fg)", fontWeight: 650 } : undefined}>
                  {fitText(r.label, labelW - 12)}
                </text>
              ))}
              {rows.map((r, ri) =>
                cols.map((c, ci) => {
                  const cell = map.get(`${r.key}|${c.key}`);
                  const x = x0 + ci * cw + GAP / 2;
                  const y = header + ri * rowHeight + GAP / 2;
                  const w = Math.max(1, cw - GAP);
                  const h = rowHeight - GAP;
                  const v = cell?.value;
                  const f = v != null && Number.isFinite(v) ? fillFor(v) : null;
                  const isHover = hover?.r === ri && hover?.c === ci;
                  const isSel = selected?.row === r.key && selected?.col === c.key;
                  if (isHover) cellAnchor = { x: x + w / 2, y };
                  const label = v != null && print ? fitValue(valueFormat(v), w - 6) : null;
                  return (
                    <g
                      key={`${r.key}|${c.key}`}
                      onPointerMove={(e) => {
                        setHover({ r: ri, c: ci });
                        setAnchor({ x: e.clientX, y: e.clientY });
                      }}
                      onClick={onSelect ? () => onSelect(r.key, c.key) : undefined}
                      style={{ cursor: onSelect ? "pointer" : undefined }}
                    >
                      <rect className="adm-anim" x={x} y={y} width={w} height={h} rx={2} style={{ fill: f ? f.fill : `url(#${HATCH_NULL})` }} />
                      {label && (
                        <text x={x + w / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="central" className="adm-tick" style={{ fill: f!.ink, fontWeight: 600 }}>
                          {label}
                        </text>
                      )}
                      {(isHover || isSel) && <rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} rx={2} fill="none" style={{ stroke: isSel ? "var(--mark)" : "var(--fg)" }} strokeWidth={2} pointerEvents="none" />}
                    </g>
                  );
                }),
              )}
              <ChartTooltip anchor={hover ? anchor ?? (cellAnchor ? toClient(svgRef.current, (cellAnchor as { x: number; y: number }).x, (cellAnchor as { x: number; y: number }).y) : null) : null}>
                {hover && (
                  <>
                    <TipTitle>
                      {rows[hover.r].label} · {cols[hover.c].label}
                    </TipTitle>
                    <TipRow swatch="rect" color={hc?.value != null ? fillFor(hc.value).fill : "var(--surface-muted)"} value={hc?.value == null ? "No data" : valueFormat(hc.value)} />
                    {hc?.compare != null && (
                      <TipNote>
                        {compareLabel}: <span className="tnum text-fg">{valueFormat(hc.compare)}</span>
                        {relDeltaText(hc.value, hc.compare) && <> · {relDeltaText(hc.value, hc.compare)}</>}
                      </TipNote>
                    )}
                    {hc?.note && <TipNote>{hc.note}</TipNote>}
                  </>
                )}
              </ChartTooltip>
            </>
          );
        }}
      </ChartFrame>
      {legend}
    </div>
  );
}

/** Centre a column label on its cell, but keep it inside [lo, hi] at the plot edges. */
function edgeAnchor(cx: number, w: number, lo: number, hi: number): { x: number; textAnchor: "start" | "middle" | "end" } {
  if (cx + w / 2 > hi) return { x: hi, textAnchor: "end" };
  if (cx - w / 2 < lo) return { x: lo, textAnchor: "start" };
  return { x: cx, textAnchor: "middle" };
}

/** A cell value that fits: the formatted label, else the same label with its decimals dropped
    (10.2K → 10K; the tooltip keeps the exact value), else nothing. */
function fitValue(label: string, max: number): string | null {
  if (textWidth(label, 12, 600) <= max) return label;
  const short = label.replace(/\.\d+/, "");
  return short !== label && textWidth(short, 12, 600) <= max ? short : null;
}
