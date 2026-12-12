/* StackedBar (§7): ≤ 4 series stacked per bar with a 2px surface gap; only the top segment gets the
   4px rounded end; total on the cap (absolute mode); `ordinal` uses the ordinal ramp instead of slots.
   Segment hover shows series, value and share, with the whole bar's breakdown beneath.
   Legend click isolates a series and re-bases the stack. */
import { useMemo, useRef, useState } from "react";
import { useDisplay } from "../state/theme";
import { ChartFrame } from "./ChartFrame";
import { localPoint } from "./svgPoint";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { YAxis } from "./Axis";
import { Legend } from "./Legend";
import { useIsolate } from "./isolate";
import { hBarPath, rectPath, vBarPath } from "./marks";
import { band, linear, niceDomain, thinTicks } from "./scales";
import { tickLabels } from "./ticks";
import { fitText, maxTextWidth, textWidth } from "./measure";
import { colorFor, hoverColor, ordinalColors, slotColor, slotFor, type Dimension } from "./palette";
import { patternFor } from "./hatch";
import { handleIndexKeys } from "./interaction";
import { pct } from "../metrics/format";

export interface StackSeries {
  key: string;
  label: string;
  color?: string;
}
export interface StackDatum {
  key: string;
  label: string;
  segments: { seriesKey: string; value: number }[];
  compareTotal?: number | null;
}

export interface StackedBarProps {
  data: StackDatum[];
  /** ≤ 4 series. */
  series: StackSeries[];
  mode?: "absolute" | "share";
  orientation?: "v" | "h";
  ordinal?: boolean;
  dimension?: Dimension;
  valueFormat: (v: number) => string;
  tickFormat?: (v: number) => string;
  height?: number;
  showTotals?: boolean;
  onSelect?: (key: string) => void;
  compareLabel?: string;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

const GAP = 2;

export function StackedBar(props: StackedBarProps) {
  const { data, series, mode = "absolute", orientation = "v", ordinal, dimension, valueFormat, tickFormat, onSelect, compareLabel = "Compare total", tableView, ariaLabel, className } = props;
  const patterns = useDisplay((s) => s.patterns);
  const svgRef = useRef<SVGSVGElement>(null);
  const iso = useIsolate();
  const [active, setActive] = useState<{ i: number; s: string | null } | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);

  const colors = useMemo(() => {
    const ord = ordinal ? ordinalColors(series.length) : null;
    return new Map(series.map((s, i) => [s.key, s.color ?? (ord ? ord[i] : dimension ? colorFor(dimension, s.key) : slotColor(i + 1))]));
  }, [series, ordinal, dimension]);
  const pattern = (key: string, i: number) => (ordinal ? null : patternFor(dimension ? slotFor(dimension, key) : i + 1, patterns));

