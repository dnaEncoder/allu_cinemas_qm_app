/* The load strip under the Day timeline (plan §4.10): expected interval orders per 5 minutes
   against counter capacity, on the Timeline's exact time axis (same label gutter, same right inset,
   same ticks), so a notch sits directly above the load it causes.
   Built from the chart kit's parts rather than LineChart because it needs that shared x mapping,
   a capacity line that steps with the roster, and slots that can be clicked.
   Marks: expected as a stepped area (slot 1); a preview turns the area into the "after" and keeps
   the current load as a ghost line; actual orders (past and so far today) as a slot 2 line; capacity
   as a dashed ink line, labelled. Slots over the alert threshold get a shaded band, a warning icon and
   the % of capacity; otherwise the peak is labelled. Hover: crosshair + tooltip; click or Enter opens
   the slot's popover; arrow keys step through slots that carry load. */
import { useMemo, useRef, useState } from "react";
import { createElement } from "react";
import { OctagonAlert, TriangleAlert } from "lucide-react";
import { ChartFrame } from "../../charts/ChartFrame";
import { ChartTable } from "../../charts/ChartTable";
import { ChartTooltip, TipNote, TipRow, TipTitle, type TooltipAnchor } from "../../charts/ChartTooltip";
import { XAxis, YAxis } from "../../charts/Axis";
import { Crosshair } from "../../charts/Crosshair";
import { Legend, type LegendItem } from "../../charts/Legend";
import { areaColor, slotColor } from "../../charts/palette";
import { linear, niceTicks, timeTicks } from "../../charts/scales";
import { maxTextWidth, textWidth } from "../../charts/measure";
import { localPoint, toClient } from "../../charts/svgPoint";
import * as F from "../../metrics/format";
import { SLOT_MS, type LoadSlot } from "./model";

export interface LoadStripProps {
  slots: LoadSlot[];
  /** The same slots under a previewed edit (area shows these, current becomes a ghost line). */
  preview?: LoadSlot[] | null;
  /** Actual interval orders reaching the counter per slot (null = not yet). */
  actual?: (number | null)[] | null;
  domain: [number, number];
  /** The Timeline's lane labels, so both charts share the label gutter. */
  laneLabels: string[];
  now?: number | null;
  /** Alert threshold (× capacity) from Settings. */
  threshold: number;
  showName: (idx: number) => string;
  onSlot?: (k: number, anchor: { x: number; y: number }) => void;
  activeK?: number | null;
  tableView?: boolean;
  height?: number;
  /** Label the peak when nothing is over capacity (off in zoomed previews, which state their own peak). */
  peakLabel?: boolean;
}

const TOP = 28;
const BOTTOM = 28;

function stepPath(slots: { t: number }[], val: (k: number) => number | null, sx: (t: number) => number, sy: (v: number) => number): string {
  let d = "";
  let open = false;
  slots.forEach((s, k) => {
    const v = val(k);
    if (v == null) {
      open = false;
      return;
    }
    const a = sx(s.t);
    const b = sx(s.t + SLOT_MS);
    const y = sy(v);
    d += open ? `L${a},${y}L${b},${y}` : `M${a},${y}L${b},${y}`;
    open = true;
  });
  return d;
}

/** A plain line through slot centres (actual counts: spiky by nature, so not stepped like the estimate). */
function midPath(slots: { t: number }[], val: (k: number) => number | null, sx: (t: number) => number, sy: (v: number) => number): string {
  let d = "";
  let open = false;
  slots.forEach((s, k) => {
    const v = val(k);
    if (v == null) {
      open = false;
      return;
    }
    d += `${open ? "L" : "M"}${sx(s.t + SLOT_MS / 2)},${sy(v)}`;
    open = true;
  });
  return d;
}

function stepArea(slots: { t: number }[], val: (k: number) => number, sx: (t: number) => number, sy: (v: number) => number, base: number): string {
  if (!slots.length) return "";
  let d = `M${sx(slots[0].t)},${base}`;
  slots.forEach((s, k) => {
    const y = sy(val(k));
    d += `L${sx(s.t)},${y}L${sx(s.t + SLOT_MS)},${y}`;
  });
  return `${d}L${sx(slots[slots.length - 1].t + SLOT_MS)},${base}Z`;
}

