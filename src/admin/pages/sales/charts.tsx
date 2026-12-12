/* Two page-local chart forms the kit does not carry, built from its parts (ChartFrame, scales, marks,
   tooltip, table twin) so they read and behave like the rest of the kit:
   - RankedBars: ranked horizontal bars in one hue, value at the tip, compare ghost tick, and a second
     figure column on the right (Categories: contribution margin beside net sales).
   - DotStrip: one row per film, one dot per show along a shared x (SPH), a median tick per row and the
     compare period's median as a ghost tick. Dots are slot 1 throughout (rows separate the films). */
import { useMemo, useRef, useState } from "react";
import { ChartFrame, ChartTooltip, TipNote, TipRow, TipTitle, handleIndexKeys, relDeltaText } from "../../charts";
import type { TooltipAnchor } from "../../charts/ChartTooltip";
import { ChartTable } from "../../charts/ChartTable";
import { XAxis } from "../../charts/Axis";
import { hBarPath } from "../../charts/marks";
import { fitText, maxTextWidth, textWidth } from "../../charts/measure";
import { hoverColor } from "../../charts/palette";
import { band, linear, niceDomain, niceTicks } from "../../charts/scales";
import { toClient } from "../../charts/svgPoint";

/* ---------------- RankedBars ---------------- */

export interface RankedRow {
  key: string;
  label: string;
  value: number;
  compare?: number | null;
  /** Second column text (already formatted). */
  second: string;
  /** Extra tooltip line. */
  note?: string;
}

export interface RankedBarsProps {
  rows: RankedRow[];
  valueFormat: (v: number) => string;
  valueLabel: string;
  secondLabel: string;
  compareLabel?: string;
  selectedKey?: string | null;
  onSelect?: (key: string) => void;
  tableView?: boolean;
  ariaLabel: string;
  rowHeight?: number;
}

