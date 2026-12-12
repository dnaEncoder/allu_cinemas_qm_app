/* LineChart (§7): 2px lines, optional area for a single series, ghost compare series (1.5px --viz-ghost),
   p90 band, annotations (hairline + pin), shaded windows (6% fg), target line, collision-aware end labels.
   Hover: crosshair snapped to the nearest x, one tooltip listing every series. Shift-drag brushes a range. */
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { dateWithDay, clock } from "../metrics/format";
import { ChartFrame } from "./ChartFrame";
import { localPoint, toClient } from "./svgPoint";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { YAxis, XAxis } from "./Axis";
import { Legend, type LegendItem } from "./Legend";
import { useIsolate } from "./isolate";
import { Crosshair } from "./Crosshair";
import { EndLabels } from "./EndLabels";
import { Annotation } from "./Annotation";
import { areaPath, linePath } from "./marks";
import { linear, niceTicks, timeTicks } from "./scales";
import { tickLabels } from "./ticks";
import { maxTextWidth, textWidth } from "./measure";
import { nearestX } from "./nearest";
import { areaColor, colorFor, slotColor, type Dimension } from "./palette";

export interface LinePoint {
  t: number;
  v: number | null;
}

export interface LineSeries {
  key: string;
  label: string;
  points: LinePoint[];
  /** Compare-period series: 1.5px --viz-ghost line behind the main series. */
  ghost?: boolean;
  /** Explicit CSS colour. Otherwise from `dimension` (slotFor), else slots in order. */
  color?: string;
  /** From this t onward the line is a projection (thinner, dashed). */
  projectFrom?: number;
}

export interface LineChartProps {
  series: LineSeries[];
  x?: "time" | "linear";
  yFormat: (v: number) => string;
  /** Axis tick labels for y (defaults to yFormat). */
  yTickFormat?: (v: number) => string;
  /** Labels x values in tooltips/table (and axis when x="linear"). Default: date, or clock for sub-day spans. */
  xFormat?: (t: number) => string;
  area?: boolean;
  band?: { t: number; lo: number | null; hi: number | null }[];
  bandLabel?: string;
  annotations?: { t: number; label: string; kind?: string }[];
  shade?: { from: number; to: number; label?: string }[];
  target?: number;
  targetLabel?: string;
  endLabels?: boolean;
  onBrush?: (from: number, to: number) => void;
  height: number;
  dimension?: Dimension;
  yDomain?: [number, number];
  /** Include zero in the y domain. Default: auto (when the data sits reasonably close to zero). */
  zero?: boolean;
  /** Controlled crosshair (SmallMultiples syncCrosshair). */
  hoverT?: number | null;
  onHoverT?: (t: number | null) => void;
  hideYLabels?: boolean;
  /** Fixed left margin (px), so stacked charts share one plot edge. Default: fits the y labels. */
  marginLeft?: number;
  /** Hide the x labels (stacked panels share one axis). */
  hideXLabels?: boolean;
  legend?: boolean;
  tableView?: boolean;
  ariaLabel?: string;
  /** Label used for ghost rows in the tooltip, e.g. "13 Oct – 9 Nov". */
  compareLabel?: string;
  well?: boolean;
  className?: string;
}

const DAY = 86_400_000;

