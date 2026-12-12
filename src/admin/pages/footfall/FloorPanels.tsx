/* The Footfall page's linked trio: the lobby floor plan (heat / occupancy / dwell) with its time
   scrubber, the zones table and the zone × hour heatmap. One scrubber slot, one selected zone and
   one hovered zone are shared by all three, so pointing at anything lights it up everywhere. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Flame, Pause, Play, Timer, Users } from "lucide-react";
import { cn } from "@/lib/cn";
import { FloorPlan, Heatmap, LineChart, TipNote, TipRow } from "../../charts";
import { Panel, IconBtn } from "../../ui";
import { WALLS, ZONES } from "../../data/floorplan";
import type { ZoneId } from "../../data/types";
import { useGrid } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { Segmented } from "./parts";
import { SLOTS, SLOT_MIN, heatCells, heatMaxForSlots, mergeWindows, slotLabelMin, type ZoneSlots } from "./floorData";
import { ZONE_ORDER, slotRange, zoneName, type FloorMode, type ZoneFigures } from "./zones";

/* ======================================================================= */
/* Floor plan                                                              */
/* ======================================================================= */

export function FloorPlanPanel({
  zs,
  figures,
  mode,
  onMode,
  slot,
  onSlot,
  zone,
  onZone,
  hoverZone,
  onHoverZone,
  windows,
  scheduleLabel,
  daysNote,
}: {
  zs: ZoneSlots;
  figures: ZoneFigures;
  mode: FloorMode;
  onMode: (m: FloorMode) => void;
  slot: number | null;
  onSlot: (s: number | null) => void;
  zone: string | null;
  onZone: (z: string | null) => void;
  hoverZone: string | null;
  onHoverZone: (z: string | null) => void;
  windows: { from: number; to: number }[];
  scheduleLabel: string;
  daysNote: string;
}) {
  const heat = useMemo(() => {
    // Gamma 0.6 light: the lobby holds most person-seconds, so a linear ramp would hide the queue's hot spots.
    const g = (v: number) => Math.pow(v, 0.6);
    const cells = heatCells(zs, slot).map(g);
    let max = 0;
    if (slot == null) for (const v of cells) max = Math.max(max, v);
    else max = g(heatMaxForSlots(zs));
    return { cells, max };
  }, [zs, slot]);

  const values = useMemo(() => {
    const out: Partial<Record<string, number>> = {};
    for (const z of ZONE_ORDER) {
      if (slot == null) {
        const v = mode === "dwell" ? figures.dwell[z] : figures.mean[z];
        if (v != null) out[z] = v;
      } else if (zs.hasData[slot]) {
        out[z] = mode === "dwell" ? zs.dwell[z][slot] * 1000 : zs.occ[z][slot];
      }
    }
    return out;
  }, [figures, mode, slot, zs]);

  const fmt = mode === "dwell" ? (v: number) => F.mss(v) : (v: number) => F.dec1(v);
  const focus = hoverZone ?? zone;

  const takeaway = useMemo(() => {
    const occOf = (z: ZoneId) => (slot == null ? figures.mean[z] : zs.occ[z][slot]) ?? 0;
    if (focus) {
      const z = focus as ZoneId;
      const mean = slot == null ? figures.mean[z] : zs.occ[z][slot];
      const dw = slot == null ? figures.dwell[z] : zs.dwell[z][slot] * 1000;
      const when = slot == null ? "on an average day" : `at ${F.minuteOfDay(slotLabelMin(slot))}`;
      return `${zoneName(z)}: ${mean != null ? F.dec1(mean) : "no"} people ${when}${dw ? `, median stay ${F.mss(dw)}` : ""}${slot == null && figures.peak[z] != null ? `, peak ${F.count(figures.peak[z]!)}` : ""}`;
    }
    if (slot != null && !zs.hasData[slot]) return `No readings yet for ${slotRange(slot)}`;
    const ranked = ZONE_ORDER.map((z) => ({ z, v: occOf(z) })).sort((a, b) => b.v - a.v);
    const queue = occOf("concession_queue");
    if (slot == null)
      return `${zoneName(ranked[0].z)} holds the most people (${F.dec1(ranked[0].v)} on average), then ${zoneName(ranked[1].z)} (${F.dec1(ranked[1].v)}); the queue averages ${F.dec1(queue)}`;
    return `At ${F.minuteOfDay(slotLabelMin(slot))} on an average day: ${zoneName(ranked[0].z)} ${F.dec1(ranked[0].v)} people, ${zoneName(ranked[1].z)} ${F.dec1(ranked[1].v)}, queue ${F.dec1(queue)}`;
  }, [focus, slot, figures, zs]);

  // Reverse link (plan → table): read the zone under the pointer from the plan's own shapes.
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = (e.target as Element).getAttribute?.("d");
    const z = d ? ZONES.find((x) => x.path === d)?.id ?? null : null;
    if (z !== hoverZone) onHoverZone(z);
  };

  const whenLabel = slot == null ? "whole day" : slotRange(slot);
  return (
    <Panel
      id="ff-plan"
      span={7}
      title="Lobby floor plan"
      takeaway={takeaway}
      sources={["CV"]}
      preview
      footnote={`${daysNote}${mode === "heat" ? " Heat light is compressed (power 0.6) so small crowds still show." : ""}`}
      csv={() => ({
        filename: "lobby-zones",
        rows: [["Zone", "Mean occupancy", "Peak occupancy", "Median dwell (s)"], ...ZONE_ORDER.map((z) => [zoneName(z), round1(figures.mean[z]), figures.peak[z] ?? "", figures.dwell[z] != null ? Math.round(figures.dwell[z]! / 1000) : ""])],
      })}
    >
      {({ tableView }) => (
        <div>
          {!tableView && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <Segmented
                label="Floor plan layer"
                value={mode}
                onChange={onMode}
                options={[
                  { value: "heat", label: "Heat", icon: Flame, title: "Where people stand: person-seconds per spot" },
                  { value: "occupancy", label: "Occupancy", icon: Users, title: "Mean people present per zone" },
                  { value: "dwell", label: "Dwell", icon: Timer, title: "Median time a person stays in a zone" },
                ]}
              />
              <span className="text-label text-fg-2">{slot == null ? "Whole day, average" : <><span className="tnum font-semibold text-fg">{slotRange(slot)}</span>, average day</>}</span>
            </div>
          )}
          <div onPointerMove={onPointerMove} onPointerLeave={() => onHoverZone(null)}>
            <FloorPlan
              tableView={tableView}
              height={392}
              zones={ZONES}
              walls={WALLS}
              heat={{ cells: heat.cells, max: heat.max }}
              values={values}
              mode={mode}
              activeZone={focus}
              onZone={(z) => onZone(z)}
              valueFormat={fmt}
              legendLabel={mode === "heat" ? `Standing time per spot, ${whenLabel}` : mode === "dwell" ? `Median stay, ${whenLabel}` : `People present, ${whenLabel}`}
              ariaLabel={`Lobby floor plan, ${mode} layer, ${whenLabel}`}
              zoneTooltip={(id) => {
                const z = id as ZoneId;
                const atSlot = slot != null && zs.hasData[slot];
                return (
                  <>
                    <TipRow swatch="none" value={F.dec1(atSlot ? zs.occ[z][slot!] : (figures.mean[z] ?? 0))} label={atSlot ? `people, ${slotRange(slot!)}` : "people on average"} />
                    <TipRow swatch="none" value={F.count(atSlot ? zs.peak[z][slot!] : (figures.peak[z] ?? 0))} label="peak" muted />
                    {(atSlot ? zs.dwell[z][slot!] : figures.dwell[z]) ? (
                      <TipRow swatch="none" value={F.mss(atSlot ? zs.dwell[z][slot!] * 1000 : figures.dwell[z]!)} label="median stay" muted />
                    ) : null}
                    <TipNote>{zone === id ? "Selected. Click again to clear." : "Click to select this zone everywhere."}</TipNote>
                  </>
                );
              }}
            />
          </div>
          {!tableView && <TimeScrubber zs={zs} slot={slot} onSlot={onSlot} windows={windows} scheduleLabel={scheduleLabel} />}
        </div>
      )}
    </Panel>
  );
}

