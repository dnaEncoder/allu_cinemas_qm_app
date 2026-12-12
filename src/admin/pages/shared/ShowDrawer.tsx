/* Show drawer (plan §4.10): film, screen and times, admits and occupancy, pre-orders and orders,
   and the interval override with a collision preview: a zoomed load strip around the interval
   that redraws as the editor steps. Opened from a timeline span or a shows-table row. */
import { useState } from "react";
import { MIN_MS } from "../../data/calendar";
import { getMovie } from "@/data/movies";
import { movieTitle, screenName } from "../../data/entities";
import type { ShowOverride } from "../../data/types";
import { useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { Badge, Drawer } from "../../ui";
import { FormSection } from "../menu/common";
import { IntervalEditor } from "../shows/IntervalEditor";
import { IntervalLoadPreview } from "../shows/IntervalLoadPreview";
import { Poster, ShowStatusLabel, SourceTag } from "../shows/bits";
import { expectedOrders, intervalWindow, statusOf, timesOf, type ShowTimes } from "../shows/model";
import { useShowFigures } from "../shows/useShowFigures";
import { cn } from "@/lib/cn";

export interface ShowDrawerProps {
  /** Show index in the dataset (ds.shows); null = closed. */
  showIdx: number | null;
  onClose: () => void;
}

function Figure({ label, value, sub, estimate }: { label: string; value: string; sub?: string; estimate?: boolean }) {
  return (
    <div className="min-w-0 rounded-xs border border-hairline px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-caption text-fg-2">
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-0.5 adm-figure-sm text-fg">{value}</p>
      {(sub || estimate) && (
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-caption text-fg-2 tnum">
          {estimate && (
            <Badge tone="outline" dashed className="h-4 px-1.5" title="Admits × the trailing 28-day strike rate ÷ covers per order">
              Estimate
            </Badge>
          )}
          {sub && <span className="truncate">{sub}</span>}
        </p>
      )}
    </div>
  );
}

function TimeRow({ label, value, bo, note }: { label: string; value: number; bo?: number; note?: string }) {
  const moved = bo != null && bo !== value;
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 text-label">
      <dt className="text-fg-2">{label}</dt>
      <dd className="flex items-baseline gap-2 tnum">
        {moved && (
          <span className="text-fg-3 line-through" aria-label={`box office ${F.clock(bo!)}`}>
            {F.clock(bo!)}
          </span>
        )}
        <span className={cn("text-fg", moved && "font-semibold")}>{F.clock(value)}</span>
        {note && <span className="text-caption text-fg-2">{note}</span>}
      </dd>
    </div>
  );
}

function Body({ idx }: { idx: number }) {
  const { ctx, ds } = useAdminData();
  const t: ShowTimes = timesOf(ctx, idx);
  const sh = t.sh;
  const day = sh.day;
  const isToday = day === ds.today;
  const figs = useShowFigures(day).get(idx);
  const [preview, setPreview] = useState<ShowOverride | null>(null);
  const { peak } = intervalWindow(ctx, idx, preview);
  const status = statusOf(t, ctx.now, isToday);
  const exp = expectedOrders(ctx, idx);
  const occ = sh.seats ? sh.admits / sh.seats : null;
  const ended = status === "ended";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-2">
        <Figure
          label={isToday && !ended && status !== "running" && status !== "interval" ? "Booked" : "Admits"}
          value={`${F.count(sh.admits)} / ${F.count(sh.seats)}`}
          sub={occ != null ? `${F.pct(occ, 0)} occupancy` : undefined}
        />
        {ended ? (
          <>
            <Figure label="Orders" value={figs?.orders != null ? F.count(figs.orders) : F.DASH} sub={`expected ${F.dec1(exp)}`} />
            <Figure label="Spend per head" value={figs?.sph != null ? F.inr(figs.sph) : F.DASH} sub={figs?.net != null ? `${F.inrCompact(figs.net)} net` : undefined} />
            <Figure label="Served in interval" value={figs?.served != null ? F.pct(figs.served, 1) : F.DASH} sub={`target ${F.pct(ctx.settings.targets.servedInInterval, 0)}`} />
            <Figure label="Interval pre-orders" value={figs?.preorders != null ? F.count(figs.preorders) : "0"} />
            <Figure label="Peak load at its interval" value={peak ? F.pct(peak.ratio, 0) : F.DASH} sub="of counter capacity" />
          </>
        ) : (
          <>
            <Figure label={isToday ? "Pre-orders so far" : "Interval pre-orders"} value={F.count(figs?.preorders ?? 0)} sub={`release ${F.clock(t.release)}`} />
            <Figure label="Expected orders" value={F.dec1(exp)} estimate sub={figs?.orders ? `${F.count(figs.orders)} placed` : "none yet"} />
          </>
        )}
      </div>

      <FormSection title="Timings" aside={<SourceTag ov={t.ov} />}>
        <dl className="divide-y divide-hairline">
          <TimeRow label="Doors open" value={t.doors} bo={t.bo.start - 30 * MIN_MS} />
          <TimeRow label="Starts" value={t.start} bo={t.bo.start} />
          <TimeRow label="Pre-orders release" value={t.release} bo={t.bo.ivStart - 10 * MIN_MS} />
          <TimeRow label="Interval" value={t.ivStart} bo={t.bo.ivStart} note={`${t.lenMin} min`} />
          <TimeRow label="Ends" value={t.end} bo={t.bo.end} />
        </dl>
      </FormSection>

      <FormSection title="Interval override" detail={t.locked ? undefined : "Step the start or change the length; the load around it redraws before you apply."}>
        <IntervalEditor idx={idx} onPreview={setPreview} extra={<IntervalLoadPreview idx={idx} preview={preview} />} />
        {t.locked && !sh.cancelled && <IntervalLoadPreview idx={idx} preview={null} />}
      </FormSection>
    </div>
  );
}

export function ShowDrawer({ showIdx, onClose }: ShowDrawerProps) {
  const { ds, ctx } = useAdminData();
  const sh = showIdx != null ? ds.shows[showIdx] : undefined;
  const t = showIdx != null ? timesOf(ctx, showIdx) : null;
  const mv = sh?.movieId ? getMovie(sh.movieId) : undefined;
  return (
    <Drawer
      open={showIdx != null}
      onClose={onClose}
      label={sh && t ? `${movieTitle(sh.movieId)} ${F.clock(t.start)}` : "Show"}
      title={sh && t ? `${movieTitle(sh.movieId)} · ${F.clock(t.start)}` : "Show"}
      subtitle={
        sh && t ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              {screenName(sh.screen)} · {F.dateWithDay(ds.days[sh.day])}
              {mv ? ` · ${mv.certificate} · ${F.minutesLabel(mv.runtimeMin)}` : ""}
            </span>
            <ShowStatusLabel status={statusOf(t, ctx.now, sh.day === ds.today)} />
          </span>
        ) : undefined
      }
      leading={sh ? <Poster movieId={sh.movieId} screen={sh.screen} /> : undefined}
      width={560}
    >
      {showIdx != null && <Body key={showIdx} idx={showIdx} />}
    </Drawer>
  );
}
export default ShowDrawer;
