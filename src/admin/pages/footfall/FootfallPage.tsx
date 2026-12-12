/* /admin/footfall: Footfall & Movement (plan §4.4). Where people go, where they wait, where the
   concession loses them. Every number here is camera-derived or joined with camera data, and the
   camera feed is a simulated preview: the banner says so up front and every card carries the
   CV preview badge. */
import { useCallback, useMemo, useState } from "react";
import { Cctv } from "lucide-react";
import "./streamMetrics";
import { Banner, KpiRow, PanelGrid } from "../../ui";
import { SourceBadge } from "../../ui";
import { useAdminData, useFilters, useMetrics, useStaleClass } from "../../metrics/hooks";
import { usePageParam } from "../../state/filters";
import * as F from "../../metrics/format";
import { cn } from "@/lib/cn";
import { ShowDrawer } from "../shared/ShowDrawer";
import { IntervalDrawer } from "../shared/IntervalDrawer";
import { MetricKpi } from "./parts";
import { intervalWindowsOf, slotLabelMin, SLOT_MIN, zoneSlots } from "./floorData";
import { FloorPlanPanel, ZoneHeatmapPanel, ZonesPanel } from "./FloorPanels";
import { useZoneFigures, type FloorMode } from "./zones";
import { AppVsQueuePanel, ConcessionFunnelPanel, DwellSpendPanel, FlowPanel, QueueDayPanel } from "./MovementPanels";

