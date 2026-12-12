/* Dumbbell (§7): two dots per row (a hollow, b filled, same hue) joined by a 2px line; delta printed at the right.
   Used for before/after: target → actual prep time, weekday vs weekend, current vs compare. */
import { useMemo, useRef, useState } from "react";
import { ChartFrame } from "./ChartFrame";
import { toClient } from "./svgPoint";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { XAxis } from "./Axis";
import { Legend } from "./Legend";
import { band, linear, niceDomain } from "./scales";
import { tickLabels } from "./ticks";
import { fitText, maxTextWidth } from "./measure";
import { handleIndexKeys } from "./interaction";

export interface DumbbellRow {
  key: string;
  label: string;
  a: number | null;
  b: number | null;
}

export interface DumbbellProps {
  rows: DumbbellRow[];
  aLabel: string;
  bLabel: string;
  format: (v: number) => string;
  /** Format for the delta column (default: signed `format`). */
  deltaFormat?: (d: number) => string;
  sort?: "delta" | "b" | "none";
  /** "down": b > a is bad (prep time over target) → delta text in danger. Default neutral text. */
  direction?: "up" | "down" | "neutral";
  height?: number;
  zero?: boolean;
  /** Force a tick step in data units, e.g. 60_000 for whole minutes on a duration axis. */
  tickStep?: number;
  onSelect?: (key: string) => void;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function Dumbbell({ rows, aLabel, bLabel, format, deltaFormat, sort = "none", direction = "neutral", zero, tickStep, onSelect, tableView, ariaLabel, className, ...rest }: DumbbellProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const sorted = useMemo(() => {
    const r = [...rows];
    if (sort === "delta") r.sort((x, y) => Math.abs((y.b ?? 0) - (y.a ?? 0)) - Math.abs((x.b ?? 0) - (x.a ?? 0)));
    if (sort === "b") r.sort((x, y) => (y.b ?? 0) - (x.b ?? 0));
    return r;
  }, [rows, sort]);
  const dfmt = deltaFormat ?? ((d: number) => (d > 0 ? "+" : d < 0 ? "−" : "") + format(Math.abs(d)));
  const height = rest.height ?? Math.max(80, sorted.length * 30 + 44);

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "label", header: "Name" },
          { key: "a", header: aLabel, align: "right" },
          { key: "b", header: bLabel, align: "right" },
          { key: "d", header: "Change", align: "right" },
        ]}
        rows={sorted.map((r) => ({ label: r.label, a: r.a == null ? "–" : format(r.a), b: r.b == null ? "–" : format(r.b), d: r.a != null && r.b != null ? dfmt(r.b - r.a) : "–" }))}
      />
    );
  }

  const dom = (() => {
    const d = niceDomain(sorted.flatMap((r) => [r.a ?? NaN, r.b ?? NaN]), { zero: zero ?? false, pad: 0.08, count: 5 });
    if (!tickStep) return d;
    const min = Math.floor(d.min / tickStep) * tickStep;
    const max = Math.ceil(d.max / tickStep) * tickStep;
    const every = Math.max(1, Math.ceil((max - min) / tickStep / 8));
    const ticks: number[] = [];
    for (let v = min; v <= max + 1e-9; v += tickStep * every) ticks.push(v);
    return { ...d, min, max, ticks };
  })();
  const deltas = sorted.map((r) => (r.a != null && r.b != null ? dfmt(r.b - r.a) : "–"));
  const tip = active != null ? sorted[active] : null;

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      className={className}
      ariaLabel={ariaLabel ?? `Dumbbell chart, ${aLabel} to ${bLabel}`}
      header={
        <Legend
          items={[
            { key: "a", label: aLabel, color: "var(--viz-1)", kind: "ring" },
            { key: "b", label: bLabel, color: "var(--viz-1)", kind: "dot" },
          ]}
        />
      }
      onKeyDown={(e) => handleIndexKeys(e, sorted.length, active, (i) => {
        setActive(i);
        setAnchor(null);
      }, onSelect ? (i) => onSelect(sorted[i].key) : undefined)}
      onBlur={() => setActive(null)}
      onPointerLeave={() => {
        setActive(null);
        setAnchor(null);
      }}
    >
      {(width) => {
        const labelW = Math.min(width * 0.36, maxTextWidth(sorted.map((r) => r.label)) + 14);
        const deltaW = maxTextWidth(deltas, 12, 600) + 16;
        const x0 = labelW;
        const x1 = width - deltaW;
        const sx = linear([dom.min, dom.max], [x0 + 8, x1 - 8]);
        const by = band(sorted.map((r) => r.key), [6, height - 30], 0.2, 0.1);
        const tickTxt = tickLabels(dom.ticks, format);
        const ticks = dom.ticks.map((v, i) => ({ x: sx(v), label: tickTxt[i] }));
        return (
          <>
            {dom.ticks.map((v) => (
              <line key={v} x1={Math.round(sx(v)) + 0.5} x2={Math.round(sx(v)) + 0.5} y1={4} y2={height - 30} style={{ stroke: "var(--viz-grid)" }} />
            ))}
            <XAxis ticks={ticks} y={height - 30} x0={x0} x1={x1} width={width} />
            {sorted.map((r, i) => {
              const cy = by(r.key) + by.bandwidth / 2;
              const xa = r.a != null ? sx(r.a) : null;
              const xb = r.b != null ? sx(r.b) : null;
              const d = r.a != null && r.b != null ? r.b - r.a : 0;
              const bad = direction === "down" ? d > 0 : direction === "up" ? d < 0 : false;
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
                  <rect x={0} y={by(r.key) - (by.step - by.bandwidth) / 2} width={width} height={by.step} fill={active === i ? "var(--tonal)" : "transparent"} />
                  <text className="adm-tick" x={x0 - 10} y={cy} textAnchor="end" dominantBaseline="central" style={active === i ? { fill: "var(--fg)" } : undefined}>
                    {fitText(r.label, labelW - 14)}
                  </text>
                  {xa != null && xb != null && <line className="adm-anim" x1={xa} x2={xb} y1={cy} y2={cy} style={{ stroke: "var(--viz-1)" }} strokeWidth={2} strokeLinecap="round" />}
                  {xa != null && <circle className="adm-anim" cx={xa} cy={cy} r={4.5} style={{ fill: "var(--viz-surface)", stroke: "var(--viz-1)" }} strokeWidth={2} />}
                  {xb != null && <circle className="adm-anim" cx={xb} cy={cy} r={5} style={{ fill: "var(--viz-1)", stroke: "var(--viz-surface)" }} strokeWidth={2} />}
                  <text className="adm-label" x={width - 6} y={cy} textAnchor="end" dominantBaseline="central" style={bad ? { fill: "var(--danger)" } : undefined}>
                    {deltas[i]}
                  </text>
                </g>
              );
            })}
            <ChartTooltip anchor={tip ? anchor ?? toClient(svgRef.current, sx(tip.b ?? tip.a ?? 0), by(tip.key)) : null}>
              {tip && (
                <>
                  <TipTitle>{tip.label}</TipTitle>
                  <TipRow color="var(--viz-1)" swatch="dot" value={tip.b == null ? "–" : format(tip.b)} label={bLabel} />
                  <TipRow color="var(--viz-1)" swatch="dot" value={tip.a == null ? "–" : format(tip.a)} label={aLabel} muted />
                  {tip.a != null && tip.b != null && <TipNote>Change {dfmt(tip.b - tip.a)}</TipNote>}
                </>
              )}
            </ChartTooltip>
          </>
        );
      }}
    </ChartFrame>
  );
}
