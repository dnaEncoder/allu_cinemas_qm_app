/* Footfall evidence panels: the concession funnel, where people go (flow), the queue through the day
   (two stacked panels on one time axis, never a dual axis), app vs queue and dwell vs spend. */
import { useMemo, useState } from "react";
import { FlowDiagram, Funnel, LineChart, Scatter, SmallMultiples, leastSquares } from "../../charts";
import type { FunnelStage, ScatterPoint } from "../../charts";
import { Legend } from "../../charts";
import { Panel } from "../../ui";
import { useAdminData, useFilters, useMetrics, usePoints } from "../../metrics/hooks";
import { useGlobalSearch } from "../../state/filters";
import { alignedScales, showLabel } from "./align";
import * as F from "../../metrics/format";
import { correlationTakeaway } from "../../charts/takeaways";
import { flowTotals, mergeWindows, queueProfile, type QueueProfile } from "./floorData";
import { exploreHref } from "../explore/url";

/* ======================================================================= */
/* Concession funnel                                                       */
/* ======================================================================= */

export function ConcessionFunnelPanel() {
  const { compareLabel } = useFilters();
  const gs = useGlobalSearch();
  const [passed, approached, joined, reached, purchased, abandoned, pickups, approachRate, joinRate] = useMetrics([
    "walk_past",
    "cv_approached",
    "cv_joined",
    "cv_reached",
    "cv_purchased",
    "cv_abandoned",
    "pickups_collected",
    "approach_rate",
    "join_rate",
  ]);
  const stages: FunnelStage[] = [
    { key: "passed", label: "Passed the frontage", value: passed.value ?? 0, compare: passed.compare, source: ["CV"] },
    { key: "approached", label: "Approached", value: approached.value ?? 0, compare: approached.compare, source: ["CV"] },
    { key: "joined", label: "Joined the queue", value: joined.value ?? 0, compare: joined.compare, source: ["CV"] },
    { key: "reached", label: "Reached the counter", value: reached.value ?? 0, compare: reached.compare, source: ["CV"] },
    { key: "purchased", label: "Bought (walk-up)", value: purchased.value ?? 0, compare: purchased.compare, source: ["CV", "CTR"] },
  ];
  const empty = !passed.value;
  const takeaway = empty
    ? "No shows in this slice"
    : `${F.pct(approachRate.value ?? 0, 0)} of passers slow down and ${F.pct(joinRate.value ?? 0, 0)} join the queue; ${F.count(abandoned.value ?? 0)} parties walked out of the line before the counter`;

  return (
    <Panel
      span={6}
      title="Concession funnel"
      takeaway={takeaway}
      sources={["CV", "CTR", "APP"]}
      preview
      empty={empty}
      legend={
        passed.compare != null ? (
          <Legend
            items={[
              { key: "cur", label: "This period", color: "var(--viz-ord-3)", kind: "rect" },
              { key: "cmp", label: compareLabel ?? "Compare", color: "var(--viz-ghost)", kind: "ghost" },
            ]}
          />
        ) : undefined
      }
      footnote="Counts are parties, not people. App pickups never queue, so they branch off before the line."
      csv={() => ({ filename: "concession-funnel", rows: [["Stage", "Parties", "Compare"], ...stages.map((s) => [s.label, s.value, s.compare ?? ""]), ["Skipped the queue: app pickup", pickups.value ?? 0, pickups.compare ?? ""]] })}
      exploreHref={exploreHref({ mode: "rel", y: "capture_rate", x: "queue_peak_per_100", by: "interval", opts: ["trend"] }, gs)}
    >
      {({ tableView }) => (
        <Funnel
          tableView={tableView}
          stages={stages}
          branch={pickups.value ? { afterKey: "approached", label: "Skipped the queue: app pickup", value: pickups.value } : undefined}
          dropEmphasis
          compareLabel={compareLabel ?? "Compare"}
          valueFormat={(v) => F.count(v)}
          ariaLabel="Concession funnel, parties"
        />
      )}
    </Panel>
  );
}

/* ======================================================================= */
/* Where people go                                                         */
/* ======================================================================= */

const FLOW_COLUMNS = [
  [{ key: "ticket_check", label: "Ticket check" }],
  [
    { key: "concession_queue", label: "Concession" },
    { key: "lounge", label: "Lounge" },
    { key: "washrooms", label: "Washrooms" },
    { key: "lobby", label: "Straight to screen" },
  ],
  [
    { key: "screen", label: "Screen corridor" },
    { key: "exit", label: "Left the building" },
  ],
];