export default function FootfallPage() {
  const { ctx, ds, filters } = useAdminData();
  const { compareLabel } = useFilters();
  const stale = useStaleClass();

  /* ---- linked state: scrubber slot, selected zone (URL), hovered zone (local) ---- */
  const [modeP, setModeP] = usePageParam("ff.mode", "heat");
  const [slotP, setSlotP] = usePageParam("ff.t", "");
  const [zoneP, setZoneP] = usePageParam("ff.z", "");
  const [hoverZone, setHoverZone] = useState<string | null>(null);
  const [showIdx, setShowIdx] = useState<number | null>(null);
  const [intervalIdx, setIntervalIdx] = useState<number | null>(null);
  const mode = (["heat", "occupancy", "dwell"].includes(modeP) ? modeP : "heat") as FloorMode;
  const slot = slotP === "" ? null : Math.max(0, Math.min(63, Number(slotP) || 0));
  const zone = zoneP || null;
  const setSlot = useCallback((s: number | null) => setSlotP(s == null ? null : String(s)), [setSlotP]);
  const setZone = useCallback((z: string | null) => setZoneP(z), [setZoneP]);

  const zs = useMemo(() => zoneSlots(ctx, filters.from, filters.to), [ctx, filters.from, filters.to]);
  const figures = useZoneFigures();
  const scheduleDay = Math.min(filters.to, ds.today);
  const windows = useMemo(() => intervalWindowsOf(ctx, scheduleDay), [ctx, scheduleDay]);
  const scheduleLabel = F.dateWithDay(ds.days[scheduleDay]);

  /* ---- KPI row ---- */
  const [footfall, capture, wait, waitP90, abandon, lost, coverage, recon] = useMetrics(["footfall", "capture_rate", "queue_wait", "queue_wait_p90", "queue_abandon", "lost_to_queue", "cv_coverage", "reconciliation"]);
  const reconOk = recon.value != null && recon.value >= 1.05 && recon.value <= 1.15;

  const excludedNote = zs.excluded.length
    ? `${zs.excluded.length} day${zs.excluded.length === 1 ? "" : "s"} under ${F.pct(ctx.settings.cvCoverageFloor, 0)} camera coverage left out (${zs.excluded.map((d) => F.dateShort(ds.days[d])).join(", ")}).`
    : null;
  const daysNote = `Average of ${zs.days.length} day${zs.days.length === 1 ? "" : "s"}${filters.to >= ds.today ? ", today up to now" : ""}. ${excludedNote ?? ""}`.trim();
  const dimFiltered = filters.screens.length > 0 || filters.movies.length > 0;

  return (
    <div className={cn("space-y-(--adm-gap)", stale)}>
      <PreviewBanner coverage={coverage.value} />
      {dimFiltered && (
        <Banner tone="info" title="Screen and film filters:">
          cameras watch the whole lobby, so the floor plan, zones, queue and flows stay venue-wide. The funnel, app-vs-queue and dwell-vs-spend cards follow your filters.
        </Banner>
      )}

      <KpiRow label="Footfall headline figures">
        <MetricKpi m={footfall} period={compareLabel} />
        <MetricKpi m={capture} period={compareLabel} label="Capture rate" />
        <MetricKpi m={wait} period={compareLabel} label="Queue wait" secondary={waitP90.value != null ? { value: waitP90.display, label: "p90" } : undefined} />
        <MetricKpi m={abandon} period={compareLabel} />
        <MetricKpi m={lost} period={compareLabel} label="Sales lost to the queue" />
        <MetricKpi
          m={coverage}
          period={compareLabel}
          secondary={recon.value != null ? { value: F.ratio(recon.value, 2), label: reconOk ? "per admit" : "per admit, check" } : undefined}
        />
      </KpiRow>

      <PanelGrid>
        <FloorPlanPanel
          zs={zs}
          figures={figures}
          mode={mode}
          onMode={(m) => setModeP(m)}
          slot={slot}
          onSlot={setSlot}
          zone={zone}
          onZone={setZone}
          hoverZone={hoverZone}
          onHoverZone={setHoverZone}
          windows={windows}
          scheduleLabel={scheduleLabel}
          daysNote={daysNote}
        />
        <ZonesPanel zs={zs} figures={figures} slot={slot} onSlot={setSlot} windows={windows} zone={zone} onZone={setZone} hoverZone={hoverZone} onHoverZone={setHoverZone} />

        <ConcessionFunnelPanel />
        <FlowPanel />

        <QueueDayPanel
          windows={windows}
          scheduleLabel={scheduleLabel}
          excludedNote={excludedNote}
          onPickMinute={(min) => setSlot(Math.max(0, Math.min(63, Math.floor((min - 600) / SLOT_MIN))))}
        />
        <AppVsQueuePanel onOpenInterval={setIntervalIdx} />

        <DwellSpendPanel onOpenShow={setShowIdx} />
        <ZoneHeatmapPanel
          slot={slot}
          zone={zone}
          hoverZone={hoverZone}
          onPick={(z, hour) => {
            setZone(z);
            const s = Math.floor((hour * 60 - 600) / SLOT_MIN);
            // Land on the busiest 15 minutes of that hour for the zone.
            let best = s;
            for (let k = s; k < s + 4 && k < 64; k++) if ((zs.occ[z as keyof typeof zs.occ]?.[k] ?? 0) > (zs.occ[z as keyof typeof zs.occ]?.[best] ?? 0)) best = k;
            setSlot(Math.max(0, Math.min(zs.lastSlot >= 0 ? zs.lastSlot : 63, best)));
            document.getElementById("ff-plan")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />
      </PanelGrid>

      <p className="text-caption text-fg-2">
        Time slots read as {F.minuteOfDay(slotLabelMin(0))} onwards in {SLOT_MIN}-minute steps. Camera figures are simulated until the feed goes live.
      </p>

      <ShowDrawer showIdx={showIdx} onClose={() => setShowIdx(null)} />
      <IntervalDrawer showIdx={intervalIdx} onClose={() => setIntervalIdx(null)} />
    </div>
  );
}

/* The preview notice: unmissable, never dismissible, says what is and is not real. */
function PreviewBanner({ coverage }: { coverage: number | null }) {
  return (
    <div role="status" className="flex items-stretch gap-4 rounded-md border border-dashed border-mark/60 bg-accent-soft p-4">
      <div aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-sm bg-accent text-on-accent">
        <Cctv size={24} strokeWidth={1.75} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-headline text-fg">
          Preview: computer-vision data on this page is simulated
          <SourceBadge source="CV" />
        </p>
        <p className="mt-1 text-label font-medium text-fg-2">
          The camera feed isn’t live yet. Shapes and relationships are representative; the numbers are not measurements. Box-office, counter and app figures joined to them are real dataset values.
        </p>
      </div>
      <div className="hidden shrink-0 flex-col items-end justify-center border-l border-mark/30 pl-4 text-right @[60rem]:flex lg:flex">
        <span className="text-overline text-fg-2">Feed status</span>
        <span className="mt-0.5 text-label font-semibold text-fg">Simulated · {coverage != null ? `${F.pct(coverage, 0)} coverage` : "no coverage"}</span>
      </div>
    </div>
  );
}