function round1(v: number | undefined): number | string {
  return v == null ? "" : Math.round(v * 10) / 10;
}

/* ======================================================================= */
/* Time scrubber                                                           */
/* ======================================================================= */

const TICK_HOURS = [10, 12, 14, 16, 18, 20, 22, 24, 26];

export function TimeScrubber({
  zs,
  slot,
  onSlot,
  windows,
  scheduleLabel,
}: {
  zs: ZoneSlots;
  slot: number | null;
  onSlot: (s: number | null) => void;
  windows: { from: number; to: number }[];
  scheduleLabel: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [drag, setDrag] = useState(false);
  const last = Math.max(0, zs.lastSlot);
  const partial = zs.lastSlot < SLOTS - 1;
  const merged = useMemo(() => mergeWindows(windows), [windows]);

  // Playback: 1 second per 15-minute slot; stops at the last slot with readings.
  const slotRef = useRef(slot);
  useEffect(() => {
    slotRef.current = slot;
  }, [slot]);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const cur = slotRef.current;
      const next = cur == null ? 0 : cur + 1;
      if (next > last) {
        setPlaying(false);
        return;
      }
      onSlot(next);
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing, last, onSlot]);

  const fromX = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r) return 0;
    const f = Math.max(0, Math.min(0.9999, (clientX - r.left) / r.width));
    return Math.min(last, Math.floor(f * SLOTS));
  };
  const onKey = (e: KeyboardEvent) => {
    const cur = slot ?? -1;
    let n: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") n = Math.min(last, cur + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") n = Math.max(0, cur < 0 ? last : cur - 1);
    else if (e.key === "PageUp") n = Math.min(last, cur + 4);
    else if (e.key === "PageDown") n = Math.max(0, cur - 4);
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = last;
    else if (e.key === "Escape" || e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      setPlaying(false);
      onSlot(null);
      return;
    }
    if (n == null) return;
    e.preventDefault();
    setPlaying(false);
    onSlot(n);
  };
  const pct = (min: number) => `${((min - 600) / 960) * 100}%`;

  return (
    <div className="mt-4 border-t border-hairline pt-3">
      <div className="mb-2 flex items-center gap-2">
        <IconBtn
          icon={playing ? Pause : Play}
          label={playing ? "Pause the day" : "Play the day, 15 minutes a second"}
          variant="tonal"
          size="sm"
          onClick={() => {
            if (playing) setPlaying(false);
            else {
              if (slot == null || slot >= last) onSlot(0);
              setPlaying(true);
            }
          }}
        />
        <button
          type="button"
          aria-pressed={slot == null}
          onClick={() => {
            setPlaying(false);
            onSlot(null);
          }}
          className={cn(
            "inline-flex h-8 items-center rounded-full px-3 text-label transition-colors duration-(--dur-quick)",
            slot == null ? "bg-primary text-on-primary" : "bg-tonal text-fg hover:bg-tonal-strong",
          )}
        >
          Whole day
        </button>
        <p className="ml-1 min-w-0 flex-1 truncate text-label text-fg-2" aria-live="polite">
          {slot == null ? (
            <>Average day, all trading hours. Drag along the day or press play.</>
          ) : (
            <>
              <span className="tnum font-semibold text-fg">{slotRange(slot)}</span> on an average day
            </>
          )}
        </p>
      </div>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Time of day"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={slot ?? undefined}
        aria-valuetext={slot == null ? "Whole day" : slotRange(slot)}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(true);
          setPlaying(false);
          onSlot(fromX(e.clientX));
        }}
        onPointerMove={(e) => {
          if (drag) onSlot(fromX(e.clientX));
        }}
        onPointerUp={() => setDrag(false)}
        className="group relative h-9 cursor-pointer touch-none rounded-xs outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        {/* interval windows */}
        {merged.map((w, i) => (
          <span
            key={i}
            title={`Interval window ${F.minuteOfDay(w.from)} – ${F.minuteOfDay(w.to)}${w.n > 1 ? ` (${w.n} shows overlap)` : ""}`}
            className="absolute top-[11px] h-4 rounded-[3px] bg-mark/35"
            style={{ left: pct(w.from), width: `calc(${((w.to - w.from) / 960) * 100}% - 1px)` }}
          />
        ))}
        {/* track */}
        <span className="absolute inset-x-0 top-[18px] h-1 rounded-full bg-tonal-strong" />
        {partial && (
          <span
            className="absolute top-[14px] right-0 h-3 rounded-r-full bg-surface-muted"
            style={{ left: `${((last + 1) / SLOTS) * 100}%` }}
            title="No readings yet: later today"
          />
        )}
        {/* thumb */}
        {slot != null && (
          <span
            aria-hidden
            className="absolute top-[11px] size-4.5 -translate-x-1/2 rounded-full border-2 border-surface bg-fg shadow-float transition-[left] duration-(--dur-quick) ease-standard motion-reduce:transition-none"
            style={{ left: `${((slot + 0.5) / SLOTS) * 100}%` }}
          />
        )}
      </div>
      <div className="relative mt-0.5 h-4">
        {TICK_HOURS.map((h) => (
          <span key={h} className="absolute -translate-x-1/2 text-caption whitespace-nowrap tnum text-fg-2 first:translate-x-0 last:-translate-x-full" style={{ left: pct(h * 60) }}>
            {F.hourLabel(h)}
          </span>
        ))}
      </div>
      <p className="mt-2 flex items-center gap-2 text-caption text-fg-2">
        <span aria-hidden className="inline-block h-2.5 w-4 rounded-[3px] bg-mark/35" />
        Interval windows, from the schedule of {scheduleLabel}
        {partial && (
          <>
            <span aria-hidden className="ml-3 inline-block h-2.5 w-4 rounded-[3px] bg-surface-muted ring-1 ring-hairline" />
            Later today, no readings yet
          </>
        )}
      </p>
    </div>
  );
}

