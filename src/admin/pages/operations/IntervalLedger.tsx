/* Operations · Interval ledger (plan §4.3). One row per day (per week past 35 days), one cell per show
   slot (screen + start time). The cell is the served-before-interval-ends share on a diverging scale
   around the target: navy above, neutral at the target, gold below. Below-target cells also print the
   late count, so colour is never alone. Hatched = no interval orders; struck through = cancelled;
   dashed = still to come today. Cells are buttons: click (or Enter) opens the Interval drawer.
   Bespoke rather than the kit Heatmap because each cell carries three facts (share, late count, state)
   and is the entry point to the drawer; it reuses the kit's diverging ramp, ink rule, legend and tooltip. */
import { useRef, useState, type KeyboardEvent } from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { ChartTable, ChartTooltip, DIVERGING_STOPS, ScaleLegend, TipNote, TipRow, TipTitle, divergingColor, divergingStep, inkForDiverging, slotColor, type TooltipAnchor } from "../../charts";
import { movieShort } from "../../data/entities";
import { useAdminData } from "../../metrics/hooks";
import type { LedgerData } from "./ledgerData";
import * as F from "../../metrics/format";
import { useDisplay } from "../../state/theme";

/** CSS twin of the kit's null hatch (an SVG pattern can't paint an HTML cell). */
const HATCH = "repeating-linear-gradient(135deg, var(--viz-axis) 0 1px, transparent 1px 6px)";

/** Fixed spread so a colour means the same thing on every range: ±15pp reaches the end of each arm. */
const SPREAD = 0.15;

