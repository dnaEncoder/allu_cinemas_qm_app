/* 5. Data sources: the four feeds with status, last sync and records in the range. Computer vision is
   honest about being a simulated preview: hollow dashed card, CV badge, six cameras with coverage. */
import { useMemo } from "react";
import { Camera, Clapperboard, Smartphone, Store, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { MeterList } from "../../charts";
import { streamFor } from "../../data/rng";
import type { SourceId } from "../../data/types";
import { useAdminData, useMetrics } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { useAdminStore } from "../../state/store";
import { SourceBadge, StatusLabel } from "../../ui";
import { SettingsSection } from "./kit";

const CAMERAS = ["Entrance", "Ticket check", "Lobby north", "Concession queue", "Counter frontage", "Lounge and corridors"];
/** Per-camera spread around the venue's coverage (sums to zero). */
const SPREAD = [0.03, 0.02, 0.012, -0.004, -0.018, -0.04];

function ago(now: number, at: number | null): string {
  if (at == null) return "No data yet";
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min ago`;
  return `${F.clock(at)}, ${F.dateShort(at)}`;
}

function SourceCard({ icon: Icon, name, source, status, sync, rows, children, preview, className }: { icon: LucideIcon; name: string; source: SourceId; status: React.ReactNode; sync: string; rows: { label: string; value: string }[]; children?: React.ReactNode; preview?: boolean; className?: string }) {
  const head = (
    <>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-tonal">
          <Icon size={20} strokeWidth={1.75} aria-hidden className="text-fg" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-headline text-fg">{name}</h3>
            <SourceBadge source={source} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-fg-2">
            {status}
            <span>{sync}</span>
          </div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
        {rows.map((r) => (
          <div key={r.label} className="min-w-0">
            <dt className="text-caption text-fg-2">{r.label}</dt>
            <dd className="adm-figure-sm text-fg">{r.value}</dd>
          </div>
        ))}
      </dl>
      {preview && <p className="mt-4 text-caption text-fg-2">Footfall, queue, dwell and floor heat on Footfall & Movement come from this simulated feed: shapes are representative, numbers are not measurements.</p>}
    </>
  );
  return (
    <div className={cn("min-w-0 rounded-md p-(--adm-card-pad)", preview ? "border border-dashed border-fg-3 bg-transparent" : "border border-hairline bg-surface shadow-raised", children ? "grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-8" : "flex flex-col", className)}>
      {children ? <div className="min-w-0">{head}</div> : head}
      {children}
    </div>
  );
}

export function SourcesSection() {
  const { ds, ctx, filters, range, now } = useAdminData();
  const floor = useAdminStore((s) => s.settings.cvCoverageFloor);
  const venue = { screens: [], movies: [], channels: [] };
  const [orders, appOrders, walkup, admits, footfall, coverage] = [
    ...useMetrics(["orders"], { filters: venue, noCompare: true, noSpark: true }),
    ...useMetrics(["orders"], { filters: { ...venue, channels: ["app-seat", "app-pickup"] }, noCompare: true, noSpark: true }),
    ...useMetrics(["orders"], { filters: { ...venue, channels: ["walkup"] }, noCompare: true, noSpark: true }),
    ...useMetrics(["admits", "footfall", "cv_coverage"], { filters: venue, noCompare: true, noSpark: true }),
  ];

  const feed = useMemo(() => {
    // Latest app order placed, latest counter handover and shows synced in the range, up to now.
    let lastApp: number | null = null;
    let lastDone: number | null = null;
    const to = Math.min(filters.to, ds.today);
    for (let d = to; d >= Math.max(0, filters.from) && (lastApp == null || lastDone == null); d--) {
      for (let oi = ds.index.ordersByDayStart[d + 1] - 1; oi >= ds.index.ordersByDayStart[d]; oi--) {
        const o = ds.orders[oi];
        if (o.placedAt > now) continue;
        if (lastApp == null && o.channel !== "walkup") lastApp = o.placedAt;
        if (o.doneAt != null && o.doneAt <= now) lastDone = Math.max(lastDone ?? 0, o.doneAt);
        if (lastApp != null && lastDone != null) break;
      }
    }
    let shows = 0;
    for (let d = Math.max(0, filters.from); d <= to; d++) shows += ds.index.showsByDayStart[d + 1] - ds.index.showsByDayStart[d];
    const lowDays = ds.cv.health.filter((h) => h.day >= filters.from && h.day <= to && h.coverage < floor).length;
    return { lastApp, lastDone, shows, lowDays };
  }, [ds, filters.from, filters.to, now, floor]);

  const cams = useMemo(() => {
    const r = streamFor(ds.seed, "settings", "cameras");
    const order = [...SPREAD].sort(() => r.next() - 0.5);
    const base = coverage.value ?? 0.95;
    return CAMERAS.map((name, i) => ({ name, cov: Math.max(0, Math.min(1, base + order[i])) }));
  }, [ds.seed, coverage.value]);

  const boSync = Math.floor(now / 300_000) * 300_000;
  const live = ctx.ds.today >= filters.from && ctx.ds.today <= filters.to;
  const rl = range.label.toLowerCase();

  return (
    <SettingsSection id="sources" title="Data sources" icon={Clapperboard} detail={`Where every figure comes from. Records count ${rl}, venue-wide.`}>
      <div className="grid grid-cols-3 gap-(--adm-gap)">
        <SourceCard
          icon={Smartphone}
          name="Guest app"
          source="APP"
          status={<StatusLabel severity="ok" size="sm">Connected</StatusLabel>}
          sync={`Last order ${ago(now, feed.lastApp)}`}
          rows={[
            { label: "App orders", value: appOrders.display },
            { label: "Share of orders", value: orders.value && appOrders.value != null ? F.pct(appOrders.value / orders.value, 0) : F.DASH },
          ]}
        />
        <SourceCard
          icon={Store}
          name="Counter"
          source="CTR"
          status={<StatusLabel severity="ok" size="sm">Connected</StatusLabel>}
          sync={`Last handover ${ago(now, feed.lastDone)}`}
          rows={[
            { label: "Orders handled", value: orders.display },
            { label: "Walk-up orders", value: walkup.display },
          ]}
        />
        <SourceCard
          icon={Clapperboard}
          name="Box office"
          source="BO"
          status={<StatusLabel severity="ok" size="sm">Connected</StatusLabel>}
          sync={live ? `Synced ${F.clock(boSync)} · every 5 min` : "Synced every 5 min"}
          rows={[
            { label: "Admits", value: admits.display },
            { label: "Shows", value: F.count(feed.shows) },
          ]}
        />
        <SourceCard
          icon={Camera}
          name="Computer vision"
          source="CV"
          preview
          className="col-span-3"
          status={<StatusLabel severity="info" size="sm">Not connected</StatusLabel>}
          sync="Simulated until the camera feed goes live"
          rows={[
            { label: "Footfall (simulated)", value: footfall.display },
            { label: "Coverage", value: coverage.value == null ? F.DASH : F.pct(coverage.value, 1) },
          ]}
        >
          <div className="min-w-0 border-l border-dashed border-fg-3/60 pl-8">
            <p className="mb-2 flex items-baseline justify-between text-overline text-fg-2">
              <span>6 cameras</span>
              <span className="normal-case tracking-normal">Floor {F.pct(floor, 0)}</span>
            </p>
            <MeterList
              direction="up"
              max={1}
              labelWidth="minmax(0,11rem)"
              ariaLabel="Camera coverage, simulated"
              rows={cams.map((c) => ({
                key: c.name,
                name: c.name,
                label: (
                  <span>
                    {c.name}
                    {c.cov < floor && <span className="text-fg-2"> · under floor</span>}
                  </span>
                ),
                value: c.cov,
                limit: floor,
                format: (v: number) => F.pct(v, 1),
                definition: "Share of trading minutes with a healthy feed (simulated)",
              }))}
            />
            <p className="mt-2 text-caption text-fg-2">
              {feed.lowDays ? `${feed.lowDays} day${feed.lowDays === 1 ? "" : "s"} in ${rl} fell under the floor and are left out of CV averages.` : `Every day in ${rl} cleared the ${F.pct(floor, 0)} floor.`}
            </p>
          </div>
        </SourceCard>
      </div>
    </SettingsSection>
  );
}
