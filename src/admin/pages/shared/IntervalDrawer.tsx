/* Interval drawer (plan §4.3), 640px: the single most useful operational object. For one show's
   interval: the show header (film, screen, time, admits, occupancy), the service level, a minute-by-
   minute strip of the interval window (orders placed, ready, handed over; CV queue length below on the
   same time axis), every late order with how late and the stage that cost the time, and the staff and
   runners on shift. Today's intervals are revealed up to "now", like every report. */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CircleCheck, Clock3, Copy, ExternalLink, TriangleAlert, Users } from "lucide-react";
import { MOVIES } from "@/data/movies";
import { PosterArt } from "@/components/ui/PosterArt";
import { cn } from "@/lib/cn";
import { Drawer, EmptyState, Badge, SourceBadges, StatusLabel, Tabs, TabPanel } from "../../ui";
import { Legend, LineChart, SmallMultiples, slotColor } from "../../charts";
import { MIN_MS } from "../../data/calendar";
import { CHANNELS, RUNNERS, movieShort, movieTitle, screenName } from "../../data/entities";
import type { OrderFact } from "../../data/types";
import { trailingStrike } from "../../metrics/derived";
import { agg, useAdminData } from "../../metrics/hooks";
import type { MetricCtx } from "../../metrics/context";
import * as F from "../../metrics/format";
import { showToast } from "../../state/toast";
import { buildHref, rangeToken } from "../overview/common/links";
import { useSearchParams } from "react-router-dom";

export interface IntervalDrawerProps {
  /** Show index in the dataset (ds.shows); null = closed. */
  showIdx: number | null;
  onClose: () => void;
}

type Reason = "Accepted late" | "Prep over target" | "Waited for a runner" | "Slow delivery" | "Collected late" | "Still open";

interface LateOrder {
  id: string;
  token: string;
  channel: string;
  items: string;
  lateMs: number | null;
  reason: Reason;
  detail: string;
}

interface IntervalView {
  start: number;
  end: number;
  winFrom: number;
  winTo: number;
  orders: number;
  served: number;
  missed: number;
  peakOpen: number;
  preorders: number;
  byChannel: Record<string, number>;
  minutes: { t: number; placed: number | null; ready: number | null; done: number | null }[];
  queue: { t: number; v: number | null }[];
  late: LateOrder[];
  runnerTrips: Record<string, number>;
  state: "past" | "live" | "future";
  expected: number;
}

function itemsOf(ctx: MetricCtx, oi: number, o: OrderFact): string {
  const ds = ctx.ds;
  const live = ctx.live && o.day === ds.today ? ctx.live : null;
  const parts: string[] = [];
  for (let k = 0; k < o.lineCount; k++) {
    const li = o.lineStart + k;
    const l = ds.lines[li];
    const p = live ? live.lineProduct[li - live.lineFrom] : l.productIdx;
    const q = live ? live.lineQty[li - live.lineFrom] : l.quantity;
    if (!q) continue;
    const name = ctx.catalog[p]?.product.name ?? "Item";
    parts.push(q > 1 ? `${q}× ${name}` : name);
  }
  void oi;
  return parts.join(", ") || "No items";
}

/** Which stage cost the time, from the counter timestamps. */
function reasonOf(o: OrderFact, now: number): { reason: Reason; detail: string } {
  const start = o.releasedAt ?? o.placedAt;
  const reached = (t: number | undefined) => t != null && t <= now;
  if (!reached(o.doneAt)) return { reason: "Still open", detail: "Not handed over yet" };
  const accept = (o.acceptedAt ?? start) - start;
  const prepOver = (o.readyAt ?? 0) - (o.acceptedAt ?? 0) - o.prepTargetMs;
  const wait = o.channel === "app-seat" ? (o.outAt ?? o.readyAt ?? 0) - (o.readyAt ?? 0) : (o.doneAt ?? 0) - (o.readyAt ?? 0);
  const drive = o.channel === "app-seat" ? (o.doneAt ?? 0) - (o.outAt ?? 0) : 0;
  const cand: { reason: Reason; v: number; detail: string }[] = [
    { reason: "Accepted late", v: accept - 60_000, detail: `accepted after ${F.mss(accept)}` },
    { reason: "Prep over target", v: prepOver, detail: `prep ${F.mss(prepOver + o.prepTargetMs)} vs ${F.mss(o.prepTargetMs)} target` },
    o.channel === "app-seat"
      ? { reason: "Waited for a runner", v: wait - 90_000, detail: `ready ${F.mss(wait)} before a runner took it` }
      : { reason: "Collected late", v: wait - 120_000, detail: `ready ${F.mss(wait)} before collection` },
  ];
  if (o.channel === "app-seat") cand.push({ reason: "Slow delivery", v: drive - 180_000, detail: `${F.mss(drive)} from counter to seat` });
  cand.sort((a, b) => b.v - a.v);
  return { reason: cand[0].reason, detail: cand[0].detail };
}

