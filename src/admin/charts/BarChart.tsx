/* BarChart (§7): ranked or ordered bars in one hue (slot 1) unless `tone` or `dimension`.
   Bars ≤ 24px with a 4px rounded data end; value at the tip (never clipped); compare as a
   2px ghost tick; horizontal bars carry their label in a measured left gutter. */
import { useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useDisplay } from "../state/theme";
import { ChartFrame } from "./ChartFrame";
import { toClient } from "./svgPoint";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { YAxis } from "./Axis";
import { hBarPath, vBarPath } from "./marks";
import { band, linear, niceDomain, thinTicks } from "./scales";
import { tickLabels } from "./ticks";
import { fitText, maxTextWidth, textWidth } from "./measure";
import { colorFor, hoverColor, slotFor, STATUS_COLOR, type Dimension } from "./palette";
import { HATCH_45, patternFor } from "./hatch";
import { handleIndexKeys, relDeltaText } from "./interaction";

export interface BarDatum {
  key: string;
  label: string;
  value: number | null;
  compare?: number | null;
  /** 45° hatch (projection / estimate). */
  hatch?: boolean;
  /** default = slot 1 · muted = Other neutral · warning/danger = status (with a status chart only) · or any CSS colour var */
  tone?: "default" | "muted" | "warning" | "danger" | string;
  /** Extra tooltip line. */
  note?: string;
}

export interface BarChartProps {
  data: BarDatum[];
  orientation?: "h" | "v";
  valueFormat: (v: number) => string;
  /** Tick format for the value axis (vertical bars without values). */
  tickFormat?: (v: number) => string;
  sort?: "desc" | "asc" | "none";
  showValues?: boolean;
  onSelect?: (key: string) => void;
  selectedKey?: string | null;
  /** Fold the tail beyond N bars into a neutral "Other" bar. */
  maxBars?: number;
  /** Total height. Horizontal default: 34px per bar. */
  height?: number;
  /** Colour each bar by entity (screen, movie, channel, payment). */
  dimension?: Dimension;
  compareLabel?: string;
  /** Label for the value in tooltips ("Net sales"). */
  valueLabel?: string;
  tableView?: boolean;
  ariaLabel?: string;
  well?: boolean;
  className?: string;
}

function toneColor(tone: BarDatum["tone"], fallback: string): string {
  if (!tone || tone === "default") return fallback;
  if (tone === "muted") return "var(--viz-other)";
  if (tone === "warning") return STATUS_COLOR.warning;
  if (tone === "danger") return STATUS_COLOR.danger;
  return tone;
}

