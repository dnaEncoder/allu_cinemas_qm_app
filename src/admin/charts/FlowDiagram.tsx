/* FlowDiagram (§7): exactly 3 columns, ≤ 4 nodes each. Node bars 10px in fg-2 with direct labels and totals;
   ribbons as cubic paths in slot 1 at 35% opacity, in fixed node order. Hovering a ribbon or node raises its
   paths to 90% and drops the rest to 12%. Table view = transition matrix. */
import { useMemo, useRef, useState } from "react";
import { ChartFrame } from "./ChartFrame";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { fitText, maxTextWidth } from "./measure";
import { count as fmtCount, pct } from "../metrics/format";
import { handleIndexKeys } from "./interaction";

export interface FlowNode {
  key: string;
  label: string;
}
export interface FlowLink {
  from: string;
  to: string;
  value: number;
}

export interface FlowDiagramProps {
  /** Exactly 3 columns of ≤ 4 nodes, in display order (top → bottom). */
  columns: FlowNode[][];
  links: FlowLink[];
  format?: (v: number) => string;
  height: number;
  /** Noun for tooltips ("people"). */
  noun?: string;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

const NODE_W = 10;
const NODE_GAP = 14;

export function FlowDiagram({ columns, links, format = fmtCount, height, noun = "people", tableView, ariaLabel, className }: FlowDiagramProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<{ kind: "link"; i: number } | { kind: "node"; key: string } | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const cols = columns.slice(0, 3).map((c) => c.slice(0, 4));
  const colOf = useMemo(() => {
    const m = new Map<string, number>();
    cols.forEach((c, ci) => c.forEach((n) => m.set(n.key, ci)));
    return m;
  }, [cols]);
  const valid = links.filter((l) => colOf.has(l.from) && colOf.has(l.to) && colOf.get(l.to)! === colOf.get(l.from)! + 1 && l.value > 0);
  const labelOf = (k: string) => cols.flat().find((n) => n.key === k)?.label ?? k;
  const outOf = (k: string) => valid.filter((l) => l.from === k).reduce((a, b) => a + b.value, 0);
  const inOf = (k: string) => valid.filter((l) => l.to === k).reduce((a, b) => a + b.value, 0);
  const nodeVal = (k: string) => Math.max(outOf(k), inOf(k));

  if (tableView) {
    const froms = [...cols[0], ...(cols[1] ?? [])];
    const tos = [...(cols[1] ?? []), ...(cols[2] ?? [])];
    return (
      <ChartTable
        caption={ariaLabel ?? "Transition matrix"}
        columns={[{ key: "from", header: "From \\ To" }, ...tos.map((t) => ({ key: t.key, header: t.label, align: "right" as const })), { key: "total", header: "Exits", align: "right" }]}
        rows={froms.map((f) => {
          const o: Record<string, unknown> = { from: f.label, total: format(outOf(f.key)) };
          for (const t of tos) {
            const l = valid.find((x) => x.from === f.key && x.to === t.key);
            o[t.key] = l ? `${format(l.value)} (${pct(l.value / (outOf(f.key) || 1), 0)})` : "–";
          }
          return o;
        })}
      />
    );
  }

  const linkIsHot = (l: FlowLink, i: number) => {
    if (!hover) return null;
    if (hover.kind === "link") return hover.i === i;
    return l.from === hover.key || l.to === hover.key;
  };
  const tipLink = hover?.kind === "link" ? valid[hover.i] : null;
  const tipNode = hover?.kind === "node" ? hover.key : null;

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      className={className}
      ariaLabel={ariaLabel ?? `Flow diagram: ${cols.map((c) => c.map((n) => n.label).join(", ")).join(" then ")}`}
      onKeyDown={(e) =>
        handleIndexKeys(e, valid.length, hover?.kind === "link" ? hover.i : null, (i) => {
          setHover(i == null ? null : { kind: "link", i });
          setAnchor(null);
        })
      }
      onBlur={() => setHover(null)}
      onPointerLeave={() => {
        setHover(null);
        setAnchor(null);
      }}
    >
      {(width) => {
        const leftLabelW = maxTextWidth(cols[0].map((n) => n.label), 12, 600) + 12;
        const rightLabelW = maxTextWidth((cols[2] ?? []).map((n) => n.label), 12, 600) + 12;
        // Middle labels get their own gutter right of the node; ribbons leave after it, so text never sits on a ribbon.
        const midLabelW = Math.min(width * 0.22, maxTextWidth((cols[1] ?? []).flatMap((n) => [n.label, format(nodeVal(n.key))]), 12, 600) + 16);
        const xs = [leftLabelW, (leftLabelW + width - rightLabelW - NODE_W - midLabelW) / 2, width - rightLabelW - NODE_W];
        const colOf = new Map(cols.flatMap((c, ci) => c.map((n) => [n.key, ci] as const)));
        const top = 22;
        const bottom = height - 8;
        const colTotals = cols.map((c) => c.reduce((a, n) => a + nodeVal(n.key), 0));
        const k = Math.min(...cols.map((c, ci) => (bottom - top - NODE_GAP * Math.max(0, c.length - 1)) / (colTotals[ci] || 1)));
        // Node positions (centred vertically in their column).
        const pos = new Map<string, { x: number; y: number; h: number; out: number; in: number }>();
        cols.forEach((c, ci) => {
          const totalH = c.reduce((a, n) => a + nodeVal(n.key) * k, 0) + NODE_GAP * Math.max(0, c.length - 1);
          let y = top + (bottom - top - totalH) / 2;
          for (const n of c) {
            const h = Math.max(2, nodeVal(n.key) * k);
            pos.set(n.key, { x: xs[ci], y, h, out: 0, in: 0 });
            y += h + NODE_GAP;
          }
        });
        // Ribbon offsets in fixed node order.
        const order = new Map(cols.flat().map((n, i) => [n.key, i]));
        const sortedLinks = valid.map((l, i) => ({ l, i })).sort((a, b) => order.get(a.l.from)! - order.get(b.l.from)! || order.get(a.l.to)! - order.get(b.l.to)!);
        const geo: { d: string; i: number; mid: { x: number; y: number } }[] = [];
        for (const { l, i } of sortedLinks) {
          const a = pos.get(l.from)!;
          const b = pos.get(l.to)!;
          const t = l.value * k;
          const a0 = a.y + a.out;
          const b0 = b.y + b.in;
          a.out += t;
          b.in += t;
          const xa = a.x + NODE_W + (colOf.get(l.from) === 1 ? midLabelW : 0);
          const xb = b.x;
          const mx = (xa + xb) / 2;
          geo.push({
            i,
            d: `M${xa},${a0}C${mx},${a0} ${mx},${b0} ${xb},${b0}L${xb},${b0 + t}C${mx},${b0 + t} ${mx},${a0 + t} ${xa},${a0 + t}Z`,
            mid: { x: mx, y: (a0 + b0 + t) / 2 },
          });
        }
        return (
          <>
            {cols.map((_, ci) => (
              <text key={`h${ci}`} className="adm-tick" x={ci === 0 ? xs[0] : ci === 2 ? xs[2] + NODE_W : xs[1] + NODE_W / 2} y={12} textAnchor={ci === 0 ? "start" : ci === 2 ? "end" : "middle"} style={{ fill: "var(--fg-3)" }}>
                {ci === 0 ? "From" : ci === 1 ? "Then" : "Finally"}
              </text>
            ))}
            {geo.map((g) => {
              const hot = linkIsHot(valid[g.i], g.i);
              return (
                <path
                  key={g.i}
                  className="adm-anim"
                  d={g.d}
                  style={{ fill: "var(--viz-1)", fillOpacity: hot == null ? 0.35 : hot ? 0.9 : 0.12 }}
                  onPointerMove={(e) => {
                    setHover({ kind: "link", i: g.i });
                    setAnchor({ x: e.clientX, y: e.clientY });
                  }}
                />
              );
            })}
            {cols.map((c, ci) =>
              c.map((n) => {
                const p = pos.get(n.key)!;
                const v = nodeVal(n.key);
                const labelX = ci === 0 ? p.x - 8 : p.x + NODE_W + 8;
                const anchorSide = ci === 0 ? "end" : "start";
                return (
                  <g
                    key={n.key}
                    onPointerMove={(e) => {
                      setHover({ kind: "node", key: n.key });
                      setAnchor({ x: e.clientX, y: e.clientY });
                    }}
                  >
                    <rect x={p.x - 6} y={p.y} width={NODE_W + 12} height={p.h} fill="transparent" />
                    <rect x={p.x} y={p.y} width={NODE_W} height={p.h} rx={2} style={{ fill: "var(--fg-2)" }} />
                    <text className="adm-label" x={labelX} y={p.y + p.h / 2 - 7} textAnchor={anchorSide} dominantBaseline="central" style={{ paintOrder: "stroke", stroke: "var(--viz-surface)", strokeWidth: 4, strokeLinejoin: "round" }}>
                      {ci === 1 ? fitText(n.label, midLabelW - 10, 12, 600) : n.label}
                    </text>
                    <text className="adm-tick" x={labelX} y={p.y + p.h / 2 + 8} textAnchor={anchorSide} dominantBaseline="central" style={{ paintOrder: "stroke", stroke: "var(--viz-surface)", strokeWidth: 4, strokeLinejoin: "round" }}>
                      {format(v)}
                    </text>
                  </g>
                );
              }),
            )}
            <ChartTooltip anchor={hover ? anchor : null}>
              {tipLink && (
                <>
                  <TipTitle>
                    {labelOf(tipLink.from)} → {labelOf(tipLink.to)}
                  </TipTitle>
                  <TipRow color="var(--viz-1)" swatch="rect" value={format(tipLink.value)} label={noun} />
                  <TipNote>{pct(tipLink.value / (outOf(tipLink.from) || 1), 0)} of {labelOf(tipLink.from).toLowerCase()} exits</TipNote>
                </>
              )}
              {tipNode && (
                <>
                  <TipTitle>{labelOf(tipNode)}</TipTitle>
                  {inOf(tipNode) > 0 && <TipRow swatch="none" value={format(inOf(tipNode))} label={`${noun} in`} />}
                  {outOf(tipNode) > 0 && <TipRow swatch="none" value={format(outOf(tipNode))} label={`${noun} out`} />}
                </>
              )}
            </ChartTooltip>
          </>
        );
      }}
    </ChartFrame>
  );
}