function computeInterval(ctx: MetricCtx, showIdx: number): IntervalView {
  const ds = ctx.ds;
  const sh = ds.shows[showIdx];
  const now = ctx.now;
  const iv = ctx.intervalOf(showIdx);
  const winFrom = iv.start - 10 * MIN_MS;
  const winTo = iv.end + 10 * MIN_MS;
  const state = iv.end <= now ? "past" : winFrom <= now ? "live" : "future";
  const a = agg(ctx, { from: sh.day, to: sh.day, screens: [], movies: [], channels: [] }, "interval").get(String(showIdx));
  const n = Math.round((winTo - winFrom) / MIN_MS);
  const placed = new Array(n).fill(0);
  const ready = new Array(n).fill(0);
  const done = new Array(n).fill(0);
  const bin = (t: number | undefined) => (t == null || t > now ? -1 : Math.floor((t - winFrom) / MIN_MS));
  const late: LateOrder[] = [];
  const byChannel: Record<string, number> = {};
  const runnerTrips: Record<string, number> = {};
  const seenTrips = new Set<string>();
  let preorders = 0;
  for (const oi of ds.index.ordersByShow[showIdx]) {
    const o = ds.orders[oi];
    if (o.placedAt > now || o.window !== "interval") continue;
    if (o.cancelledAt != null && o.cancelledAt <= now) continue;
    byChannel[o.channel] = (byChannel[o.channel] ?? 0) + 1;
    if (o.scheduled) preorders++;
    const pb = bin(o.placedAt);
    if (pb >= 0 && pb < n) placed[pb]++;
    const rb = bin(o.readyAt);
    if (rb >= 0 && rb < n) ready[rb]++;
    const db = bin(o.doneAt);
    if (db >= 0 && db < n) done[db]++;
    if (o.runnerId && o.outAt != null && o.outAt <= now) {
      const k = `${o.runnerId}|${o.outAt}`;
      if (!seenTrips.has(k)) {
        seenTrips.add(k);
        runnerTrips[o.runnerId] = (runnerTrips[o.runnerId] ?? 0) + 1;
      }
    }
    const isLate = o.doneAt != null && o.doneAt <= now ? o.doneAt > iv.end : now > iv.end;
    if (isLate) {
      const r = reasonOf(o, now);
      late.push({
        id: o.id,
        token: o.id.replace(/^CF/, "#"),
        channel: CHANNELS.find((c) => c.id === o.channel)?.short ?? o.channel,
        items: itemsOf(ctx, oi, o),
        lateMs: o.doneAt != null && o.doneAt <= now ? o.doneAt - iv.end : null,
        reason: r.reason,
        detail: r.detail,
      });
    }
  }
  late.sort((x, y) => (y.lateMs ?? Infinity) - (x.lateMs ?? Infinity));
  const nowBin = Math.floor((now - winFrom) / MIN_MS);
  const minutes = placed.map((_, i) => {
    const future = i > nowBin;
    return { t: winFrom + i * MIN_MS, placed: future ? null : placed[i], ready: future ? null : ready[i], done: future ? null : done[i] };
  });
  const queue: { t: number; v: number | null }[] = [];
  const d = sh.day;
  for (let qi = ds.index.queueByDayStart[d]; qi < ds.index.queueByDayStart[d + 1]; qi++) {
    const q = ds.cv.queue[qi];
    const t0 = ds.dayStart[d] + q.t * MIN_MS;
    const t1 = t0 + q.len * MIN_MS;
    if (t1 <= winFrom || t0 >= winTo) continue;
    for (let t = Math.max(t0, winFrom); t < Math.min(t1, winTo); t += MIN_MS) queue.push({ t, v: t > now ? null : q.lenMean });
  }
  const { strike, coversPerOrder } = trailingStrike(ds);
  return {
    start: iv.start,
    end: iv.end,
    winFrom,
    winTo,
    orders: a ? a.intervalServed + a.intervalMissed : 0,
    served: a?.intervalServed ?? 0,
    missed: a?.intervalMissed ?? 0,
    peakOpen: a?.peakOpenMax ?? sh.peakOpen,
    preorders,
    byChannel,
    minutes,
    queue,
    late,
    runnerTrips,
    state,
    expected: Math.round(((sh.admits * strike) / coversPerOrder) * 0.56),
  };
}