export function FlowPanel() {
  const { ctx, filters } = useAdminData();
  const links = useMemo(() => flowTotals(ctx, filters.from, filters.to), [ctx, filters.from, filters.to]);
  const total = links.filter((l) => l.from === "ticket_check").reduce((a, b) => a + b.value, 0);
  const share = (k: string) => (total ? (links.find((l) => l.from === "ticket_check" && l.to === k)?.value ?? 0) / total : 0);
  const exits = links.filter((l) => l.to === "exit").reduce((a, b) => a + b.value, 0);
  const takeaway = total
    ? `${F.pct(share("lobby"), 0)} walk straight to their screen; ${F.pct(share("concession_queue"), 0)} stop at the concession, ${F.pct(share("lounge"), 0)} at the lounge. ${F.count(exits)} people left before their show.`
    : "No camera readings in this range";
  return (
    <Panel
      span={6}
      title="Where people go"
      takeaway={takeaway}
      sources={["CV"]}
      preview
      empty={!total ? { title: "No camera readings", body: "Every day in this range is under the camera-coverage floor." } : undefined}
      footnote="After ticket check, first stop only. Hover a ribbon or a stop to isolate its paths; the table view is the transition matrix."
      csv={() => ({ filename: "lobby-flows", rows: [["From", "To", "People"], ...links.map((l) => [l.from, l.to, l.value])] })}
    >
      {({ tableView }) => <FlowDiagram tableView={tableView} columns={FLOW_COLUMNS} links={links} height={296} noun="people" format={(v) => F.countCompact(v)} ariaLabel="Where people go after ticket check" />}
    </Panel>
  );
}

/* ======================================================================= */
/* Queue through the day                                                   */
/* ======================================================================= */

