/* Histogram (§7): touching columns with 2px gaps in one hue (slot 1), 4px rounded tops;
   markers as labelled hairlines (e.g. promo minimum spends). Bin hover: range, count, share. */
import { useRef, useState } from "react";
import { ChartFrame } from "./ChartFrame";
import { toClient } from "./svgPoint";
import { ChartTooltip, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { XAxis, YAxis } from "./Axis";
import { linear, niceTicks } from "./scales";
import { tickLabels } from "./ticks";
import { maxTextWidth, textWidth } from "./measure";
import { hoverColor } from "./palette";
import { vBarPath } from "./marks";
import { handleIndexKeys } from "./interaction";
import { count as fmtCount, pct } from "../metrics/format";

export interface HistogramBin {
  from: number;
  to: number;
  count: number;
}

export interface HistogramProps {
  bins: HistogramBin[];
  markers?: { x: number; label: string }[];
  /** Formats bin edges (x). */
  format: (v: number) => string;
  countFormat?: (v: number) => string;
  /** Noun for tooltips ("orders"). */
  noun?: string;
  height: number;
  color?: string;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function Histogram({ bins, markers, format, countFormat = fmtCount, noun = "items", height, color = "var(--viz-1)", tableView, ariaLabel, className }: HistogramProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const total = bins.reduce((a, b) => a + b.count, 0);

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "range", header: "Range" },
          { key: "count", header: "Count", align: "right" },
          { key: "share", header: "Share", align: "right" },
        ]}
        rows={bins.map((b) => ({ range: `${format(b.from)} – ${format(b.to)}`, count: countFormat(b.count), share: total ? pct(b.count / total, 1) : "–" }))}
      />
    );
  }

  const yt = niceTicks(0, Math.max(1, ...bins.map((b) => b.count)), 4);
  const tip = active != null ? bins[active] : null;
  const lo = bins.length ? bins[0].from : 0;
  const hi = bins.length ? bins[bins.length - 1].to : 1;

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      className={className}
      ariaLabel={ariaLabel ?? `Histogram of ${total} ${noun}`}
      onKeyDown={(e) => handleIndexKeys(e, bins.length, active, (i) => {
        setActive(i);
        setAnchor(null);
      })}
      onBlur={() => setActive(null)}
      onPointerLeave={() => {
        setActive(null);
        setAnchor(null);
      }}
    >
      {(width) => {
        const yTickTxt = tickLabels(yt.ticks, countFormat);
        const left = Math.max(28, maxTextWidth(yTickTxt) + 14);
        const right = 10;
        const bottom = 28;
        const sx = linear([lo, hi], [left, width - right]);
        // Stack marker labels in rows so they never overlap.
        const rowsRight: number[] = [];
        const mk = [...(markers ?? [])]
          .sort((a, b) => a.x - b.x)
          .map((m) => {
            const px = sx(m.x);
            const w = textWidth(m.label, 12, 600);
            const cx = Math.max(w / 2 + 2, Math.min(width - w / 2 - 2, px));
            let row = rowsRight.findIndex((r) => cx - w / 2 >= r + 8);
            if (row < 0) {
              row = rowsRight.length;
              rowsRight.push(-Infinity);
            }
            rowsRight[row] = cx + w / 2;
            return { ...m, px, cx, row };
          });
        const top = mk.length ? 10 + rowsRight.length * 15 : 10;
        const sy = linear([0, yt.max], [height - bottom, top]);
        const edges = bins.map((b) => b.from).concat(hi);
        const xTicks = edges.map((v) => ({ x: sx(v), label: format(v) }));
        let tipAnchor: { x: number; y: number } | null = null;
        return (
          <>
            <YAxis ticks={yt.ticks.map((v, i) => ({ value: v, y: sy(v), label: yTickTxt[i] }))} x0={left} x1={width - right} />
            <XAxis ticks={xTicks} y={height - bottom} x0={left} x1={width - right} width={width} />
            {bins.map((b, i) => {
              const x = sx(b.from) + 1;
              const w = Math.max(1, sx(b.to) - sx(b.from) - 2);
              const y1 = sy(b.count);
              if (active === i) tipAnchor = { x: x + w / 2, y: y1 };
              return (
                <g
                  key={i}
                  onPointerMove={(e) => {
                    setActive(i);
                    setAnchor({ x: e.clientX, y: e.clientY });
                  }}
                >
                  <rect x={x - 1} y={top} width={w + 2} height={height - bottom - top} fill="transparent" />
                  <path className="adm-anim" d={vBarPath(x, w, sy(0), y1)} style={{ fill: active === i ? hoverColor(color) : color }} />
                </g>
              );
            })}
            {/* Marker lines first, then haloed labels over them, so a lower-row label never wears a line. */}
            {mk.map((m, i) => (
              <line key={`ml${i}`} x1={m.px} x2={m.px} y1={16 + m.row * 15} y2={height - bottom} style={{ stroke: "var(--fg-2)" }} strokeWidth={1} pointerEvents="none" />
            ))}
            {mk.map((m, i) => (
              <text key={`mt${i}`} className="adm-label" x={m.cx} y={12 + m.row * 15} textAnchor="middle" pointerEvents="none" style={{ fill: "var(--fg-2)", paintOrder: "stroke", stroke: "var(--viz-surface)", strokeWidth: 4, strokeLinejoin: "round" }}>
                {m.label}
              </text>
            ))}
            <ChartTooltip anchor={tip ? anchor ?? (tipAnchor ? toClient(svgRef.current, (tipAnchor as { x: number; y: number }).x, (tipAnchor as { x: number; y: number }).y) : null) : null}>
              {tip && (
                <>
                  <TipTitle>
                    {format(tip.from)} – {format(tip.to)}
                  </TipTitle>
                  <TipRow color={color} swatch="rect" value={countFormat(tip.count)} label={noun} sub={total ? pct(tip.count / total, 1) : undefined} />
                </>
              )}
            </ChartTooltip>
          </>
        );
      }}
    </ChartFrame>
  );
}