/* ======================================================================= */
/* Zones table                                                             */
/* ======================================================================= */

export function ZonesPanel({
  zs,
  figures,
  slot,
  onSlot,
  zone,
  onZone,
  hoverZone,
  onHoverZone,
  windows,
  className,
}: {
  zs: ZoneSlots;
  onSlot: (s: number | null) => void;
  windows: { from: number; to: number }[];
  figures: ZoneFigures;
  slot: number | null;
  zone: string | null;
  onZone: (z: string | null) => void;
  hoverZone: string | null;
  onHoverZone: (z: string | null) => void;
  className?: string;
}) {
  const maxMean = Math.max(1, ...ZONE_ORDER.map((z) => figures.mean[z] ?? 0));
  const atSlot = slot != null && zs.hasData[slot];
  const maxAt = atSlot ? Math.max(1, ...ZONE_ORDER.map((z) => zs.occ[z][slot!])) : 1;
  const longest = ZONE_ORDER.filter((z) => z !== "lounge").reduce((a, b) => ((figures.dwell[b] ?? 0) > (figures.dwell[a] ?? 0) ? b : a));
  const busiest = ZONE_ORDER.reduce((a, b) => ((figures.mean[b] ?? 0) > (figures.mean[a] ?? 0) ? b : a));
  const takeaway = `${zoneName(busiest)} is the busiest floor; outside the lounge, people stay longest in the ${zoneName(longest).toLowerCase()} (${figures.dwell[longest] != null ? F.mss(figures.dwell[longest]!) : "n/a"} median)`;

  const head = "px-2 py-2 text-left text-overline text-fg-2 first:pl-0 last:pr-0";
  return (
    <Panel
      span={5}
      title="Zones"
      takeaway={takeaway}
      sources={["CV"]}
      preview
      className={className}
      csv={() => ({
        filename: "zones",
        rows: [["Zone", "Peak occupancy", "Mean occupancy", "Median dwell (m:ss)", ...(atSlot ? [`People ${slotRange(slot!)}`] : [])], ...ZONE_ORDER.map((z) => [zoneName(z), figures.peak[z] ?? "", round1(figures.mean[z]), figures.dwell[z] != null ? F.mss(figures.dwell[z]!) : "", ...(atSlot ? [round1(zs.occ[z][slot!])] : [])])],
      })}
      footnote={zone ? "Selected zone is outlined on the plan and marked in the heatmap. Click it again to clear." : "Hover a row to find the zone on the plan; click to select it."}
    >
      <table className="w-full border-collapse">
        <caption className="sr-only">Zone occupancy and dwell, average day</caption>
        <thead>
          <tr className="border-b border-hairline">
            <th scope="col" className={head}>
              Zone
            </th>
            <th scope="col" className={cn(head, "text-right")}>
              Peak
            </th>
            <th scope="col" className={cn(head, "w-[34%] text-right")}>
              Mean · people
            </th>
            <th scope="col" className={cn(head, "text-right")}>
              Dwell
            </th>
            {atSlot && (
              <th scope="col" className={cn(head, "text-right")}>
                {F.minuteOfDay(slotLabelMin(slot!)).replace(" ", " ")}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {ZONE_ORDER.map((z) => {
            const sel = zone === z;
            const hov = hoverZone === z;
            const mean = figures.mean[z];
            return (
              <tr
                key={z}
                tabIndex={0}
                aria-selected={sel}
                onPointerEnter={() => onHoverZone(z)}
                onPointerLeave={() => onHoverZone(null)}
                onFocus={() => onHoverZone(z)}
                onBlur={() => onHoverZone(null)}
                onClick={() => onZone(sel ? null : z)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onZone(sel ? null : z);
                  }
                }}
                className={cn(
                  "relative cursor-pointer border-b border-hairline outline-none last:border-b-0 focus-visible:bg-tonal",
                  sel ? "bg-accent-soft" : hov ? "bg-tonal" : "hover:bg-tonal",
                )}
              >
                <th scope="row" className="relative h-(--adm-row-h) py-1 pr-2 text-left text-label font-semibold text-fg">
                  {sel && <span aria-hidden className="absolute top-1.5 bottom-1.5 -left-(--adm-card-pad) w-[3px] rounded-r-full bg-mark" />}
                  {zoneName(z)}
                </th>
                <td className="px-2 text-right text-label tnum text-fg">{figures.peak[z] != null ? F.count(figures.peak[z]!) : "–"}</td>
                <td className="px-2">
                  <div className="flex items-center justify-end gap-2">
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-tonal">
                      <span className="block h-full rounded-full bg-viz-1" style={{ width: `${((mean ?? 0) / maxMean) * 100}%` }} />
                    </span>
                    <span className="w-10 text-right text-label tnum text-fg">{mean != null ? F.dec1(mean) : "–"}</span>
                  </div>
                </td>
                <td className="px-2 text-right text-label tnum text-fg last:pr-0">{figures.dwell[z] != null ? F.mss(figures.dwell[z]!) : "–"}</td>
                {atSlot && (
                  <td className="pl-2 text-right text-label tnum text-fg">
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden className="inline-block h-2 rounded-full bg-viz-2" style={{ width: `${Math.max(2, (zs.occ[z][slot!] / maxAt) * 28)}px` }} />
                      {F.dec1(zs.occ[z][slot!])}
                    </span>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <ZoneProfile zs={zs} zone={(hoverZone ?? zone ?? "concession_queue") as ZoneId} slot={slot} onSlot={onSlot} windows={windows} />
    </Panel>
  );
}

/** The focused zone through the average day: the linked detail under the table. */
function ZoneProfile({ zs, zone, slot, onSlot, windows }: { zs: ZoneSlots; zone: ZoneId; slot: number | null; onSlot: (s: number | null) => void; windows: { from: number; to: number }[] }) {
  const pts = useMemo(() => Array.from({ length: SLOTS }, (_, s) => ({ t: (slotLabelMin(s) + SLOT_MIN / 2) / 60, v: zs.hasData[s] ? zs.occ[zone][s] : null })), [zs, zone]);
  const shade = useMemo(() => mergeWindows(windows).map((w) => ({ from: w.from / 60, to: w.to / 60 })), [windows]);
  const peakS = pts.reduce((b, p, i) => ((p.v ?? -1) > (pts[b].v ?? -1) ? i : b), 0);
  return (
    <div className="mt-4 border-t border-hairline pt-3">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <p className="text-label text-fg">
          <span className="font-semibold">{zoneName(zone)}</span> <span className="text-fg-2">through the day</span>
        </p>
        {pts[peakS].v != null && (
          <span className="text-caption text-fg-2">
            Busiest {F.minuteOfDay(slotLabelMin(peakS))}, <span className="tnum font-semibold text-fg">{F.dec1(pts[peakS].v!)}</span> people
          </span>
        )}
      </div>
      <div className="cursor-pointer" onClick={() => slot != null && onSlot(slot)}>
        <LineChart
          height={132}
          x="linear"
          series={[{ key: zone, label: zoneName(zone), points: pts }]}
          area
          shade={shade}
          xFormat={(h) => F.minuteOfDay(Math.round(h * 60))}
          yFormat={(v) => `${F.dec1(v)} people`}
          yTickFormat={(v) => F.count(v)}
          hoverT={slot != null ? (slotLabelMin(slot) + SLOT_MIN / 2) / 60 : null}
          onHoverT={() => undefined}
          legend={false}
          ariaLabel={`${zoneName(zone)}: mean people present through an average day`}
        />
      </div>
    </div>
  );
}

/* ======================================================================= */
/* Zone × hour heatmap                                                     */
/* ======================================================================= */

export function ZoneHeatmapPanel({
  slot,
  zone,
  hoverZone,
  onPick,
}: {
  slot: number | null;
  zone: string | null;
  hoverZone: string | null;
  onPick: (zone: string, hour: number) => void;
}) {
  const grid = useGrid("zone_occupancy", "zone", "hourOfDay");
  // Square-root colour so the queue and lounge still read beside the lobby; values and tooltips stay true.
  const sqrtCells = useMemo(() => grid.cells.map((c) => ({ ...c, value: c.value == null ? null : Math.sqrt(Math.max(0, c.value)) })), [grid.cells]);
  const rows = useMemo(() => ZONE_ORDER.filter((z) => grid.rows.some((r) => r.key === z)).map((z) => ({ key: z, label: zoneName(z).replace("Corridor, ", "") })), [grid.rows]);
  const cols = useMemo(() => grid.cols.map((c) => ({ key: c.key, label: F.hourLabel(Number(c.key)).replace(" ", "") })), [grid.cols]);
  const top = grid.cells.reduce<(typeof grid.cells)[number] | null>((a, b) => ((b.value ?? -1) > (a?.value ?? -1) ? b : a), null);
  const lounge = grid.cells.filter((c) => c.row === "lounge" && c.value != null);
  const loungePeak = lounge.reduce<(typeof lounge)[number] | null>((a, b) => ((b.value ?? 0) > (a?.value ?? 0) ? b : a), null);
  const hour = slot != null ? Math.floor(slotLabelMin(slot) / 60) : null;
  const selRow = hoverZone ?? zone;
  const selected = selRow && hour != null ? { row: selRow, col: String(hour) } : null;
  const takeaway = top?.value
    ? `${zoneName(top.row)} peaks at ${F.dec1(top.value)} people around ${F.hourLabel(Number(top.col))}${loungePeak?.value ? `; the lounge tops out at ${F.dec1(loungePeak.value)} at ${F.hourLabel(Number(loungePeak.col))}` : ""}`
    : "No camera readings in this range";

  return (
    <Panel span={6} title="Zone occupancy by hour" takeaway={takeaway} sources={["CV"]} preview footnote="Mean people present, average day. Click a cell to move the floor plan to that hour and zone.">
      {({ tableView }) => (
        <Heatmap
          tableView={tableView}
          rows={rows}
          cols={cols}
          cells={sqrtCells}
          scale="seq-b"
          valueFormat={(v) => F.dec1(v * v)}
          legendLabel="Mean people present (square-root scale)"
          rowHeight={30}
          selected={selected}
          onSelect={(r, c) => onPick(r, Number(c))}
          ariaLabel="Zone occupancy by hour of day"
        />
      )}
    </Panel>
  );
}