export function LineChart(props: LineChartProps) {
  const {
    series,
    x: xKind = "time",
    yFormat,
    yTickFormat,
    xFormat,
    area,
    band,
    bandLabel = "p90 band",
    annotations,
    shade,
    target,
    targetLabel = "Target",
    endLabels,
    onBrush,
    height,
    dimension,
    yDomain,
    zero,
    hoverT,
    onHoverT,
    hideYLabels,
    marginLeft,
    hideXLabels,
    legend,
    tableView,
    ariaLabel,
    compareLabel,
    well = true,
    className,
  } = props;

  const svgRef = useRef<SVGSVGElement>(null);
  const iso = useIsolate();
  const [localHover, setLocalHover] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const [brush, setBrush] = useState<{ x0: number; x1: number } | null>(null);
  const [pin, setPin] = useState<number | null>(null);

  const main = series.filter((s) => !s.ghost);
  const ghosts = series.filter((s) => s.ghost);
  const colors = useMemo(() => {
    const m = new Map<string, string>();
    main.forEach((s, i) => m.set(s.key, s.color ?? (dimension ? colorFor(dimension, s.key) : slotColor(i + 1))));
    return m;
  }, [main, dimension]);

  const xs = useMemo(() => {
    const set = new Set<number>();
    for (const s of main.length ? main : series) for (const p of s.points) set.add(p.t);
    return [...set].sort((a, b) => a - b);
  }, [main, series]);

  const span = xs.length > 1 ? xs[xs.length - 1] - xs[0] : 0;
  const fmtX = xFormat ?? (xKind === "time" ? (t: number) => (span && span <= 2.2 * DAY ? clock(t) : dateWithDay(t)) : (t: number) => String(t));

  const y = useMemo(() => {
    const vals: number[] = [];
    for (const s of series) for (const p of s.points) if (p.v != null && Number.isFinite(p.v)) vals.push(p.v);
    if (band) for (const b of band) {
      if (b.lo != null) vals.push(b.lo);
      if (b.hi != null) vals.push(b.hi);
    }
    if (target != null) vals.push(target);
    if (yDomain) return niceTicks(yDomain[0], yDomain[1], 4);
    if (!vals.length) return niceTicks(0, 1, 4);
    let min = Math.min(...vals);
    const max = Math.max(...vals);
    const includeZero = zero ?? (area || (min >= 0 && min < 0.5 * max));
    if (includeZero) min = Math.min(0, min);
    else {
      const pad = (max - min || Math.abs(max) || 1) * 0.08;
      min -= pad;
      return niceTicks(min, max + pad, 4);
    }
    return niceTicks(min, max, 4);
  }, [series, band, target, yDomain, zero, area]);

  const tickFmt = yTickFormat ?? yFormat;
  const yLabels = tickLabels(y.ticks, tickFmt);
  const endLabelW = endLabels && main.length > 0 ? maxTextWidth(main.map((s) => s.label), 12, 600) + 18 : 0;
  const m = {
    top: annotations?.length ? 18 : target != null ? 16 : 10,
    right: Math.max(14, endLabelW),
    bottom: hideXLabels ? 8 : 28,
    left: marginLeft ?? (hideYLabels ? 8 : Math.max(28, maxTextWidth(yLabels) + 14)),
  };

  const n = main.length;
  const showLegend = legend ?? (n >= 2 && !endLabels);
  const legendItems: LegendItem[] = [
    ...main.map((s) => ({ key: s.key, label: s.label, color: colors.get(s.key)!, kind: "line" as const })),
    ...ghosts.map((s) => ({ key: s.key, label: s.label, color: "var(--viz-ghost)", kind: "ghost" as const })),
  ];

  const activeT = hoverT !== undefined && onHoverT ? hoverT : localHover;
  const setHover = (t: number | null) => {
    if (onHoverT) onHoverT(t);
    setLocalHover(t);
  };

  if (tableView) {
    const cols = [{ key: "x", header: xKind === "time" ? "Date" : "X" }, ...series.map((s) => ({ key: s.key, header: s.ghost ? `${s.label} (compare)` : s.label, align: "right" as const }))];
    const rows = xs.map((t) => {
      const r: Record<string, unknown> = { x: fmtX(t) };
      for (const s of series) {
        const p = s.points.find((q) => q.t === t);
        r[s.key] = p?.v == null ? "–" : yFormat(p.v);
      }
      return r;
    });
    return <ChartTable columns={cols} rows={rows} caption={ariaLabel} />;
  }

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      well={well}
      className={className}
      ariaLabel={ariaLabel ?? `Line chart: ${main.map((s) => s.label).join(", ")}`}
      header={showLegend ? <Legend items={legendItems} isolated={iso.isolated} onToggle={iso.toggle} /> : undefined}
      cursor={onBrush ? "crosshair" : undefined}
      onKeyDown={(e: KeyboardEvent<SVGSVGElement>) => {
        if (!xs.length) return;
        const i = activeT == null ? -1 : xs.indexOf(activeT);
        let next: number;
        if (e.key === "ArrowRight") next = Math.min(xs.length - 1, i + 1);
        else if (e.key === "ArrowLeft") next = i < 0 ? xs.length - 1 : Math.max(0, i - 1);
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = xs.length - 1;
        else if (e.key === "Escape") {
          setHover(null);
          setAnchor(null);
          return;
        } else return;
        e.preventDefault();
        setHover(xs[next]);
        const w = svgRef.current?.getBoundingClientRect().width ?? 0;
        const sx = linear([xs[0], xs[xs.length - 1] === xs[0] ? xs[0] + 1 : xs[xs.length - 1]], [m.left, w - m.right]);
        setAnchor(toClient(svgRef.current, sx(xs[next]), m.top + 8));
      }}
      onBlur={() => {
        setHover(null);
        setAnchor(null);
      }}
      onPointerMove={(e: PointerEvent<SVGSVGElement>) => {
        const p = localPoint(svgRef.current, e);
        const w = svgRef.current?.getBoundingClientRect().width ?? 0;
        if (!xs.length) return;
        const sx = linear([xs[0], xs[xs.length - 1] === xs[0] ? xs[0] + 1 : xs[xs.length - 1]], [m.left, w - m.right]);
        const t = xs[nearestX(xs, sx.invert(p.x))];
        if (brush) setBrush({ x0: brush.x0, x1: Math.max(m.left, Math.min(w - m.right, p.x)) });
        setHover(t);
        setAnchor({ x: e.clientX, y: e.clientY });
      }}
      onPointerLeave={() => {
        setHover(null);
        setAnchor(null);
      }}
      onPointerDown={(e: PointerEvent<SVGSVGElement>) => {
        if (!onBrush || !e.shiftKey) return;
        const p = localPoint(svgRef.current, e);
        (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
        setBrush({ x0: p.x, x1: p.x });
      }}
      onPointerUp={() => {
        if (!brush || !onBrush) return;
        const w = svgRef.current?.getBoundingClientRect().width ?? 0;
        const sx = linear([xs[0], xs[xs.length - 1] === xs[0] ? xs[0] + 1 : xs[xs.length - 1]], [m.left, w - m.right]);
        if (Math.abs(brush.x1 - brush.x0) > 6) {
          const a = xs[nearestX(xs, sx.invert(Math.min(brush.x0, brush.x1)))];
          const b = xs[nearestX(xs, sx.invert(Math.max(brush.x0, brush.x1)))];
          onBrush(a, b);
        }
        setBrush(null);
      }}
    >
      {(width) => {
        const x0 = m.left;
        const x1 = width - m.right;
        const yTop = m.top;
        const yBot = height - m.bottom;
        const dom: [number, number] = xs.length > 1 ? [xs[0], xs[xs.length - 1]] : [xs[0] ?? 0, (xs[0] ?? 0) + 1];
        const sx = linear(dom, [x0, x1]);
        const sy = linear([y.min, y.max], [yBot, yTop]);
        const yTicks = y.ticks.map((v, i) => ({ value: v, y: sy(v), label: yLabels[i] }));
        const xTicks =
          xKind === "time"
            ? timeTicks(dom[0], dom[1], Math.max(2, Math.floor((x1 - x0) / 90))).map((t) => ({ x: sx(t.t), label: t.label }))
            : niceTicks(dom[0], dom[1], Math.max(2, Math.floor((x1 - x0) / 80))).ticks.filter((v) => v >= dom[0] && v <= dom[1]).map((v) => ({ x: sx(v), label: fmtX(v) }));
        const zeroY = y.min < 0 && y.max > 0 ? sy(0) : undefined;
        const ax = activeT != null ? sx(activeT) : null;

        const lastPts = main
          .filter((s) => iso.visible(s.key))
          .map((s) => {
            for (let i = s.points.length - 1; i >= 0; i--) {
              const p = s.points[i];
              if (p.v != null && Number.isFinite(p.v)) return { key: s.key, x: sx(p.t), y: sy(p.v), label: s.label, color: colors.get(s.key)! };
            }
            return null;
          })
          .filter((v): v is NonNullable<typeof v> => v != null);

        return (
          <>
            {shade?.map((s, i) => {
              const a = Math.max(x0, sx(s.from));
              const b = Math.min(x1, sx(s.to));
              if (b <= a) return null;
              const lw = s.label ? textWidth(s.label, 12, 500) : 0;
              return (
                <g key={`sh${i}`} pointerEvents="none">
                  <rect x={a} y={yTop} width={b - a} height={yBot - yTop} style={{ fill: "var(--fg)", fillOpacity: 0.06 }} />
                  {s.label && lw + 8 < b - a && (
                    <text className="adm-tick" x={a + 4} y={yTop + 12} style={{ fill: "var(--fg-3)" }}>
                      {s.label}
                    </text>
                  )}
                </g>
              );
            })}
            <YAxis ticks={yTicks} x0={x0} x1={x1} labels={!hideYLabels} zeroY={zeroY} />
            {!hideXLabels ? <XAxis ticks={xTicks} y={yBot} x0={x0} x1={x1} width={width} /> : <line x1={x0} x2={x1} y1={yBot + 0.5} y2={yBot + 0.5} style={{ stroke: "var(--viz-axis)" }} />}

            {band && (
              <path
                d={areaPath(
                  band.map((b) => ({ x: sx(b.t), y: b.hi == null ? null : sy(b.hi), y0: b.lo == null ? null : sy(b.lo) })),
                  yBot,
                )}
                style={{ fill: areaColor(colors.get(main[0]?.key) ?? "var(--viz-1)", 12) }}
                className="adm-anim"
              >
                <title>{bandLabel}</title>
              </path>
            )}

            {target != null && (
              <g pointerEvents="none">
                <line x1={x0} x2={x1} y1={sy(target)} y2={sy(target)} style={{ stroke: "var(--mark)" }} strokeWidth={1.5} />
                <text className="adm-tick" x={x1} y={sy(target) - 5} textAnchor="end">
                  {targetLabel} {yFormat(target)}
                </text>
              </g>
            )}

            {ghosts.map((s) => (
              <path
                key={s.key}
                className="adm-anim"
                d={linePath(s.points.map((p) => ({ x: sx(p.t), y: p.v == null ? null : sy(p.v) })))}
                fill="none"
                style={{ stroke: "var(--viz-ghost)", opacity: iso.isolated && iso.isolated !== s.key ? 0.15 : 1 }}
                strokeWidth={1.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}

            {main.map((s) => {
              const c = colors.get(s.key)!;
              const vis = iso.visible(s.key);
              const pts = s.points.map((p) => ({ x: sx(p.t), y: p.v == null ? null : sy(p.v) }));
              const solid = s.projectFrom != null ? s.points.map((p, i) => (p.t <= s.projectFrom! ? pts[i] : { ...pts[i], y: null })) : pts;
              const proj = s.projectFrom != null ? s.points.map((p, i) => (p.t >= s.projectFrom! ? pts[i] : { ...pts[i], y: null })) : null;
              return (
                <g key={s.key} style={{ opacity: vis ? 1 : 0.15 }} className="adm-anim">
                  {area && n === 1 && <path d={areaPath(solid, sy(Math.max(y.min, 0)))} style={{ fill: areaColor(c, 14) }} />}
                  <path d={linePath(solid)} fill="none" style={{ stroke: c }} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  {proj && <path d={linePath(proj)} fill="none" style={{ stroke: c }} strokeWidth={1.75} strokeDasharray="4 4" strokeLinecap="round" />}
                </g>
              );
            })}

            {annotations?.map((a, i) => {
              const ax2 = sx(a.t);
              if (ax2 < x0 - 1 || ax2 > x1 + 1) return null;
              return <Annotation key={`an${i}`} x={ax2} y0={yTop - 6} y1={yBot} label={a.label} active={pin === i} onHover={(on) => setPin(on ? i : null)} />;
            })}

            <Crosshair x={ax} y0={yTop} y1={yBot} />
            {ax != null &&
              main
                .filter((s) => iso.visible(s.key))
                .map((s) => {
                  const p = s.points.find((q) => q.t === activeT);
                  if (!p || p.v == null) return null;
                  return <circle key={s.key} cx={ax} cy={sy(p.v)} r={5} style={{ fill: colors.get(s.key), stroke: "var(--viz-surface)" }} strokeWidth={2} pointerEvents="none" />;
                })}

            {(endLabels || n === 1) &&
              lastPts.map((p) => (
                <circle key={`e${p.key}`} cx={p.x} cy={p.y} r={4} style={{ fill: p.color, stroke: "var(--viz-surface)" }} strokeWidth={2} pointerEvents="none" />
              ))}
            {endLabels && <EndLabels items={lastPts} top={yTop + 4} bottom={yBot - 4} />}

            {brush && (
              <rect
                x={Math.min(brush.x0, brush.x1)}
                y={yTop}
                width={Math.abs(brush.x1 - brush.x0)}
                height={yBot - yTop}
                style={{ fill: "var(--fg)", fillOpacity: 0.08, stroke: "var(--fg-3)" }}
                strokeWidth={1}
                pointerEvents="none"
              />
            )}

            <ChartTooltip anchor={pin != null ? anchor : activeT != null ? anchor : null}>
              {pin != null && annotations?.[pin] ? (
                <>
                  <TipTitle>{fmtX(annotations[pin].t)}</TipTitle>
                  <p className="text-label text-fg">{annotations[pin].label}</p>
                </>
              ) : activeT != null ? (
                <>
                  <TipTitle>{fmtX(activeT)}</TipTitle>
                  {main
                    .filter((s) => iso.visible(s.key))
                    .map((s) => {
                      const p = s.points.find((q) => q.t === activeT);
                      return <TipRow key={s.key} color={colors.get(s.key)} value={p?.v == null ? "–" : yFormat(p.v)} label={n > 1 || ghosts.length ? s.label : undefined} />;
                    })}
                  {band && (() => {
                    const b = band.find((q) => q.t === activeT);
                    return b && b.hi != null ? <TipRow swatch="rect" color={areaColor("var(--viz-1)", 30)} value={`${b.lo == null ? "–" : yFormat(b.lo)} – ${yFormat(b.hi)}`} label={bandLabel} muted /> : null;
                  })()}
                  {ghosts.map((g, gi) => {
                    const idx = xs.indexOf(activeT);
                    const p = g.points.find((q) => q.t === activeT) ?? g.points[idx];
                    const cur = main[gi] ? main[gi].points.find((q) => q.t === activeT)?.v ?? null : null;
                    if (!p || p.v == null) return null;
                    const d = cur != null && p.v ? (cur - p.v) / Math.abs(p.v) : null;
                    return (
                      <TipNote key={g.key}>
                        vs {compareLabel ?? g.label}: <span className="text-fg tnum">{yFormat(p.v)}</span>
                        {d != null && Number.isFinite(d) && <> · {d >= 0 ? "▲" : "▼"} {Math.abs(d * 100).toFixed(1)}%</>}
                      </TipNote>
                    );
                  })}
                </>
              ) : null}
            </ChartTooltip>
          </>
        );
      }}
    </ChartFrame>
  );
}