export function RankedBars({ rows, valueFormat, valueLabel, secondLabel, compareLabel = "Compare", selectedKey, onSelect, tableView, ariaLabel, rowHeight = 38 }: RankedBarsProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const sorted = useMemo(() => [...rows].sort((a, b) => b.value - a.value), [rows]);
  const total = sorted.reduce((a, b) => a + Math.max(0, b.value), 0);

  if (tableView) {
    const hasCmp = sorted.some((r) => r.compare != null);
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "label", header: "Name" },
          { key: "value", header: valueLabel, align: "right" },
          { key: "share", header: "Share", align: "right" },
          ...(hasCmp ? [{ key: "compare", header: compareLabel, align: "right" as const }, { key: "delta", header: "Change", align: "right" as const }] : []),
          { key: "second", header: secondLabel, align: "right" },
        ]}
        rows={sorted.map((r) => ({
          label: r.label,
          value: valueFormat(r.value),
          share: total ? `${((r.value / total) * 100).toFixed(1)}%` : "–",
          compare: r.compare == null ? "–" : valueFormat(r.compare),
          delta: relDeltaText(r.value, r.compare) ?? "–",
          second: r.second,
        }))}
      />
    );
  }

  const head = 20;
  const height = head + sorted.length * rowHeight + 6;
  const tip = active != null ? sorted[active] : null;
  const dom = niceDomain(sorted.flatMap((r) => [r.value, r.compare ?? 0]), { zero: true, count: 4 });

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      ariaLabel={ariaLabel}
      onKeyDown={(e) =>
        handleIndexKeys(
          e,
          sorted.length,
          active,
          (i) => {
            setActive(i);
            setAnchor(null);
          },
          onSelect ? (i) => onSelect(sorted[i].key) : undefined,
        )
      }
      onBlur={() => {
        setActive(null);
        setAnchor(null);
      }}
      onPointerLeave={() => {
        setActive(null);
        setAnchor(null);
      }}
    >
      {(width) => {
        const labelW = Math.min(Math.max(56, maxTextWidth(sorted.map((r) => r.label), 12, 500) + 14), Math.floor(width * 0.36));
        const secondW = Math.max(textWidth(secondLabel, 12, 500), maxTextWidth(sorted.map((r) => r.second), 12, 600)) + 8;
        const valueW = maxTextWidth(sorted.map((r) => valueFormat(r.value)), 12, 600) + 10;
        const x0 = labelW;
        const x1 = width - secondW - 14 - valueW;
        const sx = linear([0, dom.max], [x0, x1]);
        const by = band(sorted.map((r) => r.key), [head, height - 6], 0.3, 0.1);
        const t = Math.min(22, by.bandwidth);
        let tipPt: { x: number; y: number } | null = null;
        return (
          <>
            <text className="adm-tick" x={width - 6} y={11} textAnchor="end">
              {secondLabel}
            </text>
            <text className="adm-tick" x={x0 + 2} y={11}>
              {valueLabel}
            </text>
            <line x1={width - secondW - 6} x2={width - secondW - 6} y1={head - 2} y2={height - 4} style={{ stroke: "var(--viz-grid)" }} />
            <line x1={Math.round(x0) + 0.5} x2={Math.round(x0) + 0.5} y1={head - 2} y2={height - 4} style={{ stroke: "var(--viz-axis)" }} />
            {sorted.map((r, i) => {
              const yb = by(r.key) + (by.bandwidth - t) / 2;
              const end = sx(Math.max(0, r.value));
              const hov = active === i;
              const sel = selectedKey === r.key;
              const dim = selectedKey != null && !sel;
              if (hov) tipPt = { x: end, y: yb };
              return (
                <g
                  key={r.key}
                  onPointerMove={(e) => {
                    setActive(i);
                    setAnchor({ x: e.clientX, y: e.clientY });
                  }}
                  onClick={onSelect ? () => onSelect(r.key) : undefined}
                  style={{ cursor: onSelect ? "pointer" : undefined }}
                >
                  <rect x={0} y={by(r.key) - (by.step - by.bandwidth) / 2} width={width} height={by.step} fill="transparent" />
                  <text className="adm-tick" x={x0 - 10} y={yb + t / 2} textAnchor="end" dominantBaseline="central" style={{ fill: sel || hov ? "var(--fg)" : "var(--fg-2)", fontWeight: sel ? 650 : 500 }}>
                    {fitText(r.label, labelW - 14, 12, 500)}
                  </text>
                  <path className="adm-anim" d={hBarPath(yb, t, x0, end)} style={{ fill: hov ? hoverColor("var(--viz-1)") : "var(--viz-1)", opacity: dim ? 0.45 : 1 }} />
                  {r.compare != null && <rect x={sx(r.compare) - 1} y={yb - 3} width={2} height={t + 6} rx={1} style={{ fill: "var(--viz-ghost)" }} pointerEvents="none" />}
                  <text className="adm-label" x={Math.max(end, r.compare != null ? sx(r.compare) + 2 : end) + 6} y={yb + t / 2} dominantBaseline="central">
                    {valueFormat(r.value)}
                  </text>
                  <text className="adm-label" x={width - 6} y={yb + t / 2} textAnchor="end" dominantBaseline="central">
                    {r.second}
                  </text>
                  {sel && <rect x={0} y={yb} width={3} height={t} rx={1.5} style={{ fill: "var(--mark)" }} />}
                </g>
              );
            })}
            <ChartTooltip anchor={tip ? (anchor ?? (tipPt ? toClient(svgRef.current, (tipPt as { x: number }).x, (tipPt as { y: number }).y) : null)) : null}>
              {tip && (
                <>
                  <TipTitle>{tip.label}</TipTitle>
                  <TipRow color="var(--viz-1)" swatch="rect" value={valueFormat(tip.value)} label={valueLabel} sub={total ? `${((tip.value / total) * 100).toFixed(1)}%` : undefined} />
                  <TipRow swatch="none" value={tip.second} label={secondLabel} muted />
                  {tip.compare != null && (
                    <TipNote>
                      {compareLabel}: <span className="tnum text-fg">{valueFormat(tip.compare)}</span>
                      {relDeltaText(tip.value, tip.compare) ? <> · {relDeltaText(tip.value, tip.compare)}</> : null}
                    </TipNote>
                  )}
                  {tip.note && <TipNote>{tip.note}</TipNote>}
                </>
              )}
            </ChartTooltip>
          </>
        );
      }}
    </ChartFrame>
  );
}

/* ---------------- DotStrip ---------------- */

export interface StripDot {
  id: string;
  x: number;
  /** Tooltip title and sub lines. */
  title: string;
  lines: { label: string; value: string }[];
}

export interface StripRow {
  key: string;
  label: string;
  dots: StripDot[];
  median: number | null;
  compareMedian: number | null;
}