  const shown = series.filter((s) => iso.visible(s.key));
  const rows = useMemo(
    () =>
      data.map((d) => {
        const total = d.segments.reduce((a, b) => a + b.value, 0);
        const vals = shown.map((s) => d.segments.find((x) => x.seriesKey === s.key)?.value ?? 0);
        const shownTotal = vals.reduce((a, b) => a + b, 0);
        return { d, total, vals, shownTotal };
      }),
    [data, shown],
  );
  const n = data.length;
  const height = props.height ?? (orientation === "h" ? Math.max(60, n * 34 + 12) : 260);
  const showTotals = props.showTotals ?? mode === "absolute";

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[{ key: "label", header: "Name" }, ...series.map((s) => ({ key: s.key, header: s.label, align: "right" as const })), { key: "total", header: "Total", align: "right" }]}
        rows={rows.map((r) => {
          const o: Record<string, unknown> = { label: r.d.label, total: valueFormat(r.total) };
          for (const s of series) {
            const v = r.d.segments.find((x) => x.seriesKey === s.key)?.value ?? 0;
            o[s.key] = mode === "share" ? `${valueFormat(v)} (${r.total ? pct(v / r.total, 0) : "–"})` : valueFormat(v);
          }
          return o;
        })}
      />
    );
  }

  const maxVal = mode === "share" ? 1 : Math.max(0, ...rows.map((r) => Math.max(r.shownTotal, iso.isolated ? 0 : r.d.compareTotal ?? 0)));
  const dom = niceDomain([0, maxVal], { zero: true, count: 4 });
  const domMax = mode === "share" ? 1 : dom.max;
  const fmtTick = mode === "share" ? (v: number) => `${Math.round(v * 100)}%` : tickFormat ?? valueFormat;
  const tip = active ? rows[active.i] : null;

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      className={className}
      ariaLabel={ariaLabel ?? `Stacked bars: ${series.map((s) => s.label).join(", ")}`}
      header={<Legend items={series.map((s, i) => ({ key: s.key, label: s.label, color: colors.get(s.key)!, kind: "rect", hatch: pattern(s.key, i) }))} isolated={iso.isolated} onToggle={iso.toggle} />}
      onKeyDown={(e) =>
        handleIndexKeys(e, n, active?.i ?? null, (i) => {
          setActive(i == null ? null : { i, s: null });
          if (i == null) setAnchor(null);
          else {
            const r = svgRef.current?.getBoundingClientRect();
            if (r) setAnchor({ x: r.left + ((i + 0.5) / n) * r.width, y: r.top + 20 });
          }
        }, onSelect ? (i) => onSelect(data[i].key) : undefined)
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
        const vertical = orientation === "v";
        const top = showTotals && vertical ? 22 : 10;
        const bottom = vertical ? 28 : 8;
        const ticks = dom.ticks.filter((v) => v <= domMax + 1e-9);
        const yLabels = tickLabels(ticks, fmtTick);
        const totalW = showTotals ? maxTextWidth(rows.map((r) => valueFormat(r.shownTotal)), 12, 600) + 10 : 10;
        const left = vertical ? Math.max(28, maxTextWidth(yLabels) + 14) : Math.min(Math.max(48, maxTextWidth(data.map((d) => d.label)) + 18), width * 0.4);
        const right = vertical ? 8 : totalW;
        const cross = band(data.map((d) => d.key), vertical ? [left, width - right] : [6, height - 6], 0.3, 0.15);
        const th = Math.min(24, cross.bandwidth);
        const val = vertical ? linear([0, domMax], [height - bottom, top]) : linear([0, domMax], [left, width - right]);

        return (
          <>
            {vertical && <YAxis ticks={ticks.map((v, i) => ({ value: v, y: val(v), label: yLabels[i] }))} x0={left} x1={width - right} />}
            {vertical ? (
              <line x1={left} x2={width - right} y1={Math.round(val(0)) + 0.5} y2={Math.round(val(0)) + 0.5} style={{ stroke: "var(--viz-axis)" }} />
            ) : (
              <line x1={Math.round(left) + 0.5} x2={Math.round(left) + 0.5} y1={4} y2={height - 4} style={{ stroke: "var(--viz-axis)" }} />
            )}
            {rows.map((r, i) => {
              const c0 = cross(r.d.key) + (cross.bandwidth - th) / 2;
              const denom = mode === "share" ? r.shownTotal || 1 : 1;
              let acc = 0;
              const segs = shown.map((s, si) => {
                const v = r.vals[si] / denom;
                const a = val(acc);
                acc += v;
                const b = val(acc);
                return { s, a, b, v: r.vals[si] };
              });
              const nonzero = segs.filter((g) => Math.abs(g.b - g.a) >= 0.5);
              const lastKey = nonzero.length ? nonzero[nonzero.length - 1].s.key : null;
              return (
                <g
                  key={r.d.key}
                  onPointerMove={(e) => {
                    const p = localPoint(svgRef.current, e);
                    const pos = vertical ? p.y : p.x;
                    const hit = segs.find((g) => (vertical ? pos <= g.a && pos >= g.b : pos >= g.a && pos <= g.b));
                    setActive({ i, s: hit?.s.key ?? null });
                    setAnchor({ x: e.clientX, y: e.clientY });
                  }}
                  onClick={onSelect ? () => onSelect(r.d.key) : undefined}
                  style={{ cursor: onSelect ? "pointer" : undefined }}
                >
                  {vertical ? (
                    <rect x={cross(r.d.key) - (cross.step - cross.bandwidth) / 2} y={0} width={cross.step} height={height} fill="transparent" />
                  ) : (
                    <rect x={0} y={cross(r.d.key) - (cross.step - cross.bandwidth) / 2} width={width} height={cross.step} fill="transparent" />
                  )}
                  {nonzero.map((g, gi) => {
                    const isFirst = gi === 0;
                    const isLast = g.s.key === lastKey;
                    const color = colors.get(g.s.key)!;
                    const hov = active?.i === i && active.s === g.s.key;
                    const pat = pattern(g.s.key, series.findIndex((s) => s.key === g.s.key));
                    let d: string;
                    if (vertical) {
                      const y0 = g.a - (isFirst ? 0 : GAP / 2);
                      const y1 = g.b + (isLast ? 0 : GAP / 2);
                      d = isLast ? vBarPath(c0, th, y0, y1) : rectPath(c0, y1, th, y0 - y1);
                    } else {
                      const x0 = g.a + (isFirst ? 0 : GAP / 2);
                      const x1 = g.b - (isLast ? 0 : GAP / 2);
                      d = isLast ? hBarPath(c0, th, x0, x1) : rectPath(x0, c0, x1 - x0, th);
                    }
                    return (
                      <g key={g.s.key}>
                        <path className="adm-anim" d={d} style={{ fill: hov ? hoverColor(color) : color }} />
                        {pat && <path d={d} fill={`url(#${pat})`} pointerEvents="none" />}
                      </g>
                    );
                  })}
                  {mode === "absolute" && !iso.isolated && r.d.compareTotal != null &&
                    (vertical ? (
                      <rect x={c0 - 2} y={val(r.d.compareTotal) - 1} width={th + 4} height={2} rx={1} style={{ fill: "var(--viz-ghost)" }} pointerEvents="none" />
                    ) : (
                      <rect x={val(r.d.compareTotal) - 1} y={c0 - 2} width={2} height={th + 4} rx={1} style={{ fill: "var(--viz-ghost)" }} pointerEvents="none" />
                    ))}
                  {showTotals && mode === "absolute" && (() => {
                    const label = valueFormat(r.shownTotal);
                    const lw = textWidth(label, 12, 600);
                    if (vertical) {
                      if (lw > cross.step + 4) return null;
                      const capY = Math.min(val(r.shownTotal), r.d.compareTotal != null && !iso.isolated ? val(r.d.compareTotal) : Infinity);
                      return (
                        <text className="adm-label" x={c0 + th / 2} y={capY - 6} textAnchor="middle">
                          {label}
                        </text>
                      );
                    }
                    return (
                      <text className="adm-label" x={val(r.shownTotal) + 6} y={c0 + th / 2} dominantBaseline="central">
                        {label}
                      </text>
                    );
                  })()}
                  {!vertical && (
                    <text className="adm-tick" x={left - 10} y={c0 + th / 2} textAnchor="end" dominantBaseline="central">
                      {fitText(r.d.label, left - 14)}
                    </text>
                  )}
                </g>
              );
            })}
            {vertical &&
              thinTicks(
                data.map((d) => ({ key: d.key, x: cross(d.key) + cross.bandwidth / 2, w: textWidth(d.label, 12, 500), label: d.label })),
                8,
              ).map((t) => (
                <text key={t.key} className="adm-tick" x={t.x} y={height - bottom + 17} textAnchor="middle">
                  {t.label}
                </text>
              ))}
            {tip && (
              <ChartTooltip anchor={anchor}>
                <TipTitle>{tip.d.label}</TipTitle>
                {active?.s ? (
                  (() => {
                    const si = shown.findIndex((s) => s.key === active.s);
                    const v = tip.vals[si];
                    return <TipRow color={colors.get(active.s!)} swatch="rect" value={valueFormat(v)} label={shown[si].label} sub={tip.shownTotal ? pct(v / tip.shownTotal, 0) : undefined} />;
                  })()
                ) : null}
                <TipNote>
                  {[...shown]
                    .map((s, si) => ({ s, v: tip.vals[si] }))
                    .reverse()
                    .map(({ s, v }) => (
                      <span key={s.key} className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5">
                          <span className="size-2 rounded-[2px]" style={{ background: colors.get(s.key) }} />
                          {s.label}
                        </span>
                        <span className="tnum text-fg">
                          {valueFormat(v)} · {tip.shownTotal ? pct(v / tip.shownTotal, 0) : "–"}
                        </span>
                      </span>
                    ))}
                  <span className="mt-1 flex justify-between gap-3">
                    <span>Total</span>
                    <span className="tnum text-fg">{valueFormat(tip.shownTotal)}</span>
                  </span>
                  {tip.d.compareTotal != null && !iso.isolated && (
                    <span className="flex justify-between gap-3">
                      <span>{compareLabel}</span>
                      <span className="tnum">{valueFormat(tip.d.compareTotal)}</span>
                    </span>
                  )}
                </TipNote>
              </ChartTooltip>
            )}
          </>
        );
      }}
    </ChartFrame>
  );
}