export function IntervalLedger({ data, tableView, onOpen, selectedShow }: { data: LedgerData; tableView: boolean; onOpen: (showIdx: number) => void; selectedShow: number | null }) {
  const { ds, ctx } = useAdminData();
  const theme = useDisplay((s) => s.theme);
  const target = ctx.settings.targets.servedInInterval;
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [anchor, setAnchor] = useState<TooltipAnchor | null>(null);
  const refs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const { rows, cols, cells } = data;

  if (tableView) {
    return (
      <ChartTable
        caption="Served before the interval ended, by day and show"
        maxHeight={480}
        columns={[{ key: "__row", header: data.byWeek ? "Week" : "Day" }, ...cols.map((c) => ({ key: c.key, header: c.label, align: "right" as const }))]}
        rows={rows.map((r) => {
          const o: Record<string, unknown> = { __row: r.label };
          for (const c of cols) {
            const cell = cells.get(`${r.key}|${c.key}`);
            o[c.key] = !cell ? "–" : cell.state === "cancelled" ? "Cancelled" : cell.state === "later" ? "Later" : !cell.orders ? "No orders" : `${F.pct(cell.served / cell.orders, 0)}${cell.missed ? ` (${cell.missed} late)` : ""}`;
          }
          return o;
        })}
      />
    );
  }

  const rowH = rows.length <= 3 ? 44 : rows.length <= 10 ? 34 : 28;
  const move = (e: KeyboardEvent, r: number, c: number) => {
    let nr = r;
    let nc = c;
    if (e.key === "ArrowRight") nc = Math.min(cols.length - 1, c + 1);
    else if (e.key === "ArrowLeft") nc = Math.max(0, c - 1);
    else if (e.key === "ArrowDown") nr = Math.min(rows.length - 1, r + 1);
    else if (e.key === "ArrowUp") nr = Math.max(0, r - 1);
    else if (e.key === "Home") nc = 0;
    else if (e.key === "End") nc = cols.length - 1;
    else if (e.key === "Escape") {
      setHover(null);
      setAnchor(null);
      return;
    } else return;
    e.preventDefault();
    const el = refs.current.get(`${nr}|${nc}`);
    el?.focus();
  };
  const hc = hover ? cells.get(`${rows[hover.r].key}|${cols[hover.c].key}`) : null;
  const firstKey = (() => {
    for (const r of rows) for (const c of cols) if (cells.has(`${r.key}|${c.key}`)) return `${r.key}|${c.key}`;
    return null;
  })();

  return (
    <div>
      <div className="adm-plot-well overflow-x-auto rounded-xs p-2">
        <div role="grid" aria-label="Interval ledger: served before the interval ended, by day and show" className="grid min-w-[56rem] gap-0.5" style={{ gridTemplateColumns: `minmax(6.5rem, 8rem) repeat(${cols.length}, minmax(0, 1fr))` }} onPointerLeave={() => { setHover(null); setAnchor(null); }}>
          <div role="row" className="contents">
            <div role="columnheader" className="sticky left-0" />
            {cols.map((c, ci) => (
              <div key={c.key} role="columnheader" className={cn("flex flex-col items-center pb-1 text-caption leading-4 tnum", hover?.c === ci ? "font-semibold text-fg" : "text-fg-2")}>
                <span className="flex items-center gap-1">
                  <span aria-hidden className="size-1.5 rounded-full" style={{ background: slotColor(c.screen) }} />S{c.screen}
                </span>
                <span>{F.minuteOfDay(c.startMin).replace(":00", "")}</span>
              </div>
            ))}
          </div>
          {rows.map((r, ri) => (
            <div key={r.key} role="row" className="contents">
              <div role="rowheader" className={cn("flex flex-col justify-center pr-2 text-right text-caption leading-4", hover?.r === ri ? "font-semibold text-fg" : "text-fg-2")} style={{ height: rowH }}>
                <span className="whitespace-nowrap tnum">{r.label}</span>
                {r.sub && rowH >= 34 && <span className="text-fg-3">{r.sub}</span>}
              </div>
              {cols.map((c, ci) => {
                const cell = cells.get(`${r.key}|${c.key}`);
                const s = cell && cell.orders ? cell.served / cell.orders : null;
                const t = s == null ? 0 : Math.max(-1, Math.min(1, (target - s) / SPREAD));
                const fill = s == null ? null : divergingColor(t);
                const ink = s == null ? "var(--fg-2)" : inkForDiverging(divergingStep(t), theme);
                const sel = cell?.shows.includes(selectedShow ?? -1);
                const isTab = firstKey === `${r.key}|${c.key}`;
                const label = !cell ? "" : cell.state === "cancelled" ? "Cancelled" : cell.state === "later" ? "Later" : s == null ? "No orders" : `${F.pct(s, 1)} served${cell.missed ? `, ${cell.missed} late` : ""}`;
                return (
                  <div key={c.key} role="gridcell" style={{ height: rowH }}>
                    {cell ? (
                      <button
                        ref={(el) => {
                          if (el) refs.current.set(`${ri}|${ci}`, el);
                          else refs.current.delete(`${ri}|${ci}`);
                        }}
                        type="button"
                        tabIndex={isTab ? 0 : -1}
                        aria-label={`${r.label}, ${c.label}: ${label}`}
                        disabled={cell.state === "later" || cell.state === "cancelled"}
                        onClick={() => onOpen(cell.shows[cell.shows.length - 1])}
                        onKeyDown={(e) => move(e, ri, ci)}
                        onFocus={(e) => {
                          setHover({ r: ri, c: ci });
                          const b = e.currentTarget.getBoundingClientRect();
                          setAnchor({ x: b.left + b.width / 2, y: b.top });
                        }}
                        onPointerMove={(e) => {
                          setHover({ r: ri, c: ci });
                          setAnchor({ x: e.clientX, y: e.clientY });
                        }}
                        className={cn(
                          "relative flex h-full w-full items-center justify-center gap-0.5 rounded-[3px] text-caption font-semibold tnum outline-offset-1 transition-shadow",
                          cell.state === "later" && "border border-dashed border-hairline text-fg-3",
                          cell.state === "cancelled" && "text-fg-3 line-through",
                          (hover?.r === ri && hover?.c === ci) && "ring-2 ring-fg",
                          sel && "ring-2 ring-mark",
                          cell.state !== "later" && cell.state !== "cancelled" && "cursor-pointer",
                        )}
                        style={{ background: fill ?? (cell.state === "none" || cell.state === "cancelled" ? HATCH : undefined), color: ink }}
                      >
                        {s == null ? (
                          cell.state === "none" ? <span className="sr-only">No interval orders</span> : null
                        ) : s < 0.9 && cell.missed ? (
                          <>
                            <TriangleAlert size={16} strokeWidth={1.75} aria-hidden className="-ml-0.5 shrink-0" />
                            {cell.missed}
                          </>
                        ) : (
                          F.pct(s, 0)
                        )}
                        {cell.state === "live" && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-success" />}
                      </button>
                    ) : (
                      <span className="block h-full w-full" aria-hidden />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
        <ScaleLegend colors={[...DIVERGING_STOPS]} min={F.pct(target + SPREAD > 1 ? 1 : target + SPREAD, 0)} max={F.pct(target - SPREAD, 0)} mid={F.pct(target, 0)} label="Served in interval (navy above target, gold below)" />
        <span className="inline-flex items-center gap-1 text-caption text-fg-2">
          <TriangleAlert size={16} strokeWidth={1.75} aria-hidden /> n = late orders, printed below 90%
        </span>
        <span className="inline-flex items-center gap-1.5 text-caption text-fg-2">
          <span aria-hidden className="h-3 w-4 rounded-[3px]" style={{ background: HATCH }} /> no interval orders
        </span>
      </div>
      <ChartTooltip anchor={hover && hc ? anchor : null}>
        {hover && hc && (
          <>
            <TipTitle>
              {rows[hover.r].label} · {cols[hover.c].label} · {movieShort(ds.shows[hc.shows[hc.shows.length - 1]].movieId)}
            </TipTitle>
            {hc.state === "later" ? (
              <TipRow swatch="none" value="Later today" />
            ) : hc.state === "cancelled" ? (
              <TipRow swatch="none" value="Cancelled" />
            ) : hc.orders ? (
              <>
                <TipRow swatch="rect" color={divergingColor(Math.max(-1, Math.min(1, (target - hc.served / hc.orders) / SPREAD)))} value={F.pct(hc.served / hc.orders, 1)} label={hc.state === "live" ? "served so far" : "served before the interval ended"} />
                <TipRow swatch="none" value={`${hc.missed} late`} label={`of ${hc.orders} interval orders`} />
                <TipRow swatch="none" value={F.count(hc.peak)} label="peak open orders" />
                <TipNote>{data.byWeek ? `${hc.shows.length} shows pooled · click for the latest` : "Click to open the interval"}</TipNote>
              </>
            ) : (
              <TipRow swatch="none" value="No interval orders" />
            )}
          </>
        )}
      </ChartTooltip>
    </div>
  );
}
