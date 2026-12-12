/* /admin/shows: Show Timings (plan §4.10). One trading day at a time: the box-office sync, the
   day's Gantt with interval notches over the counter-load strip on the same time axis, and the
   shows table. Interval edits preview live on the strip and commit as overrides with Undo; they
   move the collision load, alerts and the counter's release time everywhere else. */
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, CircleAlert, Lock, Pencil } from "lucide-react";
import { cn } from "@/lib/cn";
import { getMovie } from "@/data/movies";
import { SCREENS, movieShort, screenName } from "../../data/entities";
import type { ShowOverride } from "../../data/types";
import { Timeline, type TimelineSpan } from "../../charts";
import { slotFor, trackColor } from "../../charts/palette";
import { useAdminData, useMetrics, useStaleClass } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { customRangeToken, useGlobalParams, usePageParam } from "../../state/filters";
import { DataTable, KpiRow, KpiTile, Panel, Popover, Tooltip, type Column } from "../../ui";
import { ShowDrawer } from "../shared/ShowDrawer";
import { CollisionDetail } from "./CollisionDetail";
import { IntervalEditor } from "./IntervalEditor";
import { IntervalLoadPreview } from "./IntervalLoadPreview";
import { LoadStrip } from "./LoadStrip";
import { FilmCell, PointAnchor, ScreenDot, ShowStatusLabel, SourceTag } from "./bits";
import { OfflineBanner, FeedStatus, SyncReview } from "./SyncReview";
import {
  aheadSlots,
  baseLoad,
  dayDomain,
  dayShows,
  expectedOrders,
  loadTakeaway,
  loadWith,
  overRuns,
  peakOf,
  showLabel,
  statusOf,
  timelineTakeaway,
  timesOf,
  type ShowStatus,
  type ShowTimes,
} from "./model";
import { dayFilters, useActualLoad, useShowFigures } from "./useShowFigures";

type Preview = { idx: number; ov: ShowOverride } | null;
const STATUS_ORDER: Record<ShowStatus, number> = {
  interval: 0,
  running: 1,
  doors: 2,
  scheduled: 3,
  ended: 4,
  cancelled: 5,
};
const LANES = SCREENS.map((s) => ({ key: String(s.id), label: s.name }));

/* ---------------- day selection ---------------- */

function useDay(): number {
  const { range, ds } = useAdminData();
  const [, update] = useGlobalParams();
  const single = range.from === range.to;
  useEffect(() => {
    if (!single) update({ r: "today" }, { replace: true });
  }, [single, update]);
  return single ? range.from : ds.today;
}

function dayToken(days: string[], today: number, d: number): string {
  return d === today ? "today" : customRangeToken(days[d], days[d]);
}

function DayHeader({ day }: { day: number }) {
  const { ds } = useAdminData();
  const [, update] = useGlobalParams();
  const go = (d: number) => update({ r: dayToken(ds.days, ds.today, d) });
  const isToday = day === ds.today;
  const step =
    "inline-flex h-9 items-center gap-1 rounded-full px-3 text-label text-fg-2 hover:bg-tonal hover:text-fg disabled:cursor-not-allowed disabled:text-on-disabled disabled:hover:bg-transparent";
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <nav aria-label="Day" className="flex items-center gap-1">
        <button
          type="button"
          className={cn(step, "pl-2")}
          onClick={() => go(day - 1)}
          disabled={day <= 0}
          aria-label={day > 0 ? `Previous day, ${F.dateWithDay(ds.days[day - 1])}` : "No earlier days"}
        >
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
          <span className="tnum">{day > 0 ? F.dateWithDay(ds.days[day - 1]) : ""}</span>
        </button>
        <h2 className="mx-2 flex items-baseline gap-2 text-title-3 text-fg" aria-live="polite">
          <span className="tnum">{F.dateWithDay(ds.days[day])}</span>
          {isToday && <span className="text-label font-semibold text-fg-2">Today</span>}
        </h2>
        <Tooltip content={isToday ? "Tomorrow's schedule isn't in the box-office feed yet" : `Next day, ${F.dateWithDay(ds.days[day + 1])}`}>
          <span>
            <button
              type="button"
              className={cn(step, "pr-2")}
              onClick={() => go(day + 1)}
              disabled={isToday}
              aria-label={isToday ? "Next day: tomorrow's schedule isn't in the box-office feed yet" : `Next day, ${F.dateWithDay(ds.days[day + 1])}`}
            >
              <span className="tnum">{isToday ? "Tomorrow" : day + 1 === ds.today ? "Today" : F.dateWithDay(ds.days[day + 1])}</span>
              <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
            </button>
          </span>
        </Tooltip>
      </nav>
      <FeedStatus day={day} />
    </header>
  );
}