export interface DotStripProps {
  rows: StripRow[];
  format: (v: number) => string;
  xLabel: string;
  compareLabel?: string;
  onSelect?: (id: string) => void;
  tableView?: boolean;
  ariaLabel: string;
  rowHeight?: number;
}

/** Deterministic vertical jitter in [-1, 1] from an id, so dots don't reshuffle between renders. */
function jitter(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (((h >>> 0) % 1000) / 1000) * 2 - 1;
}

export function DotStrip({ rows, format, xLabel, compareLabel = "Compare", onSelect, tableView, ariaLabel, rowHeight = 44 }: DotStripProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<{ r: number; d: number } | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "label", header: "Film" },
          { key: "n", header: "Shows", align: "right" },
          { key: "min", header: "Lowest", align: "right" },
          { key: "median", header: "Median", align: "right" },
          { key: "max", header: "Highest", align: "right" },
          { key: "cmp", header: `Median, ${compareLabel}`, align: "right" },
        ]}
        rows={rows.map((r) => {
          const xs = r.dots.map((d) => d.x);
          return {
            label: r.label,
            n: String(r.dots.length),
            min: xs.length ? format(Math.min(...xs)) : "–",
            median: r.median == null ? "–" : format(r.median),
            max: xs.length ? format(Math.max(...xs)) : "–",
            cmp: r.compareMedian == null ? "–" : format(r.compareMedian),
          };
        })}
      />
    );
  }

  const all = rows.flatMap((r) => [...r.dots.map((d) => d.x), r.compareMedian ?? NaN]).filter(Number.isFinite);
  const xt = niceTicks(all.length ? Math.min(...all) : 0, all.length ? Math.max(...all) : 1, 5);
  const bottom = 40;
  const height = rows.length * rowHeight + bottom + 4;
  const tipRow = active ? rows[active.r] : null;
  const tipDot = active && tipRow ? tipRow.dots[active.d] : null;

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      ariaLabel={ariaLabel}
      onKeyDown={(e) => {
        if (!rows.length) return;
        const cur = active ?? { r: 0, d: -1 };
        let next: { r: number; d: number } | null;
        if (e.key === "ArrowRight") next = { r: cur.r, d: Math.min(rows[cur.r].dots.length - 1, cur.d + 1) };
        else if (e.key === "ArrowLeft") next = { r: cur.r, d: Math.max(0, cur.d - 1) };
        else if (e.key === "ArrowDown") {
          const r = Math.min(rows.length - 1, cur.r + (active ? 1 : 0));
          next = { r, d: Math.min(Math.max(0, cur.d), rows[r].dots.length - 1) };
        } else if (e.key === "ArrowUp") {
          const r = Math.max(0, cur.r - 1);
          next = { r, d: Math.min(Math.max(0, cur.d), rows[r].dots.length - 1) };
        } else if (e.key === "Home") next = { r: cur.r, d: 0 };
        else if (e.key === "End") next = { r: cur.r, d: rows[cur.r].dots.length - 1 };
        else if (e.key === "Escape") next = null;
        else if ((e.key === "Enter" || e.key === " ") && active && onSelect) {
          e.preventDefault();
          const dot = rows[active.r].dots[active.d];
          if (dot) onSelect(dot.id);
          return;
        } else return;
        e.preventDefault();
        setAnchor(null);
        setActive(next && next.d >= 0 ? next : null);
      }}
      onBlur={() => {
        setActive(null);
        setAnchor(null);
      }}
      onPointerLeave={() => {
        setActive(null);
        setAnchor(null);
      }}
      cursor={onSelect && active ? "pointer" : undefined}
    >
      {(width) => {
        const labelW = Math.min(Math.max(64, maxTextWidth(rows.map((r) => r.label), 12, 600) + 16), Math.floor(width * 0.3));
        const x0 = labelW + 8;
        const x1 = width - 14;
        const sx = linear([xt.min, xt.max], [x0, x1]);
        const yOf = (ri: number) => ri * rowHeight + rowHeight / 2 + 2;
        const amp = Math.min(11, rowHeight / 2 - 8);
        let tipPt: { x: number; y: number } | null = null;
        return (
          <>
            {xt.ticks.map((v) => (
              <line key={`g${v}`} x1={Math.round(sx(v)) + 0.5} x2={Math.round(sx(v)) + 0.5} y1={2} y2={rows.length * rowHeight + 2} style={{ stroke: "var(--viz-grid)" }} />
            ))}
            <XAxis ticks={xt.ticks.map((v) => ({ x: sx(v), label: format(v) }))} y={rows.length * rowHeight + 4} x0={x0} x1={x1} width={width} />
            <text className="adm-tick" x={(x0 + x1) / 2} y={height - 4} textAnchor="middle">
              {xLabel}
            </text>
            {rows.map((r, ri) => {
              const cy = yOf(ri);
              return (
                <g key={r.key}>
                  {ri > 0 && <line x1={0} x2={width} y1={ri * rowHeight + 2.5} y2={ri * rowHeight + 2.5} style={{ stroke: "var(--viz-grid)" }} />}
                  <text className="adm-tick" x={labelW} y={cy - 7} textAnchor="end" dominantBaseline="central" style={{ fill: "var(--fg)", fontWeight: 600 }}>
                    {fitText(r.label, labelW - 4, 12, 600)}
                  </text>
                  <text className="adm-tick" x={labelW} y={cy + 8} textAnchor="end" dominantBaseline="central">
                    {r.dots.length} {r.dots.length === 1 ? "show" : "shows"}
                  </text>
                  {r.dots.map((d, di) => {
                    const cx = sx(d.x);
                    const y = cy + jitter(d.id) * amp;
                    const on = active?.r === ri && active.d === di;
                    if (on) tipPt = { x: cx, y };
                    return <circle key={d.id} cx={cx} cy={y} r={on ? 5 : 3.5} style={{ fill: "var(--viz-1)", fillOpacity: on ? 1 : 0.55, stroke: on ? "var(--viz-surface)" : "none", strokeWidth: 1.5 }} pointerEvents="none" />;
                  })}
                  {r.compareMedian != null && <rect x={sx(r.compareMedian) - 1} y={cy - amp - 6} width={2} height={amp * 2 + 12} rx={1} style={{ fill: "var(--viz-ghost)" }} pointerEvents="none" />}
                  {r.median != null && <rect x={sx(r.median) - 1.5} y={cy - amp - 6} width={3} height={amp * 2 + 12} rx={1.5} style={{ fill: "var(--fg)" }} pointerEvents="none" />}
                  <rect
                    x={x0 - 6}
                    y={ri * rowHeight + 2}
                    width={x1 - x0 + 12}
                    height={rowHeight}
                    fill="transparent"
                    onPointerMove={(e) => {
                      const rect = svgRef.current?.getBoundingClientRect();
                      if (!rect || !r.dots.length) return;
                      const px = e.clientX - rect.left;
                      const py = e.clientY - rect.top;
                      let best = -1;
                      let bd = Infinity;
                      r.dots.forEach((d, di) => {
                        const dx = sx(d.x) - px;
                        const dy = (cy + jitter(d.id) * amp - py) * 0.6;
                        const dist = dx * dx + dy * dy;
                        if (dist < bd) {
                          bd = dist;
                          best = di;
                        }
                      });
                      setActive(best >= 0 ? { r: ri, d: best } : null);
                      setAnchor({ x: e.clientX, y: e.clientY });
                    }}
                    onClick={() => {
                      if (onSelect && active?.r === ri && r.dots[active.d]) onSelect(r.dots[active.d].id);
                    }}
                  />
                </g>
              );
            })}
            <ChartTooltip anchor={tipDot ? (anchor ?? (tipPt ? toClient(svgRef.current, (tipPt as { x: number }).x, (tipPt as { y: number }).y) : null)) : null}>
              {tipDot && tipRow && (
                <>
                  <TipTitle>{tipDot.title}</TipTitle>
                  <TipRow color="var(--viz-1)" swatch="dot" value={format(tipDot.x)} label={xLabel} />
                  {tipDot.lines.map((l) => (
                    <TipRow key={l.label} swatch="none" value={l.value} label={l.label} muted />
                  ))}
                  <TipNote>
                    {tipRow.label} median <span className="tnum text-fg">{tipRow.median == null ? "–" : format(tipRow.median)}</span>
                    {tipRow.compareMedian != null && (
                      <>
                        {" "}
                        · {compareLabel} <span className="tnum">{format(tipRow.compareMedian)}</span>
                      </>
                    )}
                    {onSelect ? <span className="mt-0.5 block">Click for the show</span> : null}
                  </TipNote>
                </>
              )}
            </ChartTooltip>
          </>
        );
      }}
    </ChartFrame>
  );
}
