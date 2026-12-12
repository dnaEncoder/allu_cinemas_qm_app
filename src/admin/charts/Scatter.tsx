/* Scatter / bubble (§7): dots r 4–5 (bubbles: sqrt r 4–22 at 70% fill) with a 2px surface ring;
   optional least-squares trend line (r shown when n ≥ 8), quadrants with corner captions, direct labels
   with leader lines, marginal medians, log axes. Hover: nearest point within 32px. Drag: rectangle brush
   (brushed points full opacity, rest 25%). Click: onSelect. Axis titles are shown (this form needs them). */
import { useId, useMemo, useRef, useState } from "react";
import { useDisplay } from "../state/theme";
import { ChartFrame } from "./ChartFrame";
import { localPoint, toClient } from "./svgPoint";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { AxisTitle, XAxis, YAxis } from "./Axis";
import { Legend } from "./Legend";
import { useIsolate } from "./isolate";
import { linear, log as logScale, niceTicks, sqrt as sqrtScale } from "./scales";
import { durationTicks, tickLabels } from "./ticks";
import { maxTextWidth, textWidth } from "./measure";
import { buildNearest } from "./nearest";
import { leastSquares, median } from "./trend";
import { colorFor, slotColor, slotFor, type Dimension } from "./palette";
import { patternFor } from "./hatch";
import type { ScatterPoint } from "../metrics/types";
import { MINUS } from "../metrics/format";

export type { ScatterPoint };

export interface ScatterProps {
  points: ScatterPoint[];
  xFormat: (v: number) => string;
  yFormat: (v: number) => string;
  /** Axis tick formats when they should differ from the tooltip format (e.g. "₹100" ticks, "₹104.3" tips). */
  xTickFormat?: (v: number) => string;
  yTickFormat?: (v: number) => string;
  /** Duration axes: ms per plotted unit (60 000 when values are minutes). Ticks land on 10 s, 30 s, 1 / 5 min… */
  xDuration?: number;
  yDuration?: number;
  xLabel: string;
  yLabel: string;
  height: number;
  trend?: boolean;
  /** Quadrant split lines and corner captions [top-left, top-right, bottom-left, bottom-right]. */
  quadrants?: { x: number; y: number; labels: [string, string, string, string] };
  /** Points to direct-label (with leader lines). Never label every point unless the labels are the content. */
  labelIds?: string[];
  onBrush?: (ids: string[]) => void;
  onSelect?: (id: string) => void;
  log?: { x?: boolean; y?: boolean };
  /** Colour by entity through slotFor (≤ 4 colours + Other). */
  colorDimension?: Dimension;
  /** Fixed colour order for colorKeys when there is no dimension (keeps colour stable under filters). */
  colorOrder?: string[];
  /** Legend names for colorKeys. */
  colorLabels?: Record<string, string>;
  sizeLabel?: string;
  sizeFormat?: (v: number) => string;
  /** Hairlines at the median x and y. */
  medians?: boolean;
  /** Externally controlled selection (e.g. from a table). */
  selectedIds?: string[] | null;
  xDomain?: [number, number];
  yDomain?: [number, number];
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

function logTicks(min: number, max: number): number[] {
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++)
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      if (v >= min * 0.999 && v <= max * 1.001) out.push(v);
    }
  return out.length >= 2 ? out : [min, max];
}