/* ---------------- KPIs ---------------- */

function Tiles({ day, times, slots }: { day: number; times: ShowTimes[]; slots: ReturnType<typeof baseLoad> }) {
  const { ctx, ds, compareLabel } = useAdminData();
  const isToday = day === ds.today;
  const [admits, occ, served, sph, orders] = useMetrics(["admits", "occupancy", "served_in_interval", "sph", "orders"], { filters: dayFilters(day) });
  const [pre] = useMetrics(["sc_interval_preorders"], {
    filters: dayFilters(day),
    noSpark: true,
  });
  const threshold = ctx.settings.alerts.interval_collision.threshold;
  const ahead = aheadSlots(ctx, day, slots);
  const peak = peakOf(ahead);
  const runs = overRuns(ahead, threshold);
  const live = times.filter((t) => !t.sh.cancelled);
  const booked = live.reduce((a, t) => a + t.sh.admits, 0);
  const seats = live.reduce((a, t) => a + t.sh.seats, 0);
  const upcoming = live.filter((t) => t.start > ctx.now).length;
  const period = compareLabel ?? undefined;
  const overrides = live.filter((t) => t.ov?.source === "override").length;
  return (
    <KpiRow label="Day summary">
      <KpiTile
        label={isToday ? "Shows today" : "Shows"}
        value={F.count(live.length)}
        secondary={isToday ? { value: F.count(upcoming), label: "still to start" } : undefined}
        delta={undefined}
        sources={["BO"]}
        status={overrides ? <span className="text-caption font-semibold text-fg-2">{overrides} overridden</span> : undefined}
      />
      {isToday ? (
        <KpiTile
          label="Booked seats"
          value={F.count(booked)}
          secondary={{
            value: F.pct(seats ? booked / seats : 0, 0),
            label: "of seats",
          }}
          sources={["BO"]}
          definition={{
            name: "Booked seats",
            definition: "Tickets sold for today's shows, from the box-office feed. Admits count once a show starts.",
          }}
        />
      ) : (
        <KpiTile label="Admits" value={admits.display} delta={admits.delta} period={period} spark={admits.spark} sources={admits.def.sources} na={admits.na} />
      )}
      {isToday ? (
        <KpiTile
          label="Interval pre-orders so far"
          value={pre.display}
          sources={pre.def.sources}
          definition={{
            name: pre.def.name,
            definition: pre.def.definition,
            formula: pre.def.formula,
          }}
        />
      ) : (
        <KpiTile label="Occupancy" value={occ.display} delta={occ.delta} period={period} spark={occ.spark} sources={occ.def.sources} na={occ.na} />
      )}
      <KpiTile
        label={isToday ? "Peak counter load ahead" : "Peak counter load"}
        value={peak ? F.pct(peak.ratio, 0) : F.DASH}
        secondary={peak ? { value: F.clock(peak.t), label: "" } : undefined}
        estimate
        sources={["BO", "CTR", "CFG"]}
        status={
          runs.length ? (
            <span className="inline-flex items-center gap-1 text-caption font-semibold text-fg">
              <span aria-hidden className="size-2 rounded-full bg-danger" />
              {runs.length === 1 ? "1 collision" : `${runs.length} collisions`}
            </span>
          ) : undefined
        }
        definition={{
          name: "Peak counter load",
          definition: "Expected interval orders per 5 minutes against counter capacity (rostered staff × orders each can hand over). Same table as the Interval collision alert.",
        }}
      />
      <KpiTile
        label="Served in interval"
        value={served.display}
        delta={served.delta}
        period={period}
        spark={served.spark}
        sources={served.def.sources}
        na={served.na ?? (served.value == null ? (isToday ? "No interval has finished yet" : "No interval orders") : undefined)}
      />
      {isToday ? (
        <KpiTile label="Orders so far" value={orders.display} delta={orders.delta} period={period} sources={orders.def.sources} />
      ) : (
        <KpiTile label="Spend per head" value={sph.display} delta={sph.delta} period={period} spark={sph.spark} sources={sph.def.sources} na={sph.na} />
      )}
    </KpiRow>
  );
}