export function LoadStrip({ slots, preview, actual, domain, laneLabels, now, threshold, showName, onSlot, activeK, tableView, height = 176, peakLabel = true }: LoadStripProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const shown = preview ?? slots;
  const hasActual = !!actual && actual.some((v) => v != null && v > 0);
  const nav = useMemo(() => shown.map((s, k) => (s.expected > 0 || (actual?.[k] ?? 0) > 0 ? k : -1)).filter((k) => k >= 0), [shown, actual]);

  const yMax = useMemo(() => {
    let m = 1;
    for (let k = 0; k < slots.length; k++) {
      m = Math.max(m, slots[k].expected, slots[k].capacity, preview?.[k]?.expected ?? 0, actual?.[k] ?? 0);
    }
    return m;
  }, [slots, preview, actual]);
  const y = niceTicks(0, yMax, 3);

  if (tableView) {
    const rows = shown
      .map((s, k) => ({ s, k }))
      .filter(({ s, k }) => s.expected > 0 || (actual?.[k] ?? 0) > 0)
      .map(({ s, k }) => ({
        time: `${F.clock(s.t)} – ${F.clock(s.t + SLOT_MS)}`,
        expected: F.dec1(s.expected),
        ...(hasActual ? { actual: actual?.[k] == null ? F.DASH : F.count(actual[k]!) } : {}),
        capacity: F.dec1(s.capacity),
        load: F.pct(s.ratio, 0),
        shows: s.shows.map(showName).join(", ") || F.DASH,
      }));
    return (
      <ChartTable
        caption="Interval load per 5 minutes"
        columns={[
          { key: "time", header: "Time" },
          { key: "expected", header: preview ? "Expected (preview)" : "Expected orders", align: "right" },
          ...(hasActual ? [{ key: "actual", header: "Actual orders", align: "right" as const }] : []),
          { key: "capacity", header: "Capacity", align: "right" },
          { key: "load", header: "Load", align: "right" },
          { key: "shows", header: "In interval window" },
        ]}
        rows={rows}
      />
    );
  }

  const legend: LegendItem[] = [
    { key: "exp", label: preview ? "Expected per 5 min, with this change" : "Expected orders per 5 min", color: "var(--viz-1)", kind: "rect" },
    ...(preview ? [{ key: "cur", label: "Expected now", color: "var(--viz-ghost)", kind: "ghost" as const }] : []),
    ...(hasActual ? [{ key: "act", label: "Actual", color: slotColor(2), kind: "line" as const }] : []),
    { key: "cap", label: "Capacity", color: "var(--fg-2)", kind: "ghost" },
  ];

  const k = hover ?? null;
  const hs = k != null ? shown[k] : null;

  return (
    <ChartFrame
      ref={svgRef}
      height={height}
      ariaLabel={`Expected interval orders per 5 minutes against counter capacity${hasActual ? ", with actual orders" : ""}. Arrow keys step through slots; Enter opens details.`}
      header={<Legend items={legend} />}
      cursor={onSlot ? "pointer" : undefined}
      onPointerMove={(e) => {
        const w = svgRef.current?.getBoundingClientRect().width ?? 0;
        const x0 = maxTextWidth(laneLabels, 12, 600) + 16;
        const sx = linear(domain, [x0, w - 10]);
        const p = localPoint(svgRef.current, e);
        const kk = Math.floor((sx.invert(p.x) - shown[0].t) / SLOT_MS);
        if (p.x < x0 || kk < 0 || kk >= shown.length) {
          setHover(null);
          setAnchor(null);
          return;
        }
        setHover(kk);
        setAnchor({ x: e.clientX, y: e.clientY });
      }}
      onPointerLeave={() => {
        setHover(null);
        setAnchor(null);
      }}
      onPointerUp={(e) => {
        if (hover != null && onSlot) onSlot(hover, { x: e.clientX, y: e.clientY });
      }}
      onBlur={() => {
        setHover(null);
        setAnchor(null);
      }}
      onKeyDown={(e) => {
        if (!nav.length) return;
        const pos = k != null ? nav.indexOf(k) : -1;
        let next: number;
        if (e.key === "ArrowRight") next = nav[Math.min(nav.length - 1, pos + 1)];
        else if (e.key === "ArrowLeft") next = nav[pos < 0 ? nav.length - 1 : Math.max(0, pos - 1)];
        else if (e.key === "Home") next = nav[0];
        else if (e.key === "End") next = nav[nav.length - 1];
        else if (e.key === "Escape") {
          setHover(null);
          setAnchor(null);
          return;
        } else if ((e.key === "Enter" || e.key === " ") && k != null && onSlot) {
          e.preventDefault();
          const w = svgRef.current?.getBoundingClientRect().width ?? 0;
          const sx = linear(domain, [maxTextWidth(laneLabels, 12, 600) + 16, w - 10]);
          onSlot(k, toClient(svgRef.current, sx(shown[k].t + SLOT_MS / 2), TOP));
          return;
        } else return;
        e.preventDefault();
        setHover(next);
        const w = svgRef.current?.getBoundingClientRect().width ?? 0;
        const sx = linear(domain, [maxTextWidth(laneLabels, 12, 600) + 16, w - 10]);
        setAnchor(toClient(svgRef.current, sx(shown[next].t + SLOT_MS / 2), TOP + 10));
      }}
    >
      {(width) => {
        const x0 = maxTextWidth(laneLabels, 12, 600) + 16;
        const x1 = width - 10;
        const yTop = TOP;
        const yBot = height - BOTTOM;
        const sx = linear(domain, [x0, x1]);
        const sy = linear([0, y.max], [yBot, yTop]);
        const ticks = timeTicks(domain[0], domain[1], Math.max(4, Math.floor((x1 - x0) / 64))).map((t) => ({ x: sx(t.t), label: t.label }));
        const yTicks = y.ticks.map((v) => ({ value: v, y: sy(v), label: v === 0 ? "" : F.count(v) }));
        const ahead = now != null ? shown.filter((s) => s.t + SLOT_MS > now) : shown;
        const runs: { a: number; b: number; peak: LoadSlot }[] = [];
        let cur: { a: number; b: number; peak: LoadSlot } | null = null;
        shown.forEach((s, i) => {
          if (s.ratio > threshold && s.expected > 0) {
            if (cur && cur.b === i - 1) {
              cur.b = i;
              if (s.ratio > cur.peak.ratio) cur.peak = s;
            } else {
              cur = { a: i, b: i, peak: s };
              runs.push(cur);
            }
          }
        });
        let peak: LoadSlot | null = null;
        for (const s of ahead) if (s.expected > 0 && (!peak || s.ratio > peak.ratio)) peak = s;
        const actPeak = (() => {
          if (!hasActual) return null;
          let best: { k: number; v: number } | null = null;
          actual!.forEach((v, i) => {
            if (v != null && (!best || v > best.v)) best = { k: i, v };
          });
          return best as { k: number; v: number } | null;
        })();
        const nowX = now != null && now >= domain[0] && now <= domain[1] ? sx(now) : null;
        const capLabel = `Capacity ${F.dec1(shown[shown.length - 1]?.capacity ?? 0)}`;
        return (
          <>
            <YAxis ticks={yTicks} x0={x0} x1={x1} />
            <XAxis ticks={ticks} y={yBot} x0={x0} x1={x1} width={width} />

            {runs.map((r) => (
              <rect
                key={`run${r.a}`}
                x={sx(shown[r.a].t)}
                y={yTop}
                width={sx(shown[r.b].t + SLOT_MS) - sx(shown[r.a].t)}
                height={yBot - yTop}
                style={{ fill: "var(--danger)", fillOpacity: 0.08 }}
                pointerEvents="none"
              />
            ))}
            {k != null && (
              <rect
                x={sx(shown[k].t)}
                y={yTop}
                width={Math.max(1, sx(shown[k].t + SLOT_MS) - sx(shown[k].t))}
                height={yBot - yTop}
                style={{ fill: "var(--fg)", fillOpacity: 0.06 }}
                pointerEvents="none"
              />
            )}
            {activeK != null && shown[activeK] && (
              <rect
                x={sx(shown[activeK].t) - 1}
                y={yTop}
                width={Math.max(2, sx(shown[activeK].t + SLOT_MS) - sx(shown[activeK].t)) + 2}
                height={yBot - yTop}
                fill="none"
                style={{ stroke: "var(--mark)" }}
                strokeWidth={1.5}
                pointerEvents="none"
              />
            )}

            <path className="adm-anim" d={stepArea(shown, (i) => shown[i].expected, sx, sy, yBot)} style={{ fill: areaColor("var(--viz-1)", 22) }} pointerEvents="none" />
            <path
              className="adm-anim"
              d={stepPath(shown, (i) => shown[i].expected, sx, sy)}
              fill="none"
              style={{ stroke: "var(--viz-1)" }}
              strokeWidth={2}
              strokeLinejoin="round"
              pointerEvents="none"
            />
            {preview && <path d={stepPath(slots, (i) => slots[i].expected, sx, sy)} fill="none" style={{ stroke: "var(--viz-ghost)" }} strokeWidth={1.5} strokeDasharray="4 3" pointerEvents="none" />}
            {hasActual && (
              <path d={midPath(shown, (i) => actual![i], sx, sy)} fill="none" style={{ stroke: slotColor(2) }} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" pointerEvents="none" />
            )}
            <path d={stepPath(shown, (i) => shown[i].capacity, sx, sy)} fill="none" style={{ stroke: "var(--fg-2)" }} strokeWidth={1.5} strokeDasharray="5 4" pointerEvents="none" />
            <text className="adm-tick" x={x1 - 2} y={sy(shown[shown.length - 1]?.capacity ?? 0) - 6} textAnchor="end" style={{ fill: "var(--fg-2)" }} pointerEvents="none">
              {capLabel}
            </text>

            {nowX != null && (
              <g pointerEvents="none">
                <rect x={x0} y={yTop} width={Math.max(0, nowX - x0)} height={yBot - yTop} style={{ fill: "var(--viz-surface)", fillOpacity: 0.4 }} />
                <line x1={nowX} x2={nowX} y1={yTop - 4} y2={yBot} style={{ stroke: "var(--fg)" }} strokeWidth={1} />
              </g>
            )}

            {runs.map((r) => {
              const cx = sx(r.peak.t + SLOT_MS / 2);
              const serious = r.peak.ratio > threshold * 1.3;
              const label = `${F.pct(r.peak.ratio, 0)} of capacity`;
              const lw = textWidth(label, 12, 600);
              const left = Math.min(Math.max(x0, cx - (lw + 20) / 2), x1 - lw - 20);
              return (
                <g key={`m${r.a}`} pointerEvents="none">
                  {createElement(serious ? OctagonAlert : TriangleAlert, {
                    x: left,
                    y: 4,
                    width: 16,
                    height: 16,
                    strokeWidth: 1.75,
                    style: { color: serious ? "var(--danger)" : "var(--warning)" },
                    "aria-hidden": true,
                  })}
                  <text className="adm-label" x={left + 20} y={16}>
                    {label}
                  </text>
                </g>
              );
            })}
            {!runs.length &&
              peak &&
              peakLabel &&
              (() => {
                const cx = sx(peak.t + SLOT_MS / 2);
                const label = `Peak ${F.pct(peak.ratio, 0)} of capacity`;
                const lw = textWidth(label, 12, 500);
                const tx = Math.min(Math.max(x0 + lw / 2, cx), x1 - lw / 2);
                return (
                  <g pointerEvents="none">
                    <line x1={cx} x2={cx} y1={20} y2={sy(peak.expected) - 3} style={{ stroke: "var(--fg-3)" }} strokeDasharray="2 2" />
                    <circle cx={cx} cy={sy(peak.expected)} r={3.5} style={{ fill: "var(--viz-1)", stroke: "var(--viz-surface)" }} strokeWidth={1.5} />
                    <text className="adm-tick" x={tx} y={15} textAnchor="middle">
                      {label}
                    </text>
                  </g>
                );
              })()}
            {actPeak &&
              actPeak.v > 0 &&
              (() => {
                const cx = sx(shown[actPeak.k].t + SLOT_MS / 2);
                const cy = sy(actPeak.v);
                const label = `Actual ${F.count(actPeak.v)}`;
                const lw = textWidth(label, 12, 600);
                const tx = Math.min(cx + 6, x1 - lw);
                return (
                  <g pointerEvents="none">
                    <circle cx={cx} cy={cy} r={3.5} style={{ fill: slotColor(2), stroke: "var(--viz-surface)" }} strokeWidth={1.5} />
                    <text className="adm-label" x={tx} y={Math.max(yTop + 10, cy - 7)}>
                      {label}
                    </text>
                  </g>
                );
              })()}

            <Crosshair x={k != null ? sx(shown[k].t + SLOT_MS / 2) : null} y0={yTop} y1={yBot} />
            <ChartTooltip anchor={hs ? anchor : null}>
              {hs && (
                <>
                  <TipTitle>
                    {F.clock(hs.t)} – {F.clock(hs.t + SLOT_MS)}
                  </TipTitle>
                  <TipRow color="var(--viz-1)" swatch="rect" value={F.dec1(hs.expected)} label={preview ? "expected with this change" : "expected orders"} />
                  {preview && k != null && <TipRow color="var(--viz-ghost)" value={F.dec1(slots[k].expected)} label="expected now" muted />}
                  {hasActual && k != null && actual![k] != null && <TipRow color={slotColor(2)} value={F.count(actual![k]!)} label="actual orders" />}
                  <TipRow swatch="none" value={F.pct(hs.ratio, 0)} label={`of counter capacity (${F.dec1(hs.capacity)})`} muted />
                  <TipNote>{hs.shows.length ? `In interval window: ${hs.shows.map(showName).join(", ")}` : "No show in its interval window"}</TipNote>
                  {onSlot && hs.expected > 0 && <p className="mt-1 text-caption text-fg-2">Click for details{hs.shows.length > 1 ? " and a fix" : ""}</p>}
                </>
              )}
            </ChartTooltip>
          </>
        );
      }}
    </ChartFrame>
  );
}