export function Scatter(props: ScatterProps) {
  const {
    points,
    xFormat,
    yFormat,
    xTickFormat,
    yTickFormat,
    xDuration,
    yDuration,
    xLabel,
    yLabel,
    height,
    trend,
    quadrants,
    labelIds,
    onBrush,
    onSelect,
    log,
    colorDimension,
    colorOrder,
    colorLabels,
    sizeLabel,
    sizeFormat,
    medians,
    selectedIds,
    xDomain,
    yDomain,
    tableView,
    ariaLabel,
    className,
  } = props;
  const patterns = useDisplay((s) => s.patterns);
  const svgRef = useRef<SVGSVGElement>(null);
  const clipId = `adm-sc-${useId().replace(/:/g, "")}`;
  const iso = useIsolate();
  const [hover, setHover] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [brushed, setBrushed] = useState<Set<string> | null>(null);

  const keys = useMemo(() => {
    const seen: string[] = [];
    for (const p of points) if (p.colorKey != null && !seen.includes(p.colorKey)) seen.push(p.colorKey);
    if (colorOrder) return colorOrder.filter((k) => seen.includes(k)).concat(seen.filter((k) => !colorOrder.includes(k)));
    if (colorDimension) {
      const rank = (k: string) => {
        const s = slotFor(colorDimension, k);
        return s === "other" ? 9 : s;
      };
      return [...seen].sort((a, b) => rank(a) - rank(b));
    }
    return seen;
  }, [points, colorOrder, colorDimension]);
  const colorOf = useMemo(() => {
    const m = new Map<string, { color: string; slot: number | "other" }>();
    keys.forEach((k, i) => {
      if (colorDimension) {
        const s = slotFor(colorDimension, k);
        m.set(k, { color: colorFor(colorDimension, k), slot: s });
      } else {
        const idx = colorOrder ? colorOrder.indexOf(k) : i;
        const slot = idx >= 0 && idx < 4 ? ((idx + 1) as 1 | 2 | 3 | 4) : "other";
        m.set(k, { color: slotColor(slot === "other" ? 0 : slot), slot });
      }
    });
    return m;
  }, [keys, colorDimension, colorOrder]);
  const colorFn = (p: ScatterPoint) => (p.colorKey != null ? colorOf.get(p.colorKey)?.color ?? "var(--viz-other)" : "var(--viz-1)");

  const fit = useMemo(() => {
    if (!trend) return null;
    const vis = points.filter((p) => p.colorKey == null || iso.visible(p.colorKey));
    const xs = vis.map((p) => (log?.x ? Math.log10(Math.max(1e-9, p.x)) : p.x));
    const ys = vis.map((p) => (log?.y ? Math.log10(Math.max(1e-9, p.y)) : p.y));
    return leastSquares(xs, ys);
  }, [trend, points, iso, log]);

  const sizes = points.map((p) => p.size).filter((s): s is number => s != null);
  const rOf = sizes.length ? sqrtScale([0, Math.max(...sizes)], [4, points.length > 60 ? 14 : 22]) : null;
  const radius = (p: ScatterPoint) => (rOf && p.size != null ? Math.max(4, rOf(p.size)) : 4.5);
  const isBubble = !!rOf;

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "label", header: "Point" },
          { key: "x", header: xLabel, align: "right" },
          { key: "y", header: yLabel, align: "right" },
          ...(sizes.length ? [{ key: "size", header: sizeLabel ?? "Size", align: "right" as const }] : []),
          ...(keys.length ? [{ key: "group", header: "Group" }] : []),
        ]}
        rows={points
          .filter((p) => !brushed || brushed.has(p.id))
          .map((p) => ({ label: p.label, x: xFormat(p.x), y: yFormat(p.y), size: p.size != null ? (sizeFormat ?? String)(p.size) : "–", group: p.colorKey ? colorLabels?.[p.colorKey] ?? p.colorKey : "" }))}
      />
    );
  }

  const xVals = points.map((p) => p.x);
  const yVals = points.map((p) => p.y);
  const xr = xDomain ?? [Math.min(...xVals, quadrants?.x ?? Infinity), Math.max(...xVals, quadrants?.x ?? -Infinity)];
  const yr = yDomain ?? [Math.min(...yVals, quadrants?.y ?? Infinity), Math.max(...yVals, quadrants?.y ?? -Infinity)];
  const pad = (a: number, b: number) => (b - a || Math.abs(b) || 1) * 0.06;
  // Pad the extent, but never across zero: a non-negative measure keeps a zero floor.
  const lo = (a: number, b: number) => (a >= 0 ? Math.max(0, a - pad(a, b)) : a - pad(a, b));
  const xT = log?.x ? null : (xDuration ? (a: number, b: number, n: number) => durationTicks(a, b, n, xDuration) : niceTicks)(lo(xr[0], xr[1]), xr[1] + pad(xr[0], xr[1]), 5);
  const yT = log?.y ? null : (yDuration ? (a: number, b: number, n: number) => durationTicks(a, b, n, yDuration) : niceTicks)(lo(yr[0], yr[1]), yr[1] + pad(yr[0], yr[1]), 5);
  const yTicksV = yT ? yT.ticks : logTicks(Math.max(1e-9, yr[0]), yr[1]);
  const xTicksV = xT ? xT.ticks : logTicks(Math.max(1e-9, xr[0]), xr[1]);
  const yLabelsTxt = tickLabels(yTicksV, yTickFormat ?? yFormat);
  const xLabelsTxt = tickLabels(xTicksV, xTickFormat ?? xFormat);

  const legend =
    keys.length >= 2 ? (
      <Legend
        items={keys.map((k) => ({ key: k, label: colorLabels?.[k] ?? k, color: colorOf.get(k)!.color, kind: "dot" as const }))}
        isolated={iso.isolated}
        onToggle={iso.toggle}
      />
    ) : undefined;

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      className={className}
      header={legend}
      ariaLabel={ariaLabel ?? `Scatter of ${yLabel} against ${xLabel}, ${points.length} points`}
      cursor={onBrush ? "crosshair" : undefined}
      onKeyDown={(e) => {
        if (!points.length) return;
        const order = points.map((_, i) => i).sort((a, b) => points[a].x - points[b].x);
        const pos = hover == null ? -1 : order.indexOf(hover);
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          const next = e.key === "ArrowRight" ? Math.min(order.length - 1, pos + 1) : pos < 0 ? order.length - 1 : Math.max(0, pos - 1);
          setHover(order[next]);
          setAnchor(null);
        } else if (e.key === "Escape") {
          setHover(null);
          setAnchor(null);
          if (brushed) {
            setBrushed(null);
            onBrush?.([]);
          }
        } else if ((e.key === "Enter" || e.key === " ") && hover != null && onSelect) {
          e.preventDefault();
          onSelect(points[hover].id);
        }
      }}
      onBlur={() => {
        setHover(null);
        setAnchor(null);
      }}
      onPointerLeave={() => {
        if (!drag) {
          setHover(null);
          setAnchor(null);
        }
      }}
    >
      {(width) => {
        const left = Math.max(30, maxTextWidth(yLabelsTxt) + 14) + 20;
        const right = 16;
        const top = 12;
        const bottom = 48;
        const x0 = left;
        const x1 = width - right;
        const y0 = top;
        const y1 = height - bottom;
        // Inset the data range by the largest mark so points at the domain floor never sit on the tick labels.
        const rPad = Math.min(18, points.reduce((m, p) => Math.max(m, radius(p)), 0) + 2);
        const sx = log?.x ? logScale([Math.max(1e-9, xr[0]) * 0.9, xr[1] * 1.1], [x0, x1]) : linear([xT!.min, xT!.max], [x0 + rPad, x1]);
        const sy = log?.y ? logScale([Math.max(1e-9, yr[0]) * 0.9, yr[1] * 1.1], [y1, y0]) : linear([yT!.min, yT!.max], [y1 - rPad, y0]);
        const px = points.map((p) => ({ x: sx(p.x), y: sy(p.y), hidden: p.colorKey != null && !iso.visible(p.colorKey) }));
        const near = buildNearest(px);
        const selectedSet = brushed ?? (selectedIds ? new Set(selectedIds) : null);
        const yTicks = yTicksV.map((v, i) => ({ value: v, y: sy(v), label: yLabelsTxt[i] }));
        const xTicks = xTicksV.map((v, i) => ({ x: sx(v), label: xLabelsTxt[i] }));

        const onMove = (e: React.PointerEvent<SVGRectElement>) => {
          const p = localPoint(svgRef.current, e);
          if (drag) {
            setDrag({ ...drag, x1: Math.max(x0, Math.min(x1, p.x)), y1: Math.max(y0, Math.min(y1, p.y)) });
            return;
          }
          const i = near.find(p.x, p.y, 32);
          setHover(i >= 0 ? i : null);
          setAnchor(i >= 0 ? { x: e.clientX, y: e.clientY } : null);
        };

        // Direct labels with greedy collision avoidance.
        const placed: { x: number; y: number; w: number; h: number }[] = [];
        const obstacles = points.map((p, i) => ({ x: px[i].x, y: px[i].y, r: px[i].hidden ? 0 : radius(p) + 1 })).filter((o) => o.r > 0);
        const labelEls = (labelIds ?? [])
          .map((id) => points.findIndex((p) => p.id === id))
          .filter((i) => i >= 0 && !px[i].hidden)
          .map((i) => {
            const p = points[i];
            const r = radius(p);
            const w = textWidth(p.label, 12, 600);
            const h = 14;
            const cands = [
              { dx: r + 5, dy: 4, anchor: "start" as const },
            { dx: -r - 5, dy: 4, anchor: "end" as const },
            { dx: r + 6, dy: -r - 4, anchor: "start" as const },
              { dx: -r - 6, dy: -r - 4, anchor: "end" as const },
              { dx: r + 6, dy: r + 12, anchor: "start" as const },
              { dx: -r - 6, dy: r + 12, anchor: "end" as const },
              { dx: r + 14, dy: -r - 18, anchor: "start" as const },
              { dx: -r - 14, dy: -r - 18, anchor: "end" as const },
              { dx: r + 14, dy: r + 26, anchor: "start" as const },
            { dx: -r - 14, dy: r + 26, anchor: "end" as const },
            { dx: -w / 2, dy: -r - 6, anchor: "start" as const },
            { dx: -w / 2, dy: r + 16, anchor: "start" as const },
            { dx: r + 24, dy: -r - 30, anchor: "start" as const },
            { dx: -r - 24, dy: -r - 30, anchor: "end" as const },
            { dx: r + 24, dy: r + 38, anchor: "start" as const },
            { dx: -r - 24, dy: r + 38, anchor: "end" as const },
            ];
            for (const c of cands) {
              const lx = px[i].x + c.dx;
              const ly = px[i].y + c.dy;
              const bx = c.anchor === "start" ? lx : lx - w;
              const box = { x: bx, y: ly - 11, w, h };
              if (box.x < x0 || box.x + w > x1 || box.y < y0 - 4 || box.y + h > y1) continue;
              if (placed.some((q) => !(box.x + box.w < q.x || q.x + q.w < box.x || box.y + box.h < q.y || q.y + q.h < box.y))) continue;
            if (obstacles.some((o) => hitsCircle(box, o))) continue;
              placed.push(box);
              return { i, lx, ly, anchor: c.anchor, w, box, r };
            }
            return null;
          })
          .filter((v): v is NonNullable<typeof v> => v != null);

        const hp = hover != null ? points[hover] : null;
        return (
          <>
            <YAxis ticks={yTicks} x0={x0} x1={x1} />
            <XAxis ticks={xTicks} y={y1} x0={x0} x1={x1} width={width} />
            <AxisTitle x={(x0 + x1) / 2} y={height - 6} label={xLabel} />
            <AxisTitle x={12} y={(y0 + y1) / 2} label={yLabel} vertical />

            {quadrants && (
              <g pointerEvents="none">
                <line x1={sx(quadrants.x)} x2={sx(quadrants.x)} y1={y0} y2={y1} style={{ stroke: "var(--fg-3)" }} strokeWidth={1} />
                <line x1={x0} x2={x1} y1={sy(quadrants.y)} y2={sy(quadrants.y)} style={{ stroke: "var(--fg-3)" }} strokeWidth={1} />
                {[
                  [x0 + 6, y0 + 14, "start"],
                  [x1 - 6, y0 + 14, "end"],
                  [x0 + 6, y1 - 8, "start"],
                  [x1 - 6, y1 - 8, "end"],
                ].map(([qx, qy, a], qi) => (
                  <text key={qi} className="adm-tick" x={qx as number} y={qy as number} textAnchor={a as "start" | "end"} style={{ fill: "var(--fg-3)", fontWeight: 600 }}>
                    {quadrants.labels[qi]}
                  </text>
                ))}
              </g>
            )}

            {medians && (() => {
              const mx = median(points.map((p) => p.x));
              const my = median(points.map((p) => p.y));
              return (
                <g pointerEvents="none" style={{ opacity: 0.5 }}>
                  {mx != null && <line x1={sx(mx)} x2={sx(mx)} y1={y0} y2={y1} style={{ stroke: "var(--fg-3)" }} />}
                  {my != null && <line x1={x0} x2={x1} y1={sy(my)} y2={sy(my)} style={{ stroke: "var(--fg-3)" }} />}
                </g>
              );
            })()}

            {fit && (() => {
              const fx = (v: number) => fit.slope * (log?.x ? Math.log10(v) : v) + fit.intercept;
              const tx = (v: number) => (log?.y ? 10 ** v : v);
              const xa = sx.domain[0];
              const xb = sx.domain[1];
              const ya = sy(tx(fx(xa)));
              const yb = sy(tx(fx(xb)));
              return (
                <g pointerEvents="none">
                  <defs>
                    <clipPath id={clipId}>
                      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} />
                    </clipPath>
                  </defs>
                  <line clipPath={`url(#${clipId})`} x1={sx(xa)} x2={sx(xb)} y1={ya} y2={yb} style={{ stroke: "var(--fg-3)" }} strokeWidth={1.5} />
                </g>
              );
            })()}

            {/* marks; largest first so small bubbles stay on top */}
            {points
              .map((p, i) => ({ p, i }))
              .sort((a, b) => radius(b.p) - radius(a.p))
              .map(({ p, i }) => {
                if (px[i].hidden) return null;
                const dim = selectedSet ? !selectedSet.has(p.id) : false;
                const c = colorFn(p);
                const r = radius(p);
                const slot = p.colorKey != null ? colorOf.get(p.colorKey)?.slot : 1;
                const pat = patternFor(typeof slot === "number" ? slot : undefined, patterns);
                return (
                  <g key={p.id} style={{ opacity: dim ? 0.25 : 1 }} className="adm-anim">
                    <circle cx={px[i].x} cy={px[i].y} r={r} style={{ fill: c, fillOpacity: isBubble ? 0.7 : 1, stroke: "var(--viz-surface)" }} strokeWidth={2} />
                    {pat && <circle cx={px[i].x} cy={px[i].y} r={r} fill={`url(#${pat})`} />}
                  </g>
                );
              })}

            {fit && fit.n >= 8 && (() => {
              // The r/n note sits in whichever plot corner has the fewest marks under it, drawn above them.
              const txt = `r = ${fit.r < 0 ? MINUS : ""}${Math.abs(fit.r).toFixed(2)} · n = ${fit.n.toLocaleString("en-IN")}`;
              const tw = textWidth(txt) + 8;
              const corners = [
                { x: x1 - 4, y: y0 + 14, a: "end" as const },
                { x: x1 - 4, y: y1 - 8, a: "end" as const },
                { x: x0 + 4, y: y0 + 14, a: "start" as const },
                { x: x0 + 4, y: y1 - 8, a: "start" as const },
              ];
              const hits = (c: (typeof corners)[number]) => {
                const bx = c.a === "end" ? c.x - tw : c.x;
                const by = c.y - 14;
                let n = 0;
                for (let i = 0; i < px.length; i++) {
                  if (px[i].hidden) continue;
                  const r = radius(points[i]);
                  if (px[i].x + r > bx && px[i].x - r < bx + tw && px[i].y + r > by && px[i].y - r < by + 20) n++;
                }
                return n;
              };
              const best = corners.map((c) => ({ c, n: hits(c) })).sort((a, b) => a.n - b.n)[0].c;
              return (
                <text className="adm-tick" style={HALO} x={best.x} y={best.y} textAnchor={best.a} pointerEvents="none">
                  {txt}
                </text>
              );
            })()}

            {labelEls.map((l) => (
              <g key={`lb${l.i}`} pointerEvents="none">
                {(() => {
                  const cx = px[l.i].x;
                  const cy = px[l.i].y;
                  const nx = Math.max(l.box.x, Math.min(cx, l.box.x + l.box.w));
                  const ny = Math.max(l.box.y, Math.min(cy, l.box.y + l.box.h));
                  const d = Math.hypot(nx - cx, ny - cy);
                  if (d < l.r + 8) return null;
                  const ux = (nx - cx) / d;
                  const uy = (ny - cy) / d;
                  return <line x1={cx + ux * (l.r + 1)} y1={cy + uy * (l.r + 1)} x2={nx - ux * 2} y2={ny - uy * 2} style={{ stroke: "var(--fg-3)" }} strokeWidth={1} />;
                })()}
                <text className="adm-label" x={l.lx} y={l.ly} textAnchor={l.anchor} style={HALO}>
                  {points[l.i].label}
                </text>
              </g>
            ))}

            {hp && hover != null && (
              <circle cx={px[hover].x} cy={px[hover].y} r={radius(hp) + 3} fill="none" style={{ stroke: "var(--fg)" }} strokeWidth={2} pointerEvents="none" />
            )}

            {drag && (
              <rect
                x={Math.min(drag.x0, drag.x1)}
                y={Math.min(drag.y0, drag.y1)}
                width={Math.abs(drag.x1 - drag.x0)}
                height={Math.abs(drag.y1 - drag.y0)}
                style={{ fill: "var(--fg)", fillOpacity: 0.06, stroke: "var(--fg-2)" }}
                strokeWidth={1}
                pointerEvents="none"
              />
            )}

            {/* interaction layer over the plot */}
            <rect
              x={x0}
              y={y0}
              width={Math.max(0, x1 - x0)}
              height={Math.max(0, y1 - y0)}
              fill="transparent"
              style={{ cursor: hover != null && onSelect ? "pointer" : undefined }}
              onPointerMove={onMove}
              onPointerDown={(e) => {
                if (!onBrush) return;
                const p = localPoint(svgRef.current, e);
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
              }}
              onPointerUp={() => {
                if (drag && (Math.abs(drag.x1 - drag.x0) > 6 || Math.abs(drag.y1 - drag.y0) > 6)) {
                  const ax = Math.min(drag.x0, drag.x1);
                  const bx = Math.max(drag.x0, drag.x1);
                  const ay = Math.min(drag.y0, drag.y1);
                  const by = Math.max(drag.y0, drag.y1);
                  const ids = points.filter((_, i) => !px[i].hidden && px[i].x >= ax && px[i].x <= bx && px[i].y >= ay && px[i].y <= by).map((p) => p.id);
                  setBrushed(new Set(ids));
                  onBrush?.(ids);
                } else if (hover != null && onSelect) {
                  onSelect(points[hover].id);
                } else if (brushed) {
                  setBrushed(null);
                  onBrush?.([]);
                }
                setDrag(null);
              }}
            />

            <ChartTooltip anchor={hp ? anchor ?? toClient(svgRef.current, px[hover!].x, px[hover!].y) : null}>
              {hp && (
                <>
                  <TipTitle>{hp.label}</TipTitle>
                  <TipRow color={colorFn(hp)} swatch="dot" value={yFormat(hp.y)} label={yLabel} />
                  <TipRow swatch="none" value={xFormat(hp.x)} label={xLabel} muted />
                  {hp.size != null && <TipRow swatch="none" value={(sizeFormat ?? String)(hp.size)} label={sizeLabel ?? "Size"} muted />}
                  {hp.colorKey && <TipNote>{colorLabels?.[hp.colorKey] ?? hp.colorKey}</TipNote>}
                </>
              )}
            </ChartTooltip>
          </>
        );
      }}
    </ChartFrame>
  );
}

/** Surface-coloured outline so direct labels stay legible over marks and gridlines. */
const HALO = { paintOrder: "stroke", stroke: "var(--viz-surface)", strokeWidth: 3, strokeLinejoin: "round" } as const;

function hitsCircle(b: { x: number; y: number; w: number; h: number }, c: { x: number; y: number; r: number }): boolean {
  const nx = Math.max(b.x, Math.min(c.x, b.x + b.w));
  const ny = Math.max(b.y, Math.min(c.y, b.y + b.h));
  return (nx - c.x) ** 2 + (ny - c.y) ** 2 < c.r * c.r;
}