export function BarChart(props: BarChartProps) {
  const {
    data,
    orientation = "h",
    valueFormat,
    tickFormat,
    sort = "none",
    showValues = true,
    onSelect,
    selectedKey,
    maxBars,
    dimension,
    compareLabel = "Compare",
    valueLabel,
    tableView,
    ariaLabel,
    well = true,
    className,
  } = props;
  const patterns = useDisplay((s) => s.patterns);
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);

  const rows = useMemo(() => {
    let r = [...data];
    if (sort !== "none") r.sort((a, b) => (sort === "desc" ? (b.value ?? -Infinity) - (a.value ?? -Infinity) : (a.value ?? Infinity) - (b.value ?? Infinity)));
    if (maxBars && r.length > maxBars) {
      const head = r.slice(0, maxBars - 1);
      const tail = r.slice(maxBars - 1);
      const sum = tail.reduce((a, b) => a + (b.value ?? 0), 0);
      const csum = tail.every((t) => t.compare != null) ? tail.reduce((a, b) => a + (b.compare ?? 0), 0) : undefined;
      r = [...head, { key: "__other", label: `Other (${tail.length})`, value: sum, compare: csum, tone: "muted" }];
    }
    return r;
  }, [data, sort, maxBars]);

  const n = rows.length;
  const height = props.height ?? (orientation === "h" ? Math.max(60, n * 34 + 12) : 240);

  const color = (d: BarDatum) => toneColor(d.tone, dimension ? colorFor(dimension, d.key) : "var(--viz-1)");

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "label", header: "Name" },
          { key: "value", header: valueLabel ?? "Value", align: "right" },
          ...(rows.some((r) => r.compare != null) ? [{ key: "compare", header: compareLabel, align: "right" as const }, { key: "delta", header: "Change", align: "right" as const }] : []),
        ]}
        rows={rows.map((r) => ({
          label: r.label,
          value: r.value == null ? "–" : valueFormat(r.value),
          compare: r.compare == null ? "–" : valueFormat(r.compare),
          delta: relDeltaText(r.value, r.compare) ?? "–",
        }))}
      />
    );
  }

  const values = rows.flatMap((r) => [r.value ?? 0, r.compare ?? 0]);
  const dom = niceDomain(values, { zero: true, count: 4 });
  const valueLabels = rows.map((r) => (r.value == null ? "–" : valueFormat(r.value)));
  const valueW = showValues ? maxTextWidth(valueLabels, 12, 600) + 8 : 0;

  const tip = active != null && rows[active] ? rows[active] : null;
  const total = rows.reduce((a, b) => a + Math.max(0, b.value ?? 0), 0);

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      well={well}
      className={className}
      ariaLabel={ariaLabel ?? `Bar chart of ${n} bars`}
      onKeyDown={(e) => {
        handleIndexKeys(e, n, active, (i) => {
          setActive(i);
          if (i == null) setAnchor(null);
        }, onSelect ? (i) => rows[i].key !== "__other" && onSelect(rows[i].key) : undefined);
      }}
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
        if (orientation === "h") {
          const labelW = Math.min(Math.max(48, maxTextWidth(rows.map((r) => r.label), 12, 500) + 12), Math.floor(width * 0.42));
          const x0 = labelW;
          const x1 = width - Math.max(12, valueW + 6);
          const sx = linear([dom.min, dom.max], [x0, x1]);
          const by = band(rows.map((r) => r.key), [6, height - 6], 0.28, 0.1);
          const t = Math.min(24, by.bandwidth);
          const zx = sx(0);
          return (
            <>
              <line x1={Math.round(zx) + 0.5} x2={Math.round(zx) + 0.5} y1={4} y2={height - 4} style={{ stroke: "var(--viz-axis)" }} />
              {rows.map((r, i) => {
                const yb = by(r.key) + (by.bandwidth - t) / 2;
                const c = color(r);
                const hov = active === i;
                const sel = selectedKey === r.key;
                const v = r.value ?? 0;
                const end = sx(v);
                const pat = r.hatch ? HATCH_45 : patternFor(dimension ? slotFor(dimension, r.key) : undefined, patterns);
                const label = fitText(r.label, labelW - 12, 12, 500);
                const vl = valueLabels[i];
                const vw = textWidth(vl, 12, 600);
                const outsideX = v >= 0 ? end + 6 : end - 6;
                const fitsOutside = v >= 0 ? outsideX + vw <= width - 2 : outsideX - vw >= x0;
                return (
                  <g
                    key={r.key}
                    onPointerMove={(e) => {
                      setActive(i);
                      setAnchor({ x: e.clientX, y: e.clientY });
                    }}
                    onClick={onSelect && r.key !== "__other" ? () => onSelect(r.key) : undefined}
                    style={{ cursor: onSelect && r.key !== "__other" ? "pointer" : undefined }}
                  >
                    <rect x={0} y={by(r.key) - (by.step - by.bandwidth) / 2} width={width} height={by.step} fill="transparent" />
                    <text className="adm-tick" x={x0 - 10} y={yb + t / 2} textAnchor="end" dominantBaseline="central" style={{ fill: sel || hov ? "var(--fg)" : "var(--fg-2)", fontWeight: sel ? 650 : 500 }}>
                      {label}
                    </text>
                    {r.value != null && (
                      <>
                        <path className="adm-anim" d={hBarPath(yb, t, zx, end)} style={{ fill: hov ? hoverColor(c) : c }} />
                        {pat && <path d={hBarPath(yb, t, zx, end)} fill={`url(#${pat})`} pointerEvents="none" />}
                      </>
                    )}
                    {r.compare != null && <rect x={sx(r.compare) - 1} y={yb - 2} width={2} height={t + 4} rx={1} style={{ fill: "var(--viz-ghost)" }} pointerEvents="none" />}
                    {showValues && r.value != null && (
                      <text className="adm-label" x={fitsOutside ? outsideX : v >= 0 ? end - 6 : end + 6} y={yb + t / 2} textAnchor={(v >= 0) === fitsOutside ? "start" : "end"} dominantBaseline="central" style={!fitsOutside ? { fill: "var(--color-ivory-50)" } : undefined}>
                        {vl}
                      </text>
                    )}
                    {sel && <rect x={0} y={yb} width={3} height={t} rx={1.5} style={{ fill: "var(--mark)" }} />}
                  </g>
                );
              })}
              {tip && (
                <ChartTooltip anchor={anchor ?? toClient(svgRef.current, sx(tip.value ?? 0), by(tip.key))}>
                  <BarTip d={tip} fmt={valueFormat} total={total} valueLabel={valueLabel} compareLabel={compareLabel} color={color(tip)} />
                </ChartTooltip>
              )}
            </>
          );
        }

        // Vertical
        const top = showValues ? 22 : 10;
        const bottom = 28;
        const yLabels = tickLabels(dom.ticks, tickFormat ?? valueFormat);
        const left = showValues ? 6 : Math.max(28, maxTextWidth(yLabels) + 14);
        const bx = band(rows.map((r) => r.key), [left, width - 6], 0.3, 0.15);
        const t = Math.min(24, bx.bandwidth);
        const sy = linear([dom.min, dom.max], [height - bottom, top]);
        const zy = sy(0);
        const ticks = thinTicks(
          rows.map((r) => ({ x: bx(r.key) + bx.bandwidth / 2, w: Math.min(textWidth(r.label, 12, 500), bx.step * 2.5), label: r.label, key: r.key })),
          8,
        );
        return (
          <>
            {!showValues && <YAxis ticks={dom.ticks.map((v, i) => ({ value: v, y: sy(v), label: yLabels[i] }))} x0={left} x1={width - 6} />}
            <line x1={left} x2={width - 6} y1={Math.round(zy) + 0.5} y2={Math.round(zy) + 0.5} style={{ stroke: "var(--viz-axis)" }} />
            {rows.map((r, i) => {
              const xb = bx(r.key) + (bx.bandwidth - t) / 2;
              const c = color(r);
              const hov = active === i;
              const end = sy(r.value ?? 0);
              const pat = r.hatch ? HATCH_45 : patternFor(dimension ? slotFor(dimension, r.key) : undefined, patterns);
              return (
                <g
                  key={r.key}
                  onPointerMove={(e) => {
                    setActive(i);
                    setAnchor({ x: e.clientX, y: e.clientY });
                  }}
                  onClick={onSelect && r.key !== "__other" ? () => onSelect(r.key) : undefined}
                  style={{ cursor: onSelect ? "pointer" : undefined }}
                >
                  <rect x={bx(r.key) - (bx.step - bx.bandwidth) / 2} y={0} width={bx.step} height={height} fill="transparent" />
                  {r.value != null && <path className="adm-anim" d={vBarPath(xb, t, zy, end)} style={{ fill: hov ? hoverColor(c) : c }} />}
                  {pat && r.value != null && <path d={vBarPath(xb, t, zy, end)} fill={`url(#${pat})`} pointerEvents="none" />}
                  {r.compare != null && <rect x={xb - 2} y={sy(r.compare) - 1} width={t + 4} height={2} rx={1} style={{ fill: "var(--viz-ghost)" }} pointerEvents="none" />}
                  {showValues && r.value != null && textWidth(valueLabels[i], 12, 600) <= bx.step + 4 && (
                    <text className="adm-label" x={xb + t / 2} y={Math.min(end, r.compare != null ? sy(r.compare) : end) - 6} textAnchor="middle">
                      {valueLabels[i]}
                    </text>
                  )}
                  {selectedKey === r.key && <rect x={xb} y={height - bottom + 3} width={t} height={3} rx={1.5} style={{ fill: "var(--mark)" }} />}
                </g>
              );
            })}
            {ticks.map((tk) => (
              <text key={tk.key} className="adm-tick" x={tk.x} y={height - bottom + 17} textAnchor="middle">
                {fitText(tk.label, Math.max(24, bx.step * 2.5), 12, 500)}
              </text>
            ))}
            {tip && (
              <ChartTooltip anchor={anchor}>
                <BarTip d={tip} fmt={valueFormat} total={total} valueLabel={valueLabel} compareLabel={compareLabel} color={color(tip)} />
              </ChartTooltip>
            )}
          </>
        );
      }}
    </ChartFrame>
  );
}

function BarTip({ d, fmt, total, valueLabel, compareLabel, color }: { d: BarDatum; fmt: (v: number) => string; total: number; valueLabel?: string; compareLabel: string; color: string }) {
  const dt = relDeltaText(d.value, d.compare);
  return (
    <>
      <TipTitle>{d.label}</TipTitle>
      <TipRow color={color} swatch="rect" value={d.value == null ? "–" : fmt(d.value)} label={valueLabel} sub={total > 0 && d.value != null && d.value >= 0 ? `${((d.value / total) * 100).toFixed(1)}%` : undefined} />
      {d.compare != null && (
        <TipNote>
          {compareLabel}: <span className={cn("tnum text-fg")}>{fmt(d.compare)}</span>
          {dt && <> · {dt}</>}
        </TipNote>
      )}
      {d.note && <TipNote>{d.note}</TipNote>}
    </>
  );
}