/* ---------------- page ---------------- */

export default function ShowsPage() {
  const { ctx, ds } = useAdminData();
  const day = useDay();
  const isToday = day === ds.today;
  const stale = useStaleClass();
  const [drawerId, setDrawerId] = usePageParam("sh.show", "");
  const drawerIdx = drawerId ? (ds.index.showIdx.get(drawerId) ?? null) : null;
  const openShow = (i: number | null) => setDrawerId(i == null ? null : ds.shows[i].id);

  const [preview, setPreview] = useState<Preview>(null);
  const [edit, setEdit] = useState<{
    idx: number;
    x?: number;
    y?: number;
  } | null>(null);
  const [coll, setColl] = useState<{ k: number; x: number; y: number } | null>(null);
  const [tableView, setTableView] = useState(false);
  const anchorRef = useRef<HTMLElement | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const timelineBox = useRef<HTMLDivElement>(null);

  const threshold = ctx.settings.alerts.interval_collision.threshold;
  const showIdxs = useMemo(() => dayShows(ctx, day), [ctx, day]);
  const times = useMemo(() => showIdxs.map((i) => timesOf(ctx, i)), [ctx, showIdxs]);
  const slots = useMemo(() => baseLoad(ctx, day), [ctx, day]);
  const previewSlots = useMemo(() => (preview ? loadWith(ctx, day, slots, [preview]) : null), [ctx, day, slots, preview]);
  const actual = useActualLoad(day);
  const figs = useShowFigures(day);
  const domain = useMemo(() => dayDomain(ctx, day), [ctx, day]);
  const now = isToday ? ctx.now : null;

  // Close transient UI when the day changes.
  const [seenDay, setSeenDay] = useState(day);
  if (seenDay !== day) {
    setSeenDay(day);
    setPreview(null);
    setEdit(null);
    setColl(null);
  }

  const shownTimes = useMemo(() => times.map((t) => (preview && preview.idx === t.idx ? timesOf(ctx, t.idx, preview.ov) : t)), [times, preview, ctx]);
  const name = (i: number) => showLabel(ds.shows[i], timesOf(ctx, i).start);

  const spans: TimelineSpan[] = shownTimes
    .filter((t) => !t.sh.cancelled)
    .map((t) => {
      const st = statusOf(t, ctx.now, isToday);
      return {
        id: t.sh.id,
        lane: String(t.sh.screen),
        from: t.start,
        to: t.end,
        label: movieShort(t.sh.movieId),
        slot: slotFor("screen", t.sh.screen),
        notch: { from: t.ivStart, to: t.ivEnd },
        lead: { from: t.release, to: t.ivStart },
        faded: isToday && st === "ended",
        edited: t.ov?.source === "override",
        meta: (
          <>
            {F.count(t.sh.admits)} / {F.count(t.sh.seats)} {isToday && t.start > ctx.now ? "booked" : "admits"} · {F.dec1(expectedOrders(ctx, t.idx))} expected orders
            <br />
            {t.locked ? `${t.sh.day < ds.today ? "Played" : "Started"}: interval locked` : "Click for details; click the notch to move the interval"}
          </>
        ),
      };
    });

  const refocusChart = (i: number) =>
    requestAnimationFrame(() => {
      const a = document.activeElement;
      if (a && a !== document.body && !a.closest("[data-adm-floating]")) return;
      timelineBox.current?.querySelectorAll<SVGSVGElement>("svg[role=img]")[i]?.focus({ preventScroll: true });
    });

  const openEditAt = (idx: number, el: HTMLElement | null, pt?: { x: number; y: number }) => {
    setColl(null);
    anchorRef.current = el;
    setEdit({ idx, x: pt?.x, y: pt?.y });
  };

  const onNotch = (s: TimelineSpan) => {
    const idx = ds.index.showIdx.get(s.id);
    if (idx == null) return;
    const box = timelineBox.current?.getBoundingClientRect();
    const pt = pointer.current ?? (box ? { x: box.left + box.width / 2, y: box.top + 40 } : { x: 400, y: 300 });
    pointer.current = null;
    openEditAt(idx, null, pt);
  };

  const timelineTake = timelineTakeaway(ctx, day, times);
  const actualPeak = (() => {
    let best: { t: number; v: number } | null = null;
    actual.forEach((v, k) => {
      if (v != null && v > 0 && (!best || v > best.v)) best = { t: slots[k].t, v };
    });
    return best as { t: number; v: number } | null;
  })();
  const loadTake = loadTakeaway(ctx, day, slots, threshold, actualPeak);

  /* ---------------- table ---------------- */

  const rows = times;
  const pastDay = !isToday;
  const columns: Column<ShowTimes>[] = [
    {
      key: "time",
      header: "Time",
      sticky: true,
      width: "6.5rem",
      truncate: false,
      value: (t) => t.start,
      csv: (t) => F.clock(t.start),
      render: (t) => (
        <span className="block leading-tight">
          <span className="block font-semibold text-fg tnum">{F.clock(t.start)}</span>
          {t.shiftMin !== 0 && <span className="block text-caption text-fg-2 tnum">was {F.clock(t.bo.start)}</span>}
        </span>
      ),
    },
    {
      key: "screen",
      header: "Screen",
      width: "6.75rem",
      truncate: false,
      value: (t) => t.sh.screen,
      csv: (t) => screenName(t.sh.screen),
      render: (t) => (
        <span className="inline-flex items-center gap-2 text-fg">
          <ScreenDot screen={t.sh.screen} />
          {screenName(t.sh.screen)}
        </span>
      ),
    },
    {
      key: "film",
      header: "Film · cert",
      headerTitle: "Film and its CBFC certificate",
      width: "12rem",
      value: (t) => (t.sh.movieId ? (getMovie(t.sh.movieId)?.title ?? "") : "Earlier titles"),
      csv: (t) => {
        const mv = t.sh.movieId ? getMovie(t.sh.movieId) : undefined;
        return mv ? `${mv.title} (${mv.certificate})` : "Earlier titles";
      },
      render: (t) => {
        const mv = t.sh.movieId ? getMovie(t.sh.movieId) : undefined;
        return <FilmCell movieId={t.sh.movieId} screen={t.sh.screen} sub={mv ? `${mv.certificate} · ${F.minutesLabel(mv.runtimeMin)}` : undefined} />;
      },
    },
    {
      key: "admits",
      header: isToday ? "Booked" : "Admits",
      headerTitle: isToday ? "Tickets sold (box office) against seats; the meter is occupancy" : "Admits against seats; the meter is occupancy",
      align: "right",
      width: "7rem",
      value: (t) => (t.sh.seats ? t.sh.admits / t.sh.seats : 0),
      csv: (t) => t.sh.admits,
      total: (rs) => {
        const a = rs.filter((t) => !t.sh.cancelled);
        return <span className="whitespace-nowrap">{`${F.count(a.reduce((x, t) => x + t.sh.admits, 0))} / ${F.count(a.reduce((x, t) => x + t.sh.seats, 0))}`}</span>;
      },
      render: (t) => {
        const occ = t.sh.seats ? t.sh.admits / t.sh.seats : 0;
        return (
          <span className="inline-flex flex-col items-end gap-1" title={`${F.pct(occ, 0)} occupancy`}>
            <span className="tnum text-fg">
              {F.count(t.sh.admits)} <span className="text-fg-2">/ {F.count(t.sh.seats)}</span>
            </span>
            <span aria-hidden className="relative h-1 w-20 rounded-full" style={{ background: trackColor("var(--viz-1)") }}>
              <span
                className="absolute inset-y-0 left-0 rounded-full"
                style={{
                  width: `${Math.min(100, occ * 100)}%`,
                  background: "var(--viz-1)",
                }}
              />
            </span>
            <span className="sr-only">{F.pct(occ, 0)} occupancy</span>
          </span>
        );
      },
    },
    {
      key: "interval",
      header: "Interval",
      headerTitle: "Click to move or resize the interval (shows that haven't started)",
      width: "9.5rem",
      truncate: false,
      value: (t) => t.ivStart,
      csv: (t) => `${F.clock(t.ivStart)} – ${F.clock(t.ivEnd)}`,
      render: (t) =>
        t.sh.cancelled ? (
          <span className="text-fg-3">{F.DASH}</span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openEditAt(t.idx, e.currentTarget);
            }}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label={`Interval ${F.clock(t.ivStart)} to ${F.clock(t.ivEnd)}${t.ov?.source === "override" ? ", local override" : ""}. ${t.locked ? "Locked." : "Edit."}`}
            className="group/iv -ml-2 inline-flex h-8 items-center whitespace-nowrap gap-1.5 rounded-xs px-2 text-fg hover:bg-tonal-strong focus-visible:outline-2 focus-visible:outline-focus"
          >
            <span className="tnum">
              {F.clock(t.ivStart)} <span className="text-fg-2">· {t.lenMin}m</span>
            </span>
            {t.ov?.source === "override" && <span aria-hidden className="size-1.5 rounded-full bg-mark" />}
            {t.locked ? (
              <Lock size={16} strokeWidth={1.75} aria-hidden className="text-fg-3" />
            ) : (
              <Pencil size={16} strokeWidth={1.75} aria-hidden className="text-fg-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible/iv:opacity-100" />
            )}
          </button>
        ),
    },
    {
      key: "pre",
      header: "Pre-orders",
      truncate: false,
      defaultHidden: pastDay,
      headerTitle: isToday ? "Interval orders scheduled in advance in the app, so far today" : "Interval orders scheduled in advance in the app",
      numeric: true,
      width: "6rem",
      value: (t) => figs.get(t.idx)?.preorders ?? 0,
      format: (v) => F.count(Number(v)),
      total: (rs) => F.count(rs.reduce((a, t) => a + (figs.get(t.idx)?.preorders ?? 0), 0)),
    },
    {
      key: "expected",
      header: "Expected",
      headerTitle: "Expected concession orders (estimate): admits × the trailing 28-day strike rate ÷ covers per order",
      numeric: true,
      width: "6rem",
      value: (t) => expectedOrders(ctx, t.idx),
      format: (v) => F.dec1(Number(v)),
      total: (rs) => F.dec1(rs.reduce((a, t) => a + expectedOrders(ctx, t.idx), 0)),
    },
    ...(pastDay
      ? ([
          {
            key: "orders",
            header: "Orders",
            numeric: true,
            width: "5.5rem",
            value: (t) => figs.get(t.idx)?.orders ?? null,
            format: (v) => F.count(Number(v)),
            total: (rs) => F.count(rs.reduce((a, t) => a + (figs.get(t.idx)?.orders ?? 0), 0)),
          },
          {
            key: "sph",
            header: "SPH",
            unit: "₹",
            headerTitle: "Spend per head: concession net sales per admit",
            numeric: true,
            width: "5.5rem",
            value: (t) => figs.get(t.idx)?.sph ?? null,
            format: (v) => F.inr(Number(v)),
          },
          {
            key: "served",
            header: "Served",
            headerTitle: "Served in interval: interval-window orders handed over before the interval ended",
            numeric: true,
            width: "5.5rem",
            value: (t) => figs.get(t.idx)?.served ?? null,
            format: (v) => F.pct(Number(v), 0),
            render: (t) => {
              const v = figs.get(t.idx)?.served;
              if (v == null) return <span className="text-fg-3">{F.DASH}</span>;
              const low = v < ctx.settings.targets.servedInInterval;
              return (
                <span className="inline-flex items-center justify-end gap-1 tnum text-fg">
                  {low && <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="text-warning" />}
                  {F.pct(v, 0)}
                  {low && <span className="sr-only">, below target</span>}
                </span>
              );
            },
          },
        ] as Column<ShowTimes>[])
      : []),
    ...(isToday
      ? ([
          {
            key: "status",
            header: "Status",
            width: "8rem",
            truncate: false,
            value: (t) => STATUS_ORDER[statusOf(t, ctx.now, isToday)],
            csv: (t) => statusOf(t, ctx.now, isToday),
            render: (t) => <ShowStatusLabel status={statusOf(t, ctx.now, isToday)} />,
          },
          {
            key: "source",
            header: "Source",
            width: "6.75rem",
            truncate: false,
            value: (t) => (t.ov?.source === "override" ? "Override" : "Box office"),
            render: (t) => <SourceTag ov={t.ov} />,
          },
        ] as Column<ShowTimes>[])
      : []),
  ];

  const editTimes = edit ? timesOf(ctx, edit.idx) : null;

  return (
    <div className={cn("space-y-(--adm-gap)", stale)}>
      <DayHeader day={day} />
      <OfflineBanner day={day} />
      <Tiles day={day} times={times} slots={slots} />
      {isToday && <SyncReview day={day} threshold={threshold} onPreview={setPreview} />}

      <Panel
        id="shows-timeline"
        title="Day timeline"
        takeaway={timelineTake}
        sources={["BO", "CTR", "CFG"]}
        tableView={tableView}
        onTableViewChange={setTableView}
        csv={() => ({
          filename: `show-timings-load-${ds.days[day]}`,
          rows: [
            ["Slot", "Expected orders", "Actual orders", "Capacity", "Load", "Shows in interval window"],
            ...slots.map((s, k) => [F.clock24(s.t), Number(s.expected.toFixed(2)), actual[k], Number(s.capacity.toFixed(2)), Number(s.ratio.toFixed(3)), s.shows.map(name).join(" · ")]),
          ],
        })}
        footnote={
          <>
            Gold notch: the interval (click to move it). Faint band: the {10}
            -minute pre-order release before it. Load strip: {loadTake.charAt(0).toLowerCase() + loadTake.slice(1)}. Expected load is an estimate from booked seats and the trailing 28-day strike rate.
          </>
        }
      >
        {({ tableView: tv }) => (
          <div
            ref={timelineBox}
            onPointerDownCapture={(e) => {
              pointer.current = { x: e.clientX, y: e.clientY };
            }}
          >
            <Timeline
              lanes={LANES}
              spans={spans}
              domain={domain}
              now={now}
              tableView={tv}
              selectedId={preview ? ds.shows[preview.idx].id : drawerIdx != null ? ds.shows[drawerIdx].id : null}
              onSpan={(s) => {
                const i = ds.index.showIdx.get(s.id);
                if (i != null) openShow(i);
              }}
              onNotch={onNotch}
              ariaLabel={`Day timeline for ${F.dateWithDay(ds.days[day])}: ${spans.length} shows on ${SCREENS.length} screens. Arrow keys move between shows, I selects the interval, Enter opens it.`}
            />
            <div className={cn(tv ? "mt-4" : "mt-3")}>
              {tv && <p className="mb-2 text-label font-semibold text-fg">Counter load per 5 minutes</p>}
              <LoadStrip
                slots={slots}
                preview={previewSlots}
                actual={actual.some((v) => v != null && v > 0) ? actual : null}
                domain={domain}
                laneLabels={LANES.map((l) => l.label)}
                now={now}
                threshold={threshold}
                showName={name}
                tableView={tv}
                activeK={coll?.k ?? null}
                onSlot={(k, a) => {
                  if (!slots[k] || (slots[k].expected <= 0 && !slots[k].shows.length)) return;
                  setEdit(null);
                  setColl({ k, ...a });
                }}
              />
            </div>
          </div>
        )}
      </Panel>

      <Panel title={isToday ? "Tonight's shows" : "Shows"} takeaway={tableTakeaway(ctx, times, figs, isToday)} sources={pastDay ? ["BO", "APP", "CTR"] : ["BO", "APP"]} flush tableToggle={false}>
        <DataTable<ShowTimes>
          key={pastDay ? "past" : "today"}
          label={`Shows on ${F.dateWithDay(ds.days[day])}`}
          rows={rows}
          columns={columns}
          rowKey={(t) => t.sh.id}
          itemLabel={["show", "shows"]}
          csvFilename={`shows-${ds.days[day]}`}
          onRowClick={(t) => openShow(t.idx)}
          activeKey={drawerIdx != null ? ds.shows[drawerIdx].id : null}
          rowDimmed={(t) => t.sh.cancelled}
          totalRow
          defaultSort={{ key: "time", dir: "asc" }}
          empty={{
            title: "No shows on this day",
            body: "The box office sent no schedule for this date.",
          }}
        />
      </Panel>

      {edit && edit.x != null && <PointAnchor ref={(el) => void (anchorRef.current = el)} x={edit.x} y={edit.y!} />}
      <Popover
        open={!!edit}
        onOpenChange={(o) => {
          if (o) return;
          // Opened from a notch: the point anchor goes away, so hand focus back to the timeline.
          if (edit?.x != null) refocusChart(0);
          setEdit(null);
        }}
        anchorRef={anchorRef}
        placement="bottom-start"
        label={editTimes ? `Edit interval: ${showLabel(editTimes.sh, editTimes.start)}` : "Edit interval"}
        initialFocus={(root) => root.querySelector<HTMLElement>('[role="spinbutton"]') ?? root}
        className="w-[26rem]"
      >
        {({ close }) =>
          edit && editTimes ? (
            <div className="p-4">
              <p className="mb-3 flex items-center gap-2 text-label">
                <ScreenDot screen={editTimes.sh.screen} />
                <span className="font-semibold text-fg">{showLabel(editTimes.sh, editTimes.start)}</span>
                <span className="text-fg-2">· {screenName(editTimes.sh.screen)}</span>
              </p>
              <IntervalEditor
                key={edit.idx}
                idx={edit.idx}
                cancel
                onPreview={(ov) => setPreview(ov ? { idx: edit.idx, ov } : null)}
                onDone={() => {
                  setPreview(null);
                  close();
                }}
                extra={<IntervalLoadPreview idx={edit.idx} preview={preview && preview.idx === edit.idx ? preview.ov : null} height={130} heading={false} />}
              />
            </div>
          ) : null
        }
      </Popover>

      {coll && <PointAnchor ref={(el) => void (anchorRef.current = el)} x={coll.x} y={coll.y} />}
      <Popover
        open={!!coll}
        onOpenChange={(o) => {
          if (o) return;
          refocusChart(1);
          setColl(null);
        }}
        anchorRef={anchorRef}
        placement="top-start"
        label="Interval load detail"
      >
        {({ close }) =>
          coll ? (
            <CollisionDetail
              day={day}
              slots={slots}
              k={coll.k}
              threshold={threshold}
              onOpenShow={(i) => {
                close();
                openShow(i);
              }}
              onDone={close}
            />
          ) : null
        }
      </Popover>

      <ShowDrawer showIdx={drawerIdx} onClose={() => openShow(null)} />
    </div>
  );
}