const SERIES = [
  { key: "placed", label: "Placed", color: "var(--viz-ord-2)" },
  { key: "ready", label: "Ready", color: "var(--viz-1)" },
  { key: "done", label: "Handed over", color: "var(--viz-2)" },
] as const;

/** Charts use minutes-of-day on a linear axis: the kit's time ticks only fall on whole hours. */
const mod = (ds: { dayStart: number[] }, day: number, t: number) => (t - ds.dayStart[day]) / MIN_MS;
const qFmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

function Fact({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-caption text-fg-2">{label}</p>
      <p className="mt-0.5 adm-figure-sm text-fg">{value}</p>
      {sub && <p className="mt-0.5 text-caption text-fg-2">{sub}</p>}
    </div>
  );
}

export function IntervalDrawer({ showIdx, onClose }: IntervalDrawerProps) {
  const { ds, ctx } = useAdminData();
  const [sp] = useSearchParams();
  const sh = showIdx != null ? ds.shows[showIdx] : undefined;
  const v = useMemo(() => (showIdx != null ? computeInterval(ctx, showIdx) : null), [ctx, showIdx]);
  const [tab, setTab] = useState<"late" | "staff">("late");
  const mv = sh?.movieId ? MOVIES.find((m) => m.id === sh.movieId) : undefined;
  const target = ctx.settings.targets.servedInInterval;
  const sii = v && v.orders ? v.served / v.orders : null;
  const staff = sh && v ? ctx.staffAt(sh.day, Math.floor((v.start - ds.dayStart[sh.day]) / 3_600_000)) : null;
  const opsHref = sh ? buildHref(sp, "/admin/operations", { "op.interval": sh.id }, { r: rangeToken(ds.days[sh.day]) }) : "/admin/operations";

  return (
    <Drawer
      open={showIdx != null}
      onClose={onClose}
      width={640}
      label={sh ? `${movieTitle(sh.movieId)} ${F.clock(sh.startAt)} interval` : "Interval"}
      title={sh ? `${movieTitle(sh.movieId)} · ${F.clock(sh.startAt)}` : "Interval"}
      subtitle={sh ? `${screenName(sh.screen)} · ${F.dateWithDay(ds.days[sh.day])} · interval ${F.clock(v?.start ?? sh.intervalStartAt)}–${F.clock(v?.end ?? sh.intervalEndAt)}` : undefined}
      leading={
        mv ? (
          <span className="block h-11 w-8 overflow-hidden rounded-[4px]">
            <PosterArt movie={mv} className="h-full w-full" />
          </span>
        ) : (
          <span className="block h-11 w-8 rounded-[4px]" style={{ background: slotColor(sh?.screen ?? 0) }} aria-hidden />
        )
      }
      footer={
        sh && (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-label text-fg hover:bg-tonal"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href).then(
                  () => showToast({ tone: "success", title: "Link copied", detail: "It opens this interval" }),
                  () => showToast({ tone: "error", title: "Couldn't copy the link" }),
                );
              }}
            >
              <Copy size={16} strokeWidth={1.75} aria-hidden />
              Copy link
            </button>
            <div className="flex items-center gap-2">
              <Link to={opsHref} onClick={onClose} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-hairline px-4 text-label text-fg hover:bg-tonal">
                Operations for {F.dateShort(ds.days[sh.day])}
              </Link>
              <Link to="/counter" target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-label text-on-primary hover:bg-primary-pressed">
                Open counter board
                <ExternalLink size={16} strokeWidth={1.75} aria-hidden />
              </Link>
            </div>
          </div>
        )
      }
    >
      {!sh || !v ? null : sh.cancelled ? (
        <EmptyState size="panel" title="Show cancelled" body="This show didn't run, so its interval had no orders." />
      ) : (
        <div className="space-y-6">
          {/* Show facts */}
          <div className="grid grid-cols-4 gap-4 rounded-md bg-surface-muted p-4">
            <Fact label="Admits" value={F.count(sh.admits)} sub={`${F.pct(sh.admits / sh.seats, 0)} of ${sh.seats} seats`} />
            <Fact label="Interval orders" value={F.count(v.orders)} sub={v.state === "future" ? `expect ~${v.expected}` : `${v.preorders} pre-ordered`} />
            <Fact label="Peak open orders" value={F.count(v.peakOpen)} sub={staff ? `${staff.counter} at the counter` : undefined} />
            <Fact label="Late" value={F.count(v.missed)} sub={v.state === "live" ? "so far" : "after the interval ended"} />
          </div>

          {/* Service level */}
          <section aria-label="Service level" className="flex items-center gap-4">
            {v.state === "future" ? (
              <div className="flex items-center gap-3">
                <Clock3 size={24} strokeWidth={1.75} aria-hidden className="text-fg-2" />
                <div>
                  <p className="text-headline text-fg">Starts {F.clock(v.start)}</p>
                  <p className="text-label text-fg-2">
                    Expect about {v.expected} interval orders from {F.count(sh.admits)} admits; {v.preorders} pre-ordered so far.
                  </p>
                </div>
              </div>
            ) : sii == null ? (
              <p className="text-label text-fg-2">No interval orders {v.state === "live" ? "yet" : "for this show"}.</p>
            ) : (
              <>
                <div>
                  <p className="text-caption text-fg-2">Served before the interval ended{v.state === "live" ? " (so far)" : ""}</p>
                  <p className="adm-figure-hero text-fg">{F.pct(sii, 1)}</p>
                </div>
                <div className="space-y-1">
                  <StatusLabel severity={sii >= target ? "ok" : sii >= target - 0.1 ? "serious" : "critical"} variant="chip">
                    {sii >= target ? `At or above the ${F.pct(target, 0)} target` : `${F.pp(sii - target).replace("+", "")} below the ${F.pct(target, 0)} target`}
                  </StatusLabel>
                  <p className="text-caption text-fg-2">
                    {F.count(v.served)} of {F.count(v.orders)} handed over in time · {Object.entries(v.byChannel).map(([k, n]) => `${n} ${CHANNELS.find((c) => c.id === k)?.short.toLowerCase()}`).join(" · ")}
                  </p>
                </div>
              </>
            )}
          </section>

          {/* Minute by minute */}
          {v.state !== "future" && (
            <section aria-labelledby="iv-minutes">
              <div className="flex items-center justify-between gap-3">
                <h3 id="iv-minutes" className="text-headline text-fg">
                  Minute by minute
                </h3>
                <SourceBadges sources={["CTR", "CV"]} />
              </div>
              <p className="mt-0.5 text-label text-fg-2">
                Interval orders per minute, 10 minutes either side of the interval (shaded). The queue below shares the time axis.
              </p>
              <Legend className="mt-3" items={SERIES.map((s) => ({ key: s.key, label: s.label, color: s.color, kind: "line" }))} />
              <div className="mt-2">
                <SmallMultiples
                  columns={1}
                  syncCrosshair
                  panelHeight={96}
                  panels={[
                    {
                      key: "orders",
                      title: "Orders per minute",
                      render: (size, shp) => (
                        <LineChart
                          height={size.height}
                          x="linear"
                          series={SERIES.map((s) => ({ key: s.key, label: s.label, color: s.color, points: v.minutes.map((m) => ({ t: mod(ds, sh.day, m.t), v: m[s.key] })) }))}
                          shade={[{ from: mod(ds, sh.day, v.start), to: mod(ds, sh.day, v.end), label: "Interval" }]}
                          hoverT={shp.hoverT}
                          onHoverT={shp.setHoverT}
                          hideXLabels
                          legend={false}
                          zero
                          yFormat={(x) => F.count(x)}
                          xFormat={(m) => F.minuteOfDay(m)}
                          ariaLabel="Interval orders placed, ready and handed over per minute"
                        />
                      ),
                    },
                    {
                      key: "queue",
                      title: "Concession queue, people (CV preview)",
                      render: (size, shp) =>
                        v.queue.length ? (
                          <LineChart
                            height={size.height + 20}
                            x="linear"
                            series={[{ key: "q", label: "Queue", points: v.queue.map((q) => ({ t: mod(ds, sh.day, q.t), v: q.v })), color: "var(--viz-ord-3)" }]}
                            shade={[{ from: mod(ds, sh.day, v.start), to: mod(ds, sh.day, v.end) }]}
                            hoverT={shp.hoverT}
                            onHoverT={shp.setHoverT}
                            legend={false}
                            area
                            zero
                            yFormat={qFmt}
                            xFormat={(m) => F.minuteOfDay(m)}
                            ariaLabel="Concession queue length during the interval window"
                          />
                        ) : (
                          <p className="py-6 text-label text-fg-2">No camera reading for this window.</p>
                        ),
                    },
                  ]}
                />
              </div>
            </section>
          )}

          {/* Late orders and staff */}
          <section>
            <Tabs
              idBase="iv-tabs"
              label="Interval detail"
              value={tab}
              onChange={setTab}
              tabs={[
                { value: "late", label: "Late orders", count: v.late.length },
                { value: "staff", label: "Staff on shift" },
              ]}
            />
            <TabPanel idBase="iv-tabs" value={tab} className="pt-3">
              {tab === "late" ? (
                v.late.length === 0 ? (
                  <div className="flex items-center gap-3 rounded-md bg-surface-muted px-4 py-4">
                    <CircleCheck size={20} strokeWidth={1.75} aria-hidden className="text-success" />
                    <p className="text-label text-fg">{v.state === "future" ? "Nothing to report until the interval starts." : "Every interval order was handed over before the lights went down."}</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-hairline">
                    {v.late.map((o) => (
                      <li key={o.id} className="flex items-start gap-3 py-2.5">
                        <span className="w-16 shrink-0 text-label text-fg tnum">{o.token}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-label text-fg" title={o.items}>
                            {o.items}
                          </span>
                          <span className="block text-caption text-fg-2">
                            {o.channel} · {o.reason}: {o.detail}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          {o.lateMs != null ? (
                            <span className="inline-flex items-center gap-1 text-label font-semibold text-danger tnum">
                              <TriangleAlert size={16} strokeWidth={1.75} aria-hidden />+{F.mss(o.lateMs)}
                            </span>
                          ) : (
                            <Badge tone="outline">Open</Badge>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 rounded-md bg-surface-muted px-4 py-3">
                    <Users size={20} strokeWidth={1.75} aria-hidden className="text-fg-2" />
                    <p className="text-label text-fg">
                      {staff?.counter} counter staff and {staff?.runners} runner{staff?.runners === 1 ? "" : "s"} rostered at {F.clock(v.start)}
                      {ds.shortStaffedDays.includes(sh.day) && <span className="text-fg-2"> · short-staffed day</span>}
                    </p>
                  </div>
                  <ul className="divide-y divide-hairline">
                    {RUNNERS.map((r, i) => {
                      const on = staff != null && i < staff.runners;
                      const trips = v.runnerTrips[r.id] ?? 0;
                      return (
                        <li key={r.id} className={cn("flex items-center gap-3 py-2.5", !on && !trips && "opacity-60")}>
                          <span className="flex size-8 items-center justify-center rounded-full bg-tonal text-label text-fg">{r.name[0]}</span>
                          <span className="flex-1 text-label text-fg">{r.name}</span>
                          <span className="text-label text-fg-2 tnum">{trips ? `${trips} seat deliver${trips === 1 ? "y" : "ies"}` : on ? "On shift, no deliveries" : "Off shift"}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </TabPanel>
          </section>
          <p className="text-caption text-fg-2">
            {movieShort(sh.movieId)} on {screenName(sh.screen)}: interval at {F.clock(v.start)}, {F.minutesLabel((v.end - v.start) / MIN_MS)} long{sh.source === "override" ? " (local override)" : " (box-office timing)"}. Queue figures are a CV preview, not measurements.
          </p>
        </div>
      )}
    </Drawer>
  );
}
export default IntervalDrawer;