export function QueueDayPanel({ windows, scheduleLabel, excludedNote, onPickMinute }: { windows: { from: number; to: number }[]; scheduleLabel: string; excludedNote: string | null; onPickMinute?: (min: number) => void }) {
  const { ctx, filters } = useAdminData();
  const qp: QueueProfile = useMemo(() => queueProfile(ctx, filters.from, filters.to), [ctx, filters.from, filters.to]);
  // x in hours of the trading day (10 → 26), so midnight reads as a time, not a date.
  const T = (min: number) => min / 60;
  const shade = useMemo(() => mergeWindows(windows).map((w) => ({ from: T(w.from), to: T(w.to) })), [windows]);
  const queue = qp.t.map((t, i) => ({ t: T(t), v: qp.mean[i] }));
  const band = qp.t.map((t, i) => ({ t: T(t), lo: qp.p10[i], hi: qp.p90[i] }));
  const abandon = qp.t.map((t, i) => ({ t: T(t), v: qp.abandonRate[i] }));
  const peakI = qp.mean.reduce<number>((best, v, i) => ((v ?? -1) > (qp.mean[best] ?? -1) ? i : best), 0);
  const worstI = qp.abandonRate.reduce<number>((best, v, i) => ((v ?? -1) > (qp.abandonRate[best] ?? -1) ? i : best), 0);
  const hasData = qp.mean.some((v) => v != null);
  // Share of queue-minutes inside interval windows.
  let inWin = 0;
  let all = 0;
  qp.t.forEach((t, i) => {
    const v = qp.mean[i] ?? 0;
    all += v;
    if (windows.some((w) => t + qp.len / 2 >= w.from && t + qp.len / 2 < w.to)) inWin += v;
  });
  const takeaway = hasData
    ? `The line peaks at ${F.dec1(qp.mean[peakI] ?? 0)} people around ${F.minuteOfDay(qp.t[peakI])} on an average day; ${F.pct(all ? inWin / all : 0, 0)} of all queueing happens inside interval windows${qp.abandonRate[worstI] != null ? `, and walk-outs peak at ${F.pct(qp.abandonRate[worstI]!, 0)}` : ""}`
    : "No camera readings in this range";
  const tf = (h: number) => F.minuteOfDay(Math.round(h * 60));
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [qs, as] = alignedScales([
    { values: [...qp.mean, ...qp.p90], zero: true, format: (v) => F.count(v) },
    { values: qp.abandonRate, zero: true, format: (v) => String(Math.round(v * 100)) },
  ]);

  return (
    <Panel
      span={7}
      title="Queue through the day"
      takeaway={takeaway}
      sources={["CV"]}
      preview
      empty={!hasData}
      legend={
        hasData ? (
          <Legend
            items={[
              { key: "q", label: "Mean queue, people", color: "var(--viz-1)", kind: "line" },
              { key: "band", label: "Typical spread across days (10th–90th percentile)", color: "color-mix(in oklab, var(--viz-1) 22%, transparent)", kind: "rect" },
              { key: "win", label: `Interval windows (${scheduleLabel})`, color: "color-mix(in oklab, var(--fg) 10%, transparent)", kind: "rect" },
            ]}
          />
        ) : undefined
      }
      footnote={`${qp.len}-minute buckets, average of ${qp.days.length} day${qp.days.length === 1 ? "" : "s"}. Two panels share the time axis instead of a second y axis.${excludedNote ? ` ${excludedNote}` : ""}`}
      csv={() => ({ filename: "queue-through-the-day", rows: [["Time", "Mean queue", "p10", "p90", "Peak", "Joined", "Left the queue", "Abandonment"], ...qp.t.map((t, i) => [F.minuteOfDay(t), round(qp.mean[i], 2), round(qp.p10[i], 2), round(qp.p90[i], 2), qp.peak[i] ?? "", qp.joined[i], qp.abandoned[i], round(qp.abandonRate[i], 3)])] })}
    >
      {({ tableView }) =>
        tableView ? (
          <LineChart
            tableView
            height={200}
            x="linear"
            xFormat={tf}
            series={[
              { key: "q", label: "Mean queue", points: queue },
              { key: "a", label: "Abandonment", points: abandon },
            ]}
            yFormat={(v) => (v <= 1 ? F.pct(v, 0) : F.dec1(v))}
          />
        ) : (
          <div
            onClick={() => {
              if (hoverT != null && onPickMinute) onPickMinute(hoverT * 60);
            }}
            className={onPickMinute ? "cursor-pointer" : undefined}
          >
            <SmallMultiples
              columns={1}
              panelHeight={0}
              panels={[
                {
                  key: "q",
                  title: "People in the queue",
                  render: () => (
                    <LineChart
                      height={176}
                      x="linear"
                      xFormat={tf}
                      series={[{ key: "q", label: "Mean queue", points: queue }]}
                      band={band}
                      bandLabel="10th–90th percentile of days"
                      shade={shade}
                      area
                      yDomain={qs.domain}
                      yFormat={(v) => F.dec1(v)}
                      yTickFormat={qs.tickFormat}
                      hideXLabels
                      legend={false}
                      hoverT={hoverT}
                      onHoverT={setHoverT}
                      ariaLabel="Mean concession queue through an average day"
                    />
                  ),
                },
                {
                  key: "a",
                  title: "Left the queue before the counter, % of people who joined",
                  render: () => (
                    <LineChart
                      height={112}
                      x="linear"
                      xFormat={tf}
                      series={[{ key: "a", label: "Abandonment", points: abandon, color: "var(--viz-2)" }]}
                      shade={shade}
                      yDomain={as.domain}
                      yFormat={(v) => F.pct(v, 1)}
                      yTickFormat={as.tickFormat}
                      legend={false}
                      hoverT={hoverT}
                      onHoverT={setHoverT}
                      ariaLabel="Queue abandonment rate through an average day"
                    />
                  ),
                },
              ]}
            />
          </div>
        )
      }
    </Panel>
  );
}

function round(v: number | null | undefined, dp: number): number | string {
  if (v == null) return "";
  const k = 10 ** dp;
  return Math.round(v * k) / k;
}

/* ======================================================================= */
/* App vs queue                                                            */
/* ======================================================================= */

