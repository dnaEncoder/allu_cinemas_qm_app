/* Timeline / Gantt (§7): one 40px lane per screen; spans rounded 6 in the lane's slot colour with the label
   inside when it fits; the interval is a notch cut into the block with a --mark edge (the ticket notch);
   a "now" hairline with a gold dot; past spans fade. Notches are separately hoverable and clickable. */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useDisplay } from "../state/theme";
import { ChartFrame } from "./ChartFrame";
import { toClient } from "./svgPoint";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "./ChartTooltip";
import { ChartTable } from "./ChartTable";
import { XAxis } from "./Axis";
import { linear, timeTicks } from "./scales";
import { fitText, maxTextWidth } from "./measure";
import { inkForSlot, slotColor, type Slot } from "./palette";
import { patternFor } from "./hatch";
import { clock } from "../metrics/format";

export interface TimelineSpan {
  id: string;
  lane: string;
  from: number;
  to: number;
  label: string;
  slot: Slot | number;
  /** The interval, cut into the block. */
  notch?: { from: number; to: number };
  /** Faint band before the notch (pre-order release lead). */
  lead?: { from: number; to: number };
  faded?: boolean;
  /** Marks a local override (dot after the label). */
  edited?: boolean;
  /** Extra tooltip content. */
  meta?: ReactNode;
}

export interface TimelineProps {
  lanes: { key: string; label: string }[];
  spans: TimelineSpan[];
  domain: [number, number];
  now?: number | null;
  onSpan?: (span: TimelineSpan) => void;
  onNotch?: (span: TimelineSpan) => void;
  selectedId?: string | null;
  tableView?: boolean;
  ariaLabel?: string;
  className?: string;
}

const LANE = 40;

