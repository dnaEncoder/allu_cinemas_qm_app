/* Diverging stacked bar (plan §4.5 Ratings): each row's 1★–5★ shares laid out around a centre line
   through the middle of 3★, so "how much is below neutral" and "how much is above" read as lengths
   from one baseline. Low ratings take the gold arm, high ratings the navy arm (navy = good, as on the
   Operations service heatmap). Built from the kit's parts: ChartFrame (plot well), Legend,
   ChartTooltip, ChartTable, keyboard via handleIndexKeys. */
import { useMemo, useRef, useState } from "react";
import { ChartFrame, ChartTable, ChartTooltip, Legend, TipNote, TipRow, TipTitle, fitText, handleIndexKeys, hBarPath, inkForDiverging, linear, maxTextWidth, rectPath, textWidth, type TooltipAnchor } from "../../charts";
import { localPoint } from "../../charts/svgPoint";
import { useDisplay } from "../../state/theme";
import * as F from "../../metrics/format";
import { STAR_COLOR, STAR_LABEL, STEP, meanOf, sum } from "./stars";
import type { StarCounts } from "./model";

export interface RatingRow {
  key: string;
  label: string;
  counts: StarCounts;
}


const AXIS_H = 22;
const OUTER = 44;


export function RatingsDiverging({ rows, tableView, ariaLabel, onSelect, rowHeader = "Row" }: { rows: RatingRow[]; tableView?: boolean; ariaLabel: string; onSelect?: (key: string) => void; rowHeader?: string }) {
  const theme = useDisplay((s) => s.theme);
  // Long lists (a quarter by week) tighten so the card stays readable without scrolling.
  const ROW_H = rows.length > 8 ? 26 : 34;
  const BAR_T = rows.length > 8 ? 16 : 20;
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);

  const shaped = useMemo(
    () =>
      rows.map((r) => {
        const n = sum(r.counts);
        const sh = r.counts.map((c) => (n ? c / n : 0));
        return { ...r, n, sh, low: sh[0] + sh[1], high: sh[3] + sh[4], mean: meanOf(r.counts) };
      }),
    [rows],
  );

  if (tableView) {
    return (
      <ChartTable
        caption={ariaLabel}
        columns={[
          { key: "label", header: rowHeader },
          { key: "n", header: "n", align: "right" },
          ...STAR_LABEL.map((l, i) => ({ key: `s${i}`, header: l, align: "right" as const })),
          { key: "mean", header: "Mean", align: "right" },
        ]}
        rows={shaped.map((r) => ({
          label: r.label,
          n: F.count(r.n),
          ...Object.fromEntries(r.sh.map((s, i) => [`s${i}`, r.n ? F.pct(s, s < 0.1 ? 1 : 0) : "–"])),
          mean: r.mean == null ? "–" : F.rating(r.mean),
        }))}
      />
    );
  }

  const left = Math.max(...shaped.map((r) => r.low + r.sh[2] / 2), 0.05);
  const right = Math.max(...shaped.map((r) => r.high + r.sh[2] / 2), 0.05);
  const step = left + right > 0.6 ? 0.2 : 0.1;
  const L = Math.ceil(left * 10 - 1e-9) / 10;
  const R = Math.ceil(right * 10 - 1e-9) / 10;
  const height = shaped.length * ROW_H + AXIS_H + 6;
  const tip = active != null ? shaped[active] : null;

  const setRow = (i: number | null, clientX?: number, clientY?: number) => {
    setActive(i);
    if (i == null) return setAnchor(null);
    if (clientX != null && clientY != null) setAnchor({ x: clientX, y: clientY });
    else {
      const r = svgRef.current?.getBoundingClientRect();
      if (r) setAnchor({ x: r.left + r.width * 0.6, y: r.top + 6 + i * ROW_H });
    }
  };

  return (
    <>
      <ChartFrame
        ref={svgRef}
        height={height}
        ariaLabel={ariaLabel}
        header={<Legend items={STAR_LABEL.map((l, i) => ({ key: l, label: l, color: STAR_COLOR[i], kind: "rect" as const }))} />}
        cursor={onSelect ? "pointer" : undefined}
        onKeyDown={(e) => handleIndexKeys(e, shaped.length, active, (i) => setRow(i), onSelect ? (i) => onSelect(shaped[i].key) : undefined)}
        onBlur={() => setRow(null)}
        onPointerLeave={() => setRow(null)}
        onPointerMove={(e) => {
          const p = localPoint(svgRef.current, e);
          const i = Math.floor((p.y - 6) / ROW_H);
          setRow(i >= 0 && i < shaped.length ? i : null, e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          if (onSelect && active != null) onSelect(shaped[active].key);
        }}
      >
        {(width) => {
          const labelW = Math.min(Math.max(56, maxTextWidth(shaped.map((r) => r.label)) + 14), width * 0.26);
          const nW = Math.max(...shaped.map((r) => textWidth(F.count(r.n), 12, 500))) + 16;
          const x0 = labelW + OUTER;
          const x1 = width - nW - OUTER;
          const sx = linear([-L, R], [x0, x1]);
          const cx = sx(0);
          // Ticks at multiples of the step through 0, plus the left edge when no step fits there.
          const ticks: number[] = [];
          for (let t = -Math.floor(L / step + 1e-9) * step; t <= R + 1e-9; t += step) ticks.push(Math.round(t * 100) / 100);
          if (ticks[0] > -L + 1e-9 && sx(0) - sx(-L) >= 44) ticks.unshift(-L);
          return (
            <g>
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={Math.round(sx(t)) + 0.5} x2={Math.round(sx(t)) + 0.5} y1={4} y2={height - AXIS_H} style={{ stroke: "var(--viz-grid)" }} />
                  <text className="adm-tick" x={sx(t)} y={height - 7} textAnchor="middle">
                    {F.pct(Math.abs(t), 0)}
                  </text>
                </g>
              ))}
              {shaped.map((r, i) => {
                const y = 6 + i * ROW_H + (ROW_H - BAR_T) / 2;
                const hov = active === i;
                // x positions: 1★ starts furthest left.
                let x = cx - (r.sh[0] + r.sh[1] + r.sh[2] / 2) * (sx(1) - sx(0));
                const k = sx(1) - sx(0);
                const segs = r.sh.map((s, si) => {
                  const a = x;
                  x += s * k;
                  return { si, a, b: x, s };
                });
                const firstVis = segs.find((s) => s.s > 0)?.si;
                const lastVis = [...segs].reverse().find((s) => s.s > 0)?.si;
                return (
                  <g key={r.key}>
                    {hov && <rect x={0} y={6 + i * ROW_H} width={width} height={ROW_H} rx={4} style={{ fill: "var(--tonal)" }} />}
                    <text className="adm-tick" x={labelW - 10} y={y + BAR_T / 2} textAnchor="end" dominantBaseline="central" style={{ fill: hov ? "var(--fg)" : "var(--fg-2)", fontWeight: hov ? 650 : 500 }}>
                      {fitText(r.label, labelW - 12)}
                    </text>
                    {r.n === 0 ? (
                      <text className="adm-tick" x={cx} y={y + BAR_T / 2} textAnchor="middle" dominantBaseline="central">
                        No ratings
                      </text>
                    ) : (
                      segs.map(({ si, a, b, s }) => {
                        if (s <= 0) return null;
                        const ga = si === firstVis ? a : a + 1;
                        const gb = si === lastVis ? b : b - 1;
                        const w = Math.max(0.5, gb - ga);
                        const d = si === firstVis ? hBarPath(y, BAR_T, gb, ga) : si === lastVis ? hBarPath(y, BAR_T, ga, gb) : rectPath(ga, y, w, BAR_T);
                        const txt = F.pct(s, 0);
                        return (
                          <g key={si}>
                            <path className="adm-anim" d={d} style={{ fill: STAR_COLOR[si] }} />
                            {w >= textWidth(txt, 12, 600) + 8 && (
                              <text className="adm-label" x={ga + w / 2} y={y + BAR_T / 2} textAnchor="middle" dominantBaseline="central" style={{ fill: inkForDiverging(STEP[si], theme) }}>
                                {txt}
                              </text>
                            )}
                          </g>
                        );
                      })
                    )}
                    {r.n > 0 && (
                      <>
                        <text className="adm-label" x={segs[0].a - 6} y={y + BAR_T / 2} textAnchor="end" dominantBaseline="central" style={{ fill: "var(--fg-2)" }}>
                          {F.pct(r.low, 0)}
                        </text>
                        <text className="adm-label" x={segs[4].b + 6} y={y + BAR_T / 2} textAnchor="start" dominantBaseline="central" style={{ fill: "var(--fg-2)" }}>
                          {F.pct(r.high, 0)}
                        </text>
                      </>
                    )}
                    <text className="adm-tick" x={width - 6} y={y + BAR_T / 2} textAnchor="end" dominantBaseline="central">
                      {F.count(r.n)}
                    </text>
                  </g>
                );
              })}
              <line x1={Math.round(cx) + 0.5} x2={Math.round(cx) + 0.5} y1={2} y2={height - AXIS_H + 2} style={{ stroke: "var(--viz-axis)", strokeWidth: 1.5 }} />
            </g>
          );
        }}
      </ChartFrame>
      <ChartTooltip anchor={tip ? anchor : null}>
        {tip && (
          <>
            <TipTitle>
              {tip.label} · {F.count(tip.n)} rating{tip.n === 1 ? "" : "s"}
            </TipTitle>
            {[4, 3, 2, 1, 0].map((si) => (
              <TipRow key={si} color={STAR_COLOR[si]} swatch="rect" value={F.pct(tip.sh[si], 1)} label={STAR_LABEL[si]} sub={F.count(tip.counts[si])} />
            ))}
            <TipNote>
              Mean {tip.mean == null ? "–" : F.rating(tip.mean)} · {F.pct(tip.low, 1)} rated 2★ or lower
            </TipNote>
          </>
        )}
      </ChartTooltip>
    </>
  );
}