export function AppVsQueuePanel({ onOpenInterval }: { onOpenInterval: (showIdx: number) => void }) {
  const { ds } = useAdminData();
  const gs = useGlobalSearch();
  const raw = usePoints("preorder_share", "queue_peak_per_100", "interval", { noCompare: true });
  const pts = useMemo(() => raw.map((p) => ({ ...p, label: `Interval: ${showLabel(ds, Number(p.id))}` })), [raw, ds]);
  const fit = useMemo(() => leastSquares(pts.map((p) => p.x), pts.map((p) => p.y)), [pts]);
  const meanPre = pts.length ? pts.reduce((a, b) => a + b.x, 0) / pts.length : 0;
  // Queue deflection (plan §3.11): the fitted queue at 0% pre-orders is the "no app" expectation.
  const deflection = fit && fit.intercept > 0 && pts.length >= 8 ? Math.max(-1, Math.min(1, (-fit.slope * meanPre) / fit.intercept)) : null;
  const takeaway =
    fit && pts.length >= 8
      ? fit.slope < 0 && Math.abs(fit.r) >= 0.1
        ? `Intervals with more pre-orders queue shorter: at today's ${F.pct(meanPre, 0)} pre-order share the app takes an estimated ${F.pct(deflection ?? 0, 0)} off the peak queue (r = ${fmtR(fit.r)}, n = ${F.count(fit.n)})`
        : `No clear link between pre-order share and the peak queue in this slice (r = ${fmtR(fit.r)}, n = ${F.count(fit.n)})`
      : "Too few intervals to judge";
  return (
    <Panel
      span={5}
      title="App vs queue"
      takeaway={takeaway}
      sources={["APP", "CV", "BO"]}
      preview
      estimate
      empty={pts.length < 3 ? { title: "Too few intervals", body: "Widen the date range to compare intervals." } : undefined}
      footnote="One dot per interval. Queue is normalised per 100 admits so full and quiet houses compare."
      exploreHref={exploreHref({ mode: "rel", y: "queue_peak_per_100", x: "preorder_share", by: "interval", opts: ["trend"] }, gs)}
    >
      {({ tableView }) => (
        <Scatter
          tableView={tableView}
          height={300}
          points={pts}
          xLabel="Pre-order share"
          yLabel="Peak queue per 100 admits"
          xFormat={(v) => F.pct(v, 0)}
          yFormat={(v) => (Number.isInteger(v) ? String(v) : F.dec1(v))}
          trend
          onSelect={(id) => onOpenInterval(Number(id))}
          ariaLabel="Peak queue per 100 admits against interval pre-order share, one dot per interval"
        />
      )}
    </Panel>
  );
}

function fmtR(r: number): string {
  return `${r < 0 ? F.MINUS : ""}${Math.abs(r).toFixed(2)}`;
}

/* ======================================================================= */
/* Dwell and spend                                                         */
/* ======================================================================= */

export function DwellSpendPanel({ onOpenShow }: { onOpenShow: (showIdx: number) => void }) {
  const { ds } = useAdminData();
  const gs = useGlobalSearch();
  const raw = usePoints("lobby_dwell_pre", "sph", "show", { noCompare: true });
  const pts: ScatterPoint[] = useMemo(() => raw.map((p) => ({ ...p, label: showLabel(ds, Number(p.id)) })), [raw, ds]);
  const fit = useMemo(() => leastSquares(pts.map((p) => p.x), pts.map((p) => p.y)), [pts]);
  const takeaway =
    fit && pts.length >= 8
      ? correlationTakeaway({ r: fit.r, n: fit.n, slope: fit.slope, xUnitLabel: "minute in the lobby", yLabel: "spend per head", formatSlope: (v) => F.inr1(v) })
      : "Too few shows to judge";
  return (
    <Panel
      span={6}
      title="Dwell and spend"
      takeaway={takeaway}
      sources={["CV", "BO", "CTR", "APP"]}
      preview
      empty={pts.length < 3 ? { title: "Too few shows", body: "Widen the date range to compare shows." } : undefined}
      footnote="One dot per show. Correlation, not cause: early arrivals may simply be the hungrier audiences."
      exploreHref={exploreHref({ mode: "rel", y: "sph", x: "lobby_dwell_pre", by: "show", sz: "admits", opts: ["trend"] }, gs)}
    >
      {({ tableView }) => (
        <Scatter
          tableView={tableView}
          height={300}
          points={pts}
          xLabel="Pre-show lobby dwell (minutes)"
          yLabel="Spend per head"
          xFormat={(v) => `${F.dec1(v)} min`}
          yFormat={(v) => F.inr(v)}
          trend
          onSelect={(id) => onOpenShow(Number(id))}
          ariaLabel="Spend per head against pre-show lobby dwell, one dot per show"
        />
      )}
    </Panel>
  );
}