export function Timeline({ lanes, spans, domain, now, onSpan, onNotch, selectedId, tableView, ariaLabel, className }: TimelineProps) {
  const { theme, patterns } = useDisplay();
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<{ id: string; part: "span" | "notch" } | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const ordered = useMemo(() => [...spans].sort((a, b) => a.from - b.from), [spans]);

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "lane", header: "Lane" },
          { key: "label", header: "Show" },
          { key: "start", header: "Start", align: "right" },
          { key: "interval", header: "Interval", align: "right" },
          { key: "end", header: "End", align: "right" },
        ]}
        rows={ordered.map((s) => ({
          lane: lanes.find((l) => l.key === s.lane)?.label ?? s.lane,
          label: s.label,
          start: clock(s.from),
          interval: s.notch ? `${clock(s.notch.from)} – ${clock(s.notch.to)}` : "–",
          end: clock(s.to),
        }))}
      />
    );
  }

  const height = lanes.length * LANE + 34;
  const hs = hover ? spans.find((s) => s.id === hover.id) : null;

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      className={className}
      ariaLabel={ariaLabel ?? `Timeline of ${spans.length} shows across ${lanes.length} screens`}
      onKeyDown={(e) => {
        const i = hover ? ordered.findIndex((s) => s.id === hover.id) : -1;
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          const n = e.key === "ArrowRight" ? Math.min(ordered.length - 1, i + 1) : i < 0 ? ordered.length - 1 : Math.max(0, i - 1);
          setHover({ id: ordered[n].id, part: "span" });
          setAnchor(null);
        } else if (e.key === "Escape") setHover(null);
        else if ((e.key === "Enter" || e.key === " ") && hs) {
          e.preventDefault();
          if (hover?.part === "notch" && onNotch) onNotch(hs);
          else onSpan?.(hs);
        } else if (e.key.toLowerCase() === "i" && hs?.notch) setHover({ id: hs.id, part: "notch" });
      }}
      onBlur={() => setHover(null)}
      onPointerLeave={() => {
        setHover(null);
        setAnchor(null);
      }}
    >
      {(width) => {
        const labelW = maxTextWidth(lanes.map((l) => l.label), 12, 600) + 16;
        const x0 = labelW;
        const x1 = width - 10;
        const sx = linear(domain, [x0, x1]);
        const top = 8;
        const axisY = top + lanes.length * LANE + 2;
        const ticks = timeTicks(domain[0], domain[1], Math.max(4, Math.floor((x1 - x0) / 64))).map((t) => ({ x: sx(t.t), label: t.label }));
        let anchorPt: { x: number; y: number } | null = null;
        return (
          <>
            {ticks.map((t) => (
              <line key={t.x} x1={Math.round(t.x) + 0.5} x2={Math.round(t.x) + 0.5} y1={top} y2={axisY} style={{ stroke: "var(--viz-grid)" }} />
            ))}
            {lanes.map((l, li) => (
              <g key={l.key}>
                {li > 0 && <line x1={0} x2={x1} y1={top + li * LANE + 0.5} y2={top + li * LANE + 0.5} style={{ stroke: "var(--viz-grid)" }} />}
                <text className="adm-label" x={8} y={top + li * LANE + LANE / 2} dominantBaseline="central">
                  {l.label}
                </text>
              </g>
            ))}
            <XAxis ticks={ticks} y={axisY} x0={x0} x1={x1} width={width} />
            {spans.map((s) => {
              const li = lanes.findIndex((l) => l.key === s.lane);
              if (li < 0) return null;
              const y = top + li * LANE + 6;
              const h = LANE - 12;
              const a = Math.max(x0, sx(s.from));
              const b = Math.min(x1, sx(s.to));
              if (b <= a) return null;
              const slot = (s.slot === 1 || s.slot === 2 || s.slot === 3 || s.slot === 4 ? s.slot : "other") as Slot;
              const fill = slotColor(slot === "other" ? 0 : slot);
              const ink = inkForSlot(slot, theme);
              const pat = patternFor(slot === "other" ? undefined : slot, patterns);
              const hot = hover?.id === s.id;
              const sel = selectedId === s.id;
              const na = s.notch ? Math.max(a, sx(s.notch.from)) : 0;
              const nb = s.notch ? Math.min(b, sx(s.notch.to)) : 0;
              const preW = s.notch ? na - a : b - a;
              const label = fitText(s.label + (s.edited ? " •" : ""), Math.max(0, preW - 12), 12, 600);
              if (hot) anchorPt = { x: hover?.part === "notch" ? (na + nb) / 2 : (a + b) / 2, y };
              return (
                <g key={s.id} style={{ opacity: s.faded ? 0.6 : 1 }}>
                  {s.lead && <rect x={Math.max(x0, sx(s.lead.from))} y={y - 3} width={Math.max(0, sx(s.lead.to) - sx(s.lead.from))} height={h + 6} rx={3} style={{ fill: "var(--mark)", fillOpacity: 0.12 }} pointerEvents="none" />}
                  <rect
                    className="adm-anim"
                    x={a}
                    y={y}
                    width={b - a}
                    height={h}
                    rx={6}
                    style={{ fill, filter: hot && hover?.part === "span" ? "brightness(1.08)" : undefined, cursor: onSpan ? "pointer" : undefined }}
                    onPointerMove={(e) => {
                      setHover({ id: s.id, part: "span" });
                      setAnchor({ x: e.clientX, y: e.clientY });
                    }}
                    onClick={onSpan ? () => onSpan(s) : undefined}
                  />
                  {pat && <rect x={a} y={y} width={b - a} height={h} rx={6} fill={`url(#${pat})`} pointerEvents="none" />}
                  {s.notch && nb > na && (
                    <g
                      onPointerMove={(e) => {
                        e.stopPropagation();
                        setHover({ id: s.id, part: "notch" });
                        setAnchor({ x: e.clientX, y: e.clientY });
                      }}
                      onClick={onNotch ? () => onNotch(s) : undefined}
                      style={{ cursor: onNotch ? "pointer" : undefined }}
                    >
                      <rect x={na} y={y} width={nb - na} height={h} style={{ fill: "var(--viz-surface)", fillOpacity: hot && hover?.part === "notch" ? 0.25 : 0.45 }} />
                      <rect x={na} y={y} width={2} height={h} style={{ fill: "var(--mark)" }} />
                      <circle cx={(na + nb) / 2} cy={y} r={3.5} style={{ fill: "var(--viz-surface)" }} />
                      <circle cx={(na + nb) / 2} cy={y + h} r={3.5} style={{ fill: "var(--viz-surface)" }} />
                      <rect x={na - 4} y={y - 4} width={nb - na + 8} height={h + 8} fill="transparent" />
                    </g>
                  )}
                  {label && (
                    <text x={a + 8} y={y + h / 2} dominantBaseline="central" className="adm-tick" style={{ fill: ink, fontWeight: 600 }} pointerEvents="none">
                      {label}
                    </text>
                  )}
                  {(sel || (hot && hover?.part === "span")) && <rect x={a - 1.5} y={y - 1.5} width={b - a + 3} height={h + 3} rx={7} fill="none" style={{ stroke: sel ? "var(--mark)" : "var(--fg)" }} strokeWidth={2} pointerEvents="none" />}
                </g>
              );
            })}
            {now != null && now >= domain[0] && now <= domain[1] && (
              <g pointerEvents="none">
                <line x1={sx(now)} x2={sx(now)} y1={top - 2} y2={axisY} style={{ stroke: "var(--fg)" }} strokeWidth={1}>
                  <title>Now {clock(now)}</title>
                </line>
                <circle cx={sx(now)} cy={top - 2} r={4} style={{ fill: "var(--mark)", stroke: "var(--viz-surface)" }} strokeWidth={2} />
              </g>
            )}
            <ChartTooltip anchor={hs ? anchor ?? (anchorPt ? toClient(svgRef.current, (anchorPt as { x: number; y: number }).x, (anchorPt as { x: number; y: number }).y) : null) : null}>
              {hs && (
                <>
                  <TipTitle>{lanes.find((l) => l.key === hs.lane)?.label}</TipTitle>
                  {hover?.part === "notch" && hs.notch ? (
                    <>
                      <TipRow color="var(--mark)" swatch="rect" value={`${clock(hs.notch.from)} – ${clock(hs.notch.to)}`} label="Interval" />
                      <TipNote>{onNotch ? "Click to edit the interval" : hs.label}</TipNote>
                    </>
                  ) : (
                    <>
                      <TipRow color={slotColor(typeof hs.slot === "number" ? hs.slot : 0)} swatch="rect" value={hs.label} />
                      <TipRow swatch="none" value={`${clock(hs.from)} – ${clock(hs.to)}`} label="show" muted />
                      {hs.notch && <TipRow swatch="none" value={`${clock(hs.notch.from)} – ${clock(hs.notch.to)}`} label="interval" muted />}
                      {hs.meta && <TipNote>{hs.meta}</TipNote>}
                    </>
                  )}
                </>
              )}
            </ChartTooltip>
          </>
        );
      }}
    </ChartFrame>
  );
}