function tableTakeaway(ctx: ReturnType<typeof useAdminData>["ctx"], times: ShowTimes[], figs: ReturnType<typeof useShowFigures>, isToday: boolean): string {
  const live = times.filter((t) => !t.sh.cancelled);
  if (!live.length) return "No shows scheduled";
  const overrides = live.filter((t) => t.ov?.source === "override").length;
  const ovText = overrides ? `; ${overrides} ${overrides === 1 ? "interval runs" : "intervals run"} on a local override` : "";
  if (isToday) {
    const next = live.filter((t) => t.start > ctx.now).sort((a, b) => a.start - b.start);
    const pre = live.reduce((a, t) => a + (figs.get(t.idx)?.preorders ?? 0), 0);
    if (!next.length) return `Every show has started; ${F.count(pre)} interval pre-orders placed today${ovText}`;
    const full = [...next].sort((a, b) => b.sh.admits / b.sh.seats - a.sh.admits / a.sh.seats)[0];
    return `${next.length} still to start; fullest is ${showLabel(full.sh, full.start)} at ${F.pct(full.sh.admits / full.sh.seats, 0)} booked${ovText}`;
  }
  const withSph = live.filter((t) => figs.get(t.idx)?.sph != null);
  if (!withSph.length) return `${live.length} shows played`;
  const best = [...withSph].sort((a, b) => figs.get(b.idx)!.sph! - figs.get(a.idx)!.sph!)[0];
  const low = live.filter((t) => (figs.get(t.idx)?.served ?? 1) < ctx.settings.targets.servedInInterval);
  return `${showLabel(best.sh, best.start)} led on spend per head at ${F.inr(figs.get(best.idx)!.sph!)}; ${low.length ? `${low.length} ${low.length === 1 ? "interval" : "intervals"} missed the ${F.pct(ctx.settings.targets.servedInInterval, 0)} served target` : `every interval met the ${F.pct(ctx.settings.targets.servedInInterval, 0)} served target`}`;
}
