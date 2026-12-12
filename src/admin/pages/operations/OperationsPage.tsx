/* /admin/operations (plan §4.3): speed, service level per interval, accuracy, and people.
   KPI row → the Interval ledger (the page's signature object) → where the time goes and the capacity
   knee → load through the day against staffing → prep by item and issues → runners and the cost of a
   minute in ratings. Every interval mark opens the Interval drawer (op.interval in the URL). */
import { useMemo } from "react";
import { CircleCheck, CircleMinus, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { BarChart, Bullet, Dumbbell, LineChart, Scatter, SmallMultiples, StackedBar, gapTakeaway, rWords, leastSquares } from "../../charts";
import { DataTable, DeltaText, KpiRow, Panel, PanelGrid, StatusLabel, type Column } from "../../ui";
import { MIN_MS } from "../../data/calendar";
import { CHANNELS, RUNNERS, movieShort, screenName } from "../../data/entities";
import { histCount, quantile, type Acc } from "../../metrics/acc";
import { agg, useAdminData, useAggregate, useMetrics, useSeries } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { IntervalDrawer } from "../shared/IntervalDrawer";
import { ItemDrawer } from "../shared/ItemDrawer";
import "../overview/common/metrics";
import { MetricKpi } from "../overview/common/MetricKpi";
import { useItemParam, useShowParam } from "../overview/common/drawerParams";
import { useAdminHref } from "../overview/common/links";
import { IntervalLedger } from "./IntervalLedger";
import { useLedger } from "./ledgerData";

/* ---------------- ledger ---------------- */

function LedgerPanel({ onOpen, selected }: { onOpen: (i: number) => void; selected: number | null }) {
  const { ds, ctx } = useAdminData();
  const data = useLedger();
  const target = ctx.settings.targets.servedInInterval;
  const w = data.worst;
  const ws = w ? ds.shows[w.shows[w.shows.length - 1]] : null;
  const takeaway = !data.total
    ? "No intervals have finished in this range yet"
    : `${data.below} of ${data.total} intervals finished below ${F.pct(target, 0)}${w && ws && w.served / w.orders < target ? `; worst: ${screenName(ws.screen)} ${movieShort(ws.movieId)} ${F.clock(ws.startAt)}${data.byWeek ? "" : ` on ${F.dateWithDay(ds.days[ws.day])}`} at ${F.pct(w.served / w.orders, 0)}` : ""}`;
  return (
    <Panel
      span={12}
      id="ops-ledger"
      title="Interval service level"
      takeaway={takeaway}
      sources={["CTR", "BO"]}
      csv={() => ({
        filename: "interval-ledger",
        rows: [["Row", "Slot", "Served in interval", "Late", "Interval orders"], ...[...data.cells.values()].filter((c) => c.orders).map((c) => [data.rows.find((r) => r.key === c.row)?.label ?? c.row, data.cols.find((x) => x.key === c.col)?.label ?? c.col, Number((c.served / c.orders).toFixed(4)), c.missed, c.orders])],
      })}
      footnote={`${data.byWeek ? "One row per week (ranges over 35 days pool each slot's shows)" : "One row per day"}, one column per show slot in start-time order. Click a cell for its minute-by-minute interval.`}
      bodyHeight={360}
    >
      {({ tableView }) => <IntervalLedger data={data} tableView={tableView} onOpen={onOpen} selectedShow={selected} />}
    </Panel>
  );
}

/* ---------------- where the time goes ---------------- */

const STAGES = [
  { key: "accept", label: "Accept" },
  { key: "prep", label: "Prep" },
  { key: "handover", label: "Wait for hand-over" },
  { key: "delivery", label: "Delivery to seat" },
] as const;

function WhereTimeGoes() {
  const { compareLabel } = useAdminData();
  const byCh = useAggregate("channel");
  const total = useAggregate("total").get("all");
  const ms = useMetrics(["accept_time", "prep_time", "handover_time", "delivery_time", "fulfil_time"], { noSpark: true });
  const rows = CHANNELS.map((c) => {
    const a = byCh.get(c.id);
    return {
      key: c.id,
      label: c.id === "app-seat" ? "To seat" : c.id === "app-pickup" ? "Pickup" : "Walk-up",
      segments: STAGES.map((s) => ({ seriesKey: s.key, value: a && histCount(a, s.key) >= 3 ? (quantile(a, s.key, 0.5) ?? 0) : 0 })),
    };
  }).filter((r) => byCh.get(r.key)?.orders);
  const slowest = rows.map((r) => ({ r, tot: r.segments.reduce((x, y) => x + y.value, 0) })).sort((a, b) => b.tot - a.tot)[0];
  const biggest = slowest ? [...slowest.r.segments].sort((a, b) => b.value - a.value)[0] : null;
  const p90 = (k: (typeof STAGES)[number]["key"] | "fulfil") => (total && histCount(total, k) >= 3 ? quantile(total, k, 0.9) : null);
  const stageRows = [
    { label: "Accept", m: ms[0], p90: p90("accept") },
    { label: "Prep", m: ms[1], p90: p90("prep") },
    { label: "Wait for hand-over", m: ms[2], p90: p90("handover") },
    { label: "Delivery to seat", m: ms[3], p90: p90("delivery") },
    { label: "Order to hand", m: ms[4], p90: p90("fulfil"), strong: true },
  ];
  return (
    <Panel
      span={7}
      id="ops-stages"
      title="Where the time goes"
      takeaway={slowest && biggest ? `${slowest.r.label === "To seat" ? "Seat delivery" : slowest.r.label === "Pickup" ? "App pickup" : "Walk-up"} takes longest at ${F.mss(slowest.tot)} in medians; ${STAGES.find((s) => s.key === biggest.seriesKey)?.label.toLowerCase()} is its biggest stage` : "No completed orders in this range"}
      sources={["CTR"]}
      footnote="Median of each stage, so the parts don't add exactly to the order-to-hand median. Stages are ordered, so they use one ramp."
      bodyHeight={300}
    >
      {({ tableView }) => (
        <div>
          <StackedBar tableView={tableView} data={rows} series={STAGES.map((s) => ({ key: s.key, label: s.label }))} orientation="h" ordinal valueFormat={F.mss} height={rows.length * 46 + 28} showTotals ariaLabel="Median time in each stage by fulfilment type" />
          <table className="mt-4 w-full text-label">
            <thead>
              <tr className="border-b border-hairline text-overline text-fg-2">
                <th className="py-1.5 text-left font-[inherit]">Stage</th>
                <th className="py-1.5 text-right font-[inherit]">p50</th>
                <th className="py-1.5 text-right font-[inherit]">p90</th>
                <th className="py-1.5 pl-4 text-right font-[inherit]">Δ p50 {compareLabel ?? ""}</th>
              </tr>
            </thead>
            <tbody>
              {stageRows.map((r) => (
                <tr key={r.label} className={cn("border-b border-hairline last:border-b-0", r.strong && "font-semibold")}>
                  <td className="py-1.5 text-fg">{r.label}</td>
                  <td className="py-1.5 text-right text-fg tnum">{r.m.na ?? r.m.display}</td>
                  <td className="py-1.5 text-right text-fg-2 tnum">{r.p90 != null ? F.mss(r.p90) : F.DASH}</td>
                  <td className="py-1.5 pl-4 text-right">
                    <DeltaText delta={r.m.delta} size="sm" hidePeriod />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/* ---------------- capacity curve ---------------- */

function CapacityCurve({ onOpen }: { onOpen: (i: number) => void }) {
  const { ds, ctx, filters } = useAdminData();
  const target = ctx.settings.targets.servedInInterval;
  const { points, knee } = useMemo(() => {
    const iv = agg(ctx, filters, "interval");
    const pts: { id: string; label: string; x: number; y: number }[] = [];
    for (const [k, a] of iv) {
      const n = a.intervalServed + a.intervalMissed;
      const sh = ds.shows[Number(k)];
      if (n < 6 || (sh.day === ds.today && ctx.intervalOf(Number(k)).end > ctx.now)) continue;
      pts.push({ id: k, label: `${screenName(sh.screen)} · ${movieShort(sh.movieId)} ${F.clock(sh.startAt)}, ${F.dateShort(ds.days[sh.day])}`, x: a.peakOpenMax, y: a.intervalServed / n });
    }
    // Knee: the lowest peak-open level from which the median interval misses the target.
    const by = new Map<number, number[]>();
    for (const p of pts) {
      const b = Math.floor(p.x / 4) * 4;
      by.set(b, [...(by.get(b) ?? []), p.y]);
    }
    let kn: number | null = null;
    for (const b of [...by.keys()].sort((a, c) => a - c)) {
      const ys = by.get(b)!.sort((a, c) => a - c);
      if (ys.length >= 4 && ys[Math.floor(ys.length / 2)] < target) {
        kn = b;
        break;
      }
    }
    return { points: pts, knee: kn };
  }, [ds, ctx, filters, target]);
  const fit = leastSquares(points.map((p) => p.x), points.map((p) => p.y));
  return (
    <Panel
      span={5}
      id="ops-capacity"
      title="Capacity curve"
      takeaway={knee != null ? `Service drops past ~${knee} open orders: from there the typical interval misses ${F.pct(target, 0)}` : points.length >= 8 ? `No load level in this range sinks the typical interval below ${F.pct(target, 0)}` : "Too few intervals to find the knee"}
      sources={["CTR", "BO"]}
      footnote={`${points.length} intervals with 6+ orders. The knee is the lowest load (in steps of 4 open orders) where the median interval misses target; a straight-line fit would hide it${fit && points.length >= 8 ? ` (${rWords(fit.r)} linear trend, r = ${fit.r < 0 ? F.MINUS : ""}${Math.abs(fit.r).toFixed(2)})` : ""}. Click a dot for the interval.`}
      bodyHeight={300}
    >
      {({ tableView }) => (
        <Scatter
          tableView={tableView}
          height={300}
          points={points}
          xLabel="Peak open orders in the interval"
          yLabel="Served in interval"
          xFormat={(v) => F.count(v)}
          yFormat={(v) => F.pct(v, 0)}
          quadrants={knee != null ? { x: knee, y: target, labels: ["Light load, on target", "Busy, still on target", "Light load, late", "Over capacity"] } : undefined}
          onSelect={(id) => onOpen(Number(id))}
          yDomain={[Math.min(0.6, ...points.map((p) => p.y)), 0.96]}
          ariaLabel="Served in interval against peak open orders, one dot per interval"
        />
      )}
    </Panel>
  );
}

/* ---------------- load through the day ---------------- */

const hx = (h: number) => (Number.isInteger(h) ? F.hourLabel(h) : F.minuteOfDay(h * 60));

function LoadThroughDay() {
  const { ds, ctx, filters } = useAdminData();
  const data = useMemo(() => {
    const last = Math.min(filters.to, ds.today);
    const base = ds.dayStart[last];
    const B = 64; // 10:00 → 02:00 in 15-min buckets
    const placed = new Float64Array(B);
    const open = new Float64Array(B);
    const queue = new Float64Array(B);
    const queueN = new Float64Array(B);
    const dayCount = new Float64Array(B);
    for (let d = filters.from; d <= last; d++) {
      const cut = d === ds.today ? ctx.nowMin : Infinity;
      for (let b = 0; b < B; b++) if (600 + b * 15 < cut) dayCount[b]++;
      for (let i = ds.index.ordersByDayStart[d]; i < ds.index.ordersByDayStart[d + 1]; i++) {
        const o = ds.orders[i];
        if (o.placedAt > ctx.now) break;
        const sh = ds.shows[o.showIdx];
        if (filters.screens.length && !filters.screens.includes(sh.screen)) continue;
        if (filters.movies.length && !filters.movies.includes(sh.movieId)) continue;
        if (filters.channels.length && !filters.channels.includes(o.channel)) continue;
        if (o.cancelledAt != null) continue;
        const m0 = (o.placedAt - ds.dayStart[d]) / MIN_MS;
        const pb = Math.floor((m0 - 600) / 15);
        if (pb >= 0 && pb < B) placed[pb]++;
        const s = ((o.releasedAt ?? o.placedAt) - ds.dayStart[d]) / MIN_MS;
        const e = o.doneAt != null && o.doneAt <= ctx.now ? (o.doneAt - ds.dayStart[d]) / MIN_MS : cut;
        for (let b = Math.max(0, Math.ceil((s - 600) / 15)); b < B; b++) {
          const m = 600 + b * 15;
          if (m >= e || m >= cut) break;
          open[b]++;
        }
      }
      for (let qi = ds.index.queueByDayStart[d]; qi < ds.index.queueByDayStart[d + 1]; qi++) {
        const q = ds.cv.queue[qi];
        if (q.t >= cut) break;
        const b = Math.floor((q.t - 600) / 15);
        if (b < 0 || b >= B) continue;
        queue[b] += q.lenMean;
        queueN[b]++;
      }
    }
    // x is hour of day (10 → 26) on a linear axis, so ticks read as clock hours on any range.
    const pts = (arr: Float64Array, div: (b: number) => number) => Array.from(arr, (v, b) => ({ t: 10 + b / 4, v: div(b) > 0 ? v / div(b) : null }));
    const shades: { from: number; to: number }[] = [];
    for (let i = ds.index.showsByDayStart[last]; i < ds.index.showsByDayStart[last + 1]; i++) {
      const sh = ds.shows[i];
      if (sh.cancelled) continue;
      if (filters.screens.length && !filters.screens.includes(sh.screen)) continue;
      if (filters.movies.length && !filters.movies.includes(sh.movieId)) continue;
      const iv = ctx.intervalOf(i);
      shades.push({ from: (iv.start - base) / 3_600_000, to: (iv.end - base) / 3_600_000 });
    }
    const p = pts(placed, (b) => dayCount[b]);
    const peak = p.reduce((a, x) => ((x.v ?? -1) > (a.v ?? -1) ? x : a), p[0]);
    return {
      panels: [
        { key: "placed", title: "Orders placed per 15 min", points: p, fmt: (v: number) => F.dec1(v) },
        { key: "open", title: "Open orders", points: pts(open, (b) => dayCount[b]), fmt: (v: number) => F.dec1(v) },
        { key: "queue", title: "Concession queue, people (CV preview)", points: pts(queue, (b) => queueN[b]), fmt: (v: number) => F.dec1(v) },
      ],
      shades,
      peak,
      days: last - filters.from + 1,
    };
  }, [ds, ctx, filters]);
  const avg = data.days > 1;
  return (
    <Panel
      span={8}
      id="ops-load"
      title="Load through the day"
      takeaway={data.peak?.v ? `Orders peak around ${hx(data.peak.t)} at ${F.dec1(data.peak.v)} per 15 minutes${avg ? " on an average day" : ""}; open orders and the queue rise with every interval (shaded)` : "No orders in this range"}
      sources={["CTR", "CV"]}
      preview
      footnote={`${avg ? `Average of ${data.days} days at each time of day. ` : ""}Three panels share one time axis instead of a dual axis. Shaded: interval windows${avg ? " on the latest day" : ""}.`}
      bodyHeight={330}
    >
      {({ tableView }) =>
        tableView ? (
          <LineChart tableView x="linear" series={data.panels.map((p) => ({ key: p.key, label: p.title, points: p.points }))} yFormat={(v) => F.dec1(v)} height={200} xFormat={hx} />
        ) : (
          <SmallMultiples
            columns={1}
            syncCrosshair
            panelHeight={78}
            panels={data.panels.map((p, i, all) => ({
              key: p.key,
              title: p.title,
              render: (size, sh) => (
                <LineChart
                  height={size.height + (i === all.length - 1 ? 20 : 0)}
                  series={[{ key: p.key, label: p.title, points: p.points, color: i === 2 ? "var(--viz-3)" : "var(--viz-1)" }]}
                  shade={data.shades}
                  hoverT={sh.hoverT}
                  onHoverT={sh.setHoverT}
                  hideXLabels={i !== all.length - 1}
                  yFormat={p.fmt}
                  x="linear"
                  xFormat={hx}
                  area={i === 2}
                  legend={false}
                  zero
                  ariaLabel={p.title}
                />
              ),
            }))}
          />
        )
      }
    </Panel>
  );
}

/* ---------------- staffing fit ---------------- */

function StaffingFit() {
  const byHour = useAggregate("hourOfDay");
  const blocks = useMemo(() => {
    const out: { key: string; label: string; v: number | null; exp: number; cap: number }[] = [];
    for (let h = 10; h < 26; h += 2) {
      // The block reads at its busier hour: averaging two hours would hide the one that hurts.
      let v: number | null = null;
      let exp = 0;
      let cap = 0;
      for (const k of [h, h + 1]) {
        const a = byHour.get(String(k));
        if (a?.counterCapacity && (v == null || a.expectedOrders / a.counterCapacity > v)) {
          v = a.expectedOrders / a.counterCapacity;
          exp = a.expectedOrders;
          cap = a.counterCapacity;
        }
      }
      out.push({ key: String(h), label: `${F.hourLabel(h).replace(" ", "")}–${F.hourLabel(h + 2).replace(" ", "")}`, v, exp, cap });
    }
    return out;
  }, [byHour]);
  const under = blocks.filter((b) => b.v != null && b.v > 1);
  const over = blocks.filter((b) => b.v != null && b.v < 0.5);
  const max = Math.max(1.2, ...blocks.map((b) => b.v ?? 0));
  return (
    <Panel
      span={4}
      id="ops-staffing"
      title="Staffing fit"
      takeaway={under.length ? `${under.map((b) => b.label).join(", ")} ${under.length === 1 ? "runs" : "run"} over rostered capacity at the busiest 5 minutes` : over.length ? `No block over capacity; ${over.length} block${over.length === 1 ? " is" : "s are"} over-staffed` : "Every block sits inside the fit band"}
      sources={["BO", "CTR"]}
      footnote="Each block at its busier hour: expected orders in the busiest 5 minutes (admits × trailing strike) ÷ what the rostered counter hands over in 5 minutes, averaged over the range. Fit band 50–100%."
      bodyHeight={330}
    >
      {({ tableView }) =>
        tableView ? (
          <table className="w-full text-label">
            <thead>
              <tr className="border-b border-hairline text-overline text-fg-2">
                <th className="py-1.5 text-left font-[inherit]">Hours</th>
                <th className="py-1.5 text-right font-[inherit]">Load ÷ capacity</th>
                <th className="py-1.5 text-right font-[inherit]">Status</th>
              </tr>
            </thead>
            <tbody>
              {blocks.map((b) => (
                <tr key={b.key} className="border-b border-hairline">
                  <td className="py-1.5 text-fg tnum">{b.label}</td>
                  <td className="py-1.5 text-right text-fg tnum">{b.v == null ? F.DASH : F.pct(b.v, 0)}</td>
                  <td className="py-1.5 text-right text-fg-2">{b.v == null ? "Closed" : b.v > 1 ? "Under-staffed" : b.v < 0.5 ? "Over-staffed" : "Fit"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <ul className="space-y-2">
            {blocks.map((b) => {
              const status = b.v == null ? null : b.v > 1 ? "under" : b.v < 0.5 ? "over" : "fit";
              return (
                <li key={b.key} className="grid grid-cols-[4.75rem_1fr_6.5rem] items-center gap-3">
                  <span className="text-caption text-fg-2 tnum whitespace-nowrap">{b.label}</span>
                  {b.v == null ? <span className="text-caption text-fg-3">No shows</span> : <Bullet value={b.v} target={1} max={max} bands={[0.5, 1]} format={(v) => F.pct(v, 0)} tone={status === "under" ? "warning" : "default"} label={`${b.label} load against capacity`} height={18} />}
                  <span className="justify-self-end">
                    {status === "under" ? (
                      <StatusLabel severity="warning" size="sm">Under</StatusLabel>
                    ) : status === "over" ? (
                      <span className="inline-flex items-center gap-1 text-caption text-fg-2">
                        <CircleMinus size={16} strokeWidth={1.75} aria-hidden /> Over-staffed
                      </span>
                    ) : status === "fit" ? (
                      <span className="inline-flex items-center gap-1 text-caption text-fg-2">
                        <CircleCheck size={16} strokeWidth={1.75} aria-hidden className="text-success" /> Fit
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        )
      }
    </Panel>
  );
}

/* ---------------- prep by item ---------------- */

function PrepByItem({ openItem }: { openItem: (id: string) => void }) {
  const { ctx } = useAdminData();
  const items = useAggregate("item");
  const rows = useMemo(
    () =>
      [...items.entries()]
        .map(([key, a]) => {
          const it = ctx.catalog[a.productIdx];
          const p50 = histCount(a, "prep") >= 20 ? quantile(a, "prep", 0.5) : null;
          return it && p50 != null ? { key, label: it.product.name, a: it.prepMinutes * MIN_MS, b: p50 } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x != null)
        .sort((x, y) => y.b - y.a - (x.b - x.a))
        .slice(0, 8),
    [items, ctx],
  );
  return (
    <Panel
      span={6}
      id="ops-prep"
      title="Prep time by item"
      takeaway={rows.length ? gapTakeaway(rows, F.mss) : "No prepared orders in this range"}
      sources={["CTR"]}
      footnote="Hollow = target prep minutes (editable in Menu); filled = actual median on the orders each item paced. The eight items furthest over (or least under) target. Click a row for the item."
      bodyHeight={300}
    >
      {({ tableView }) => <Dumbbell tableView={tableView} rows={rows} aLabel="Target" bLabel="Actual p50" format={F.mss} sort="delta" direction="down" zero tickStep={60_000} onSelect={openItem} ariaLabel="Prep time target against actual median, by item" />}
    </Panel>
  );
}

/* ---------------- issues ---------------- */

function Issues() {
  const { compare, compareLabel, grain } = useAdminData();
  const cur = useAggregate("total").get("all");
  const prev = useAggregate("total", undefined, { filters: compare ?? undefined }).get("all");
  const [rate, resolve, acc] = useMetrics(["issue_rate", "issue_resolve_time", "accuracy"], { noSpark: true });
  const series = useSeries("issue_rate", grain === "hour" ? "hour" : grain);
  const kinds: { key: keyof Acc; label: string }[] = [
    { key: "issueLate", label: "Late" },
    { key: "issueCold", label: "Cold" },
    { key: "issueWrong", label: "Wrong item" },
    { key: "issueMissing", label: "Missing item" },
    { key: "issueOther", label: "Other" },
  ];
  const n = compare?.stackDays?.length ?? 1;
  const data = kinds.map((k) => ({ key: String(k.key), label: k.label, value: cur ? (cur[k.key] as number) : 0, compare: prev && compare ? Math.round((prev[k.key] as number) / n) : undefined }));
  const top = [...data].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0];
  const totalIssues = data.reduce((a, b) => a + (b.value ?? 0), 0);
  return (
    <Panel
      span={6}
      id="ops-issues"
      title="Issues & accuracy"
      takeaway={totalIssues ? `${top.label} leads with ${F.count(top.value ?? 0)} of ${F.count(totalIssues)} issues; accuracy ${acc.display}` : "No guest-raised issues in this range"}
      sources={["APP", "CTR"]}
      controls={
        <span className="text-right">
          <span className="block text-caption text-fg-2">Resolved in</span>
          <span className="block text-label font-semibold text-fg tnum">{resolve.na ?? resolve.display}</span>
        </span>
      }
      bodyHeight={300}
    >
      {({ tableView }) => (
        <div className="space-y-4">
          <BarChart tableView={tableView} data={data} valueFormat={(v) => F.count(v)} sort="desc" valueLabel="Issues" compareLabel={compareLabel?.replace(/^vs /, "")} ariaLabel="Guest-raised issues by type" />
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <span className="text-label text-fg-2">Issue rate</span>
              <span className="flex items-baseline gap-2">
                <span className="text-label font-semibold text-fg tnum">{rate.display}</span>
                <DeltaText delta={rate.delta} size="sm" hidePeriod />
              </span>
            </div>
            <LineChart tableView={tableView} height={110} series={[{ key: "rate", label: "Issue rate", points: series.points }]} yFormat={(v) => F.pct(v, 1)} legend={false} zero ariaLabel="Issue rate over time" />
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ---------------- runners ---------------- */

interface RunnerRow {
  id: string;
  name: string;
  trips: number;
  orders: number;
  delivery: number | null;
  wait: number | null;
  util: number | null;
}

const median = (xs: number[]) => {
  if (xs.length < 3) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** Compact meter for a table cell: 0–100% track, the healthy 55–80% band tinted, value printed. */
function UtilMeter({ value, name }: { value: number; name: string }) {
  const over = value > 0.8;
  return (
    <span className="flex items-center gap-2" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label={`${name} interval utilisation`}>
      <span className="relative h-2 w-12 shrink-0 overflow-hidden rounded-full bg-tonal">
        <span className="absolute inset-y-0 left-[55%] w-[25%] bg-tonal-strong" aria-hidden />
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(1, value) * 100}%`, background: over ? "var(--warning)" : "var(--viz-1)" }} aria-hidden />
      </span>
      <span className="w-9 text-right text-label text-fg tnum">{F.pct(value, 0)}</span>
      {over ? <TriangleAlert size={16} strokeWidth={1.75} className="text-warning" aria-label="Over 80%" /> : null}
    </span>
  );
}

function Runners() {
  const { ds, ctx, filters } = useAdminData();
  const total = useAggregate("total").get("all");
  const [util, wait, cpd] = useMetrics(["runner_util", "runner_wait", "cost_per_delivery"], { noSpark: true });
  const rows = useMemo<RunnerRow[]>(() => {
    const per = new Map<string, { trips: Map<number, { out: number; done: number }>; outs: Set<number>; del: number[]; wait: number[] }>();
    for (const r of RUNNERS) per.set(r.id, { trips: new Map(), outs: new Set(), del: [], wait: [] });
    for (let d = filters.from; d <= Math.min(filters.to, ds.today); d++) {
      for (let i = ds.index.ordersByDayStart[d]; i < ds.index.ordersByDayStart[d + 1]; i++) {
        const o = ds.orders[i];
        if (o.placedAt > ctx.now) break;
        if (o.channel !== "app-seat" || !o.runnerId || o.outAt == null || o.doneAt == null || o.doneAt > ctx.now) continue;
        const sh = ds.shows[o.showIdx];
        if (filters.screens.length && !filters.screens.includes(sh.screen)) continue;
        if (filters.movies.length && !filters.movies.includes(sh.movieId)) continue;
        const p = per.get(o.runnerId);
        if (!p) continue;
        p.outs.add(o.outAt);
        p.del.push(o.doneAt - o.outAt);
        if (o.readyAt != null) p.wait.push(o.outAt - o.readyAt);
        if (o.window === "interval") {
          const t = p.trips.get(o.outAt);
          if (!t) p.trips.set(o.outAt, { out: o.outAt, done: o.doneAt });
          else t.done = Math.max(t.done, o.doneAt);
        }
      }
    }
    const shiftH = total ? total.runnerIntervalHours / RUNNERS.length : 0;
    return RUNNERS.map((r) => {
      const p = per.get(r.id)!;
      let busy = 0;
      for (const t of p.trips.values()) busy += (t.done - t.out) * 2;
      return { id: r.id, name: r.name, trips: p.outs.size, orders: p.del.length, delivery: median(p.del), wait: median(p.wait), util: shiftH ? Math.min(1, busy / 3_600_000 / shiftH) : null };
    });
  }, [ds, ctx, filters, total]);
  const busiest = [...rows].sort((a, b) => b.trips - a.trips)[0];
  const cols: Column<RunnerRow>[] = [
    {
      key: "name",
      header: "Runner",
      sticky: true,
      value: (r) => r.name,
      render: (r) => (
        <span className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-full bg-tonal text-caption font-semibold text-fg">{r.name[0]}</span>
          <span className="text-label text-fg">{r.name}</span>
        </span>
      ),
    },
    { key: "trips", header: "Trips", headerTitle: "Runs from the counter; one trip can carry several orders", numeric: true, value: (r) => r.trips, format: (v) => F.count(Number(v)) },
    { key: "del", header: "Trip time", headerTitle: "Median time from leaving the counter to the seat", numeric: true, value: (r) => r.delivery, format: (v) => F.mss(Number(v)) },
    {
      key: "util",
      header: "Utilisation",
      headerTitle: "Interval utilisation: time delivering ÷ time on shift inside interval windows",
      value: (r) => r.util,
      render: (r) => (r.util == null ? <span className="text-fg-3">{F.DASH}</span> : <UtilMeter value={r.util} name={r.name} />),
    },
    { key: "wait", header: "Wait", headerTitle: "Median time a ready seat order waited for a runner", numeric: true, value: (r) => r.wait, format: (v) => F.mss(Number(v)) },
  ];
  return (
    <Panel
      span={6}
      id="ops-runners"
      title="Runners"
      takeaway={busiest?.trips ? `${busiest.name} ran the most seat trips (${F.count(busiest.trips)}, carrying ${F.count(busiest.orders)} orders); team utilisation ${util.display} in intervals, ${cpd.display} per delivery` : "No seat deliveries in this range"}
      sources={["CTR"]}
      footnote="Utilisation counts each round trip inside interval windows; 55–80% (shaded) is the healthy band. Per-runner wait covers only the orders that runner carried."
      flush
    >
      <DataTable<RunnerRow> label="Runners" rows={rows} columns={cols} rowKey={(r) => r.id} tools={false} defaultSort={{ key: "trips", dir: "desc" }} />
      <dl className="grid grid-cols-3 gap-4 border-t border-hairline px-5 py-4">
        {[
          { label: "Team utilisation", m: util },
          { label: "Wait for a runner", m: wait },
          { label: "Cost per delivery", m: cpd },
        ].map(({ label, m }) => (
          <div key={label}>
            <dt className="text-caption text-fg-2">{label}</dt>
            <dd className="mt-0.5 text-title-3 text-fg tnum">{m.na ?? m.display}</dd>
            <dd className="mt-0.5">
              <DeltaText delta={m.delta} size="sm" />
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/* ---------------- wait vs rating ---------------- */

function WaitVsRating() {
  const total = useAggregate("total").get("all");
  const [slope] = useMetrics(["wait_to_rating"], { noSpark: true, noCompare: true });
  const pts = useMemo(() => {
    const out: { t: number; v: number | null; n: number }[] = [];
    if (!total?.ratingByMin || !total.ratedByMin) return out;
    for (let m = 0; m <= 20; m++) {
      const n = total.ratedByMin[m];
      out.push({ t: m, v: n >= 15 ? total.ratingByMin[m] / n : null, n });
    }
    return out;
  }, [total]);
  const valid = pts.filter((p) => p.v != null);
  const fit = leastSquares(valid.map((p) => p.t), valid.map((p) => p.v!));
  const s = slope.value ?? fit?.slope ?? null;
  return (
    <Panel
      span={6}
      id="ops-wait-rating"
      title="Wait vs rating"
      takeaway={s != null ? `${s < 0 ? F.MINUS : "+"}${Math.abs(s).toFixed(2)}★ per extra minute from order to hand${valid.length ? `; ${F.rating(valid[0].v!)} at ${valid[0].t} min, ${F.rating(valid[valid.length - 1].v!)} at ${valid[valid.length - 1].t >= 20 ? "20+" : valid[valid.length - 1].t} min` : ""}` : "Too few rated orders to judge"}
      sources={["CTR", "APP"]}
      footnote={`Mean app rating by whole minutes of order-to-hand time; minutes with fewer than 15 ratings are left out, and 20+ pools every slower order. n = ${F.count(pts.reduce((a, b) => a + b.n, 0))} rated orders.`}
      bodyHeight={260}
      empty={valid.length < 3 ? { title: "Too few ratings to draw", body: `Each minute needs 15 ratings; this range has ${F.count(pts.reduce((a, b) => a + b.n, 0))} in all. Try a longer range.` } : undefined}
    >
      {({ tableView }) =>
        tableView ? (
          <table className="w-full text-label">
            <thead>
              <tr className="border-b border-hairline text-overline text-fg-2">
                <th className="py-1.5 text-left font-[inherit]">Order to hand</th>
                <th className="py-1.5 text-right font-[inherit]">Mean rating</th>
                <th className="py-1.5 text-right font-[inherit]">Ratings</th>
              </tr>
            </thead>
            <tbody>
              {pts.filter((p) => p.n).map((p) => (
                <tr key={p.t} className="border-b border-hairline">
                  <td className="py-1.5 text-fg tnum">{p.t >= 20 ? "20+" : p.t} min</td>
                  <td className="py-1.5 text-right text-fg tnum">{p.v != null ? F.rating(p.v) : "Too few"}</td>
                  <td className="py-1.5 text-right text-fg-2 tnum">{F.count(p.n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <LineChart
            height={260}
            x="linear"
            series={[{ key: "rating", label: "Mean rating", points: pts.map((p) => ({ t: p.t, v: p.v })) }]}
            xFormat={(m) => (m >= 20 ? "20+ min" : `${m} min`)}
            yFormat={(v) => `${v.toFixed(2)} ★`}
            yTickFormat={(v) => v.toFixed(1)}
            legend={false}
            ariaLabel="Mean rating by order-to-hand minutes"
          />
        )
      }
    </Panel>
  );
}

/* ---------------- page ---------------- */

export default function OperationsPage() {
  const href = useAdminHref();
  const { ctx } = useAdminData();
  const [ivIdx, setIv] = useShowParam("op.interval");
  const [itemId, setItem] = useItemParam("op.item");
  const target = ctx.settings.targets.servedInInterval;
  return (
    <div className="space-y-(--adm-gap)">
      <KpiRow label="Operations health">
        <MetricKpi
          id="served_in_interval"
          label="Served in interval"
          status={(m) => (m.value != null ? <StatusLabel severity={m.value >= target ? "ok" : "warning"} variant="chip" size="sm">{m.value >= target ? "On target" : `Below ${F.pct(target, 0)}`}</StatusLabel> : null)}
        />
        <MetricKpi id="fulfil_time" label="Order-to-hand p50" secondaryId="fulfil_time_p90" secondaryLabel="p90" />
        <MetricKpi id="prep_vs_target" />
        <MetricKpi id="accuracy" />
        <MetricKpi id="uncollected_rate" />
        <MetricKpi id="sales_per_labour_hr" label="Sales per labour hour" to={href("/admin/settings", { "st.section": "roster" })} />
      </KpiRow>
      <PanelGrid>
        <LedgerPanel onOpen={setIv} selected={ivIdx} />
        <WhereTimeGoes />
        <CapacityCurve onOpen={setIv} />
        <LoadThroughDay />
        <StaffingFit />
        <PrepByItem openItem={setItem} />
        <Issues />
        <Runners />
        <WaitVsRating />
      </PanelGrid>
      <IntervalDrawer showIdx={ivIdx} onClose={() => setIv(null)} />
      <ItemDrawer productId={itemId} onClose={() => setItem(null)} />
    </div>
  );
}
