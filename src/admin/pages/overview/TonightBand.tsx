/* Overview · Tonight band (plan §4.1, §5.7): the one navy slab in the admin. Today's net sales as the
   hero figure against the usual for this weekday at this minute, five supporting live stats, a ticket
   perforation, and the strip of today's intervals (mirrors the counter's ShowStrip). It ticks with the
   app clock (every 15 s). Outside trading hours it reads "Closed" and shows yesterday's close. When the
   range excludes today it is replaced by a slim period summary on the plain surface (PeriodStrip). */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, Check, CircleDashed, Clock3, Minus, MoonStar, TriangleAlert, Users } from "lucide-react";
import { cn } from "@/lib/cn";
import { SourceBadges } from "../../ui";
import { slotColor } from "../../charts";
import * as F from "../../metrics/format";
import { useAdminData, useMetrics, useSeries } from "../../metrics/hooks";
import type { Delta, MetricValue } from "../../metrics/types";
import type { IntervalChip, TodayView } from "./common/live";
import { useToday } from "./common/live";
import { useAdminHref } from "./common/links";

function HeroDelta({ delta, label }: { delta: Delta | null; label?: string | null }) {
  if (!delta || delta.cur == null || delta.prev == null) return <span className="text-label text-on-hero-2">No comparison yet</span>;
  const Icon = delta.noChange ? Minus : delta.dir === "up" ? ArrowUpRight : ArrowDownRight;
  const rel = delta.rel != null && !delta.noChange ? `${delta.rel > 0 ? "+" : F.MINUS}${Math.abs(delta.rel * 100).toFixed(0)}%` : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 text-label">
      <span className="inline-flex items-center gap-0.5 font-semibold text-on-hero tnum">
        <Icon size={16} strokeWidth={1.75} aria-hidden className="text-hero-accent" />
        <span className="sr-only">{delta.dir === "up" ? "Up" : delta.dir === "down" ? "Down" : ""}</span>
        {delta.noChange ? "No change" : (rel ?? delta.text)}
      </span>
      {label && <span className="text-on-hero-2">{label}</span>}
    </span>
  );
}

function Stat({ label, value, sub, to, sources }: { label: string; value: string; sub: React.ReactNode; to?: string; sources?: ("APP" | "CTR" | "BO" | "CV")[] }) {
  const body = (
    <>
      <span className="block text-label whitespace-nowrap text-on-hero-2">{label}</span>
      <span className="mt-1 block adm-figure-sm text-on-hero">{value}</span>
      <span className="mt-1 block text-caption text-on-hero-2">{sub}</span>
      {sources?.includes("CV") && <span className="mt-1.5 inline-block rounded-full border border-dashed border-on-hero-2/60 px-1.5 text-caption leading-4 text-on-hero-2">CV preview</span>}
    </>
  );
  return to ? (
    <Link to={to} className="block min-w-0 rounded-sm px-3 py-2 -mx-3 -my-2 outline-offset-2 transition-colors hover:bg-on-hero/6">
      {body}
    </Link>
  ) : (
    <div className="min-w-0">{body}</div>
  );
}

function smallDelta(m: MetricValue): React.ReactNode {
  const d = m.delta;
  if (!d || d.cur == null || d.prev == null) return "No comparison";
  if (d.noChange) return "As usual";
  const Icon = d.dir === "up" ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5 tnum">
      <Icon size={16} strokeWidth={1.75} aria-hidden className="text-hero-accent" />
      {d.text.replace(/ \(.*\)$/, "")} vs usual
    </span>
  );
}

function ChipIcon({ c }: { c: IntervalChip }) {
  if (c.state === "done") {
    if (c.served == null) return <Minus size={16} strokeWidth={1.75} aria-hidden className="text-on-hero-2" />;
    return c.served >= 0.95 ? <Check size={16} strokeWidth={1.75} aria-hidden className="text-hero-accent" /> : <TriangleAlert size={16} strokeWidth={1.75} aria-hidden className="text-hero-accent" />;
  }
  if (c.state === "live") return <span aria-hidden className="relative flex size-2.5"><span className="absolute inset-0 rounded-full bg-success opacity-60 animate-ping motion-reduce:animate-none" /><span className="relative size-2.5 rounded-full bg-success" /></span>;
  if (c.state === "next") return <Clock3 size={16} strokeWidth={1.75} aria-hidden className="text-hero-accent" />;
  return <CircleDashed size={16} strokeWidth={1.75} aria-hidden className="text-on-hero-2" />;
}

function chipText(c: IntervalChip, now: number): { main: string; aria: string } {
  const time = F.clock(c.start);
  if (c.state === "cancelled") return { main: "Cancelled", aria: `${time}, cancelled` };
  if (c.state === "done") return c.served == null ? { main: "No orders", aria: `${time}, no interval orders` } : { main: F.pct(c.served, 0), aria: `${time}, ${F.pct(c.served, 0)} served before the interval ended${c.missed ? `, ${c.missed} late` : ""}` };
  if (c.state === "live") return { main: c.served == null ? "Now" : `Now · ${F.pct(c.served, 0)}`, aria: `${time}, interval in progress` };
  const inMin = Math.round((c.start - now) / 60_000);
  if (c.state === "next") return { main: `in ${inMin < 60 ? `${inMin}m` : `${Math.floor(inMin / 60)}h ${inMin % 60}m`}`, aria: `${time}, next interval in ${inMin} minutes` };
  return { main: "Later", aria: `${time}, later today` };
}

function IntervalStrip({ t, onOpen }: { t: TodayView; onOpen: (showIdx: number) => void }) {
  const { ctx } = useAdminData();
  const ref = useRef<HTMLOListElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const focusIdx = t.intervals.findIndex((c) => c.state === "live" || c.state === "next");
  // Bring the live (or next) interval into view: the strip is wider than the band late in the day.
  useEffect(() => {
    const ol = ref.current;
    const li = focusIdx >= 0 ? (ol?.children[focusIdx] as HTMLElement | undefined) : undefined;
    if (ol && li) ol.scrollLeft = Math.max(0, li.offsetLeft - ol.clientWidth / 2 + li.clientWidth / 2);
  }, [focusIdx]);
  if (!t.intervals.length) return <p className="text-label text-on-hero-2">No shows today for these filters.</p>;
  return (
    <ol ref={ref} className="no-scrollbar -mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-1 " style={{ maskImage: `linear-gradient(to right, ${scrolled ? "transparent, black 1.5rem" : "black, black"}, black calc(100% - 2rem), transparent)` }} onScroll={(e) => setScrolled(e.currentTarget.scrollLeft > 4)} aria-label="Today's intervals">
      {t.intervals.map((c) => {
        const tx = chipText(c, ctx.now);
        return (
          <li key={c.showIdx} className="snap-start">
            <button
              type="button"
              onClick={() => onOpen(c.showIdx)}
              aria-label={`Screen ${c.screen} ${c.label} interval ${tx.aria}. Open interval`}
              className={cn(
                "flex h-14 min-w-30 flex-col justify-center rounded-sm border px-3 text-left transition-colors",
                c.state === "live" || c.state === "next" ? "border-hero-accent/60 bg-on-hero/8" : "border-on-hero/12 hover:bg-on-hero/6",
                c.state === "cancelled" && "opacity-60",
                c.state === "done" && "opacity-90",
              )}
            >
              <span className="flex items-center gap-1.5 text-caption whitespace-nowrap text-on-hero-2">
                <span aria-hidden className="size-2 rounded-full" style={{ background: slotColor(c.screen) }} />
                S{c.screen} · {F.clock(c.start)}
              </span>
              <span className={cn("mt-0.5 flex items-center gap-1.5 text-label whitespace-nowrap text-on-hero tnum", c.state === "cancelled" && "line-through")}>
                <ChipIcon c={c} />
                {tx.main}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function TonightBand({ onOpenInterval }: { onOpenInterval: (showIdx: number) => void }) {
  const { ds, ctx } = useAdminData();
  const href = useAdminHref();
  const closed = ctx.nowMin < 600 || ctx.nowMin >= 26 * 60;
  const t = useToday(closed ? ds.today - (ctx.nowMin < 600 ? 1 : 0) : undefined);
  const m = t.metrics;
  const weekday = F.WEEKDAY_LONG[ds.weekday[t.today]];
  const usualLabel = closed ? t.compareText : `vs usual ${weekday} to ${F.clock(ctx.now)}`;
  const todayLink = (path: string) => href(path, undefined, { r: "today" });

  return (
    <section aria-labelledby="tonight-title" className="relative overflow-hidden rounded-lg border border-hero-hairline bg-hero text-on-hero shadow-raised ticket-notch-y" style={{ ["--notch-y" as string]: "calc(100% - 5.25rem)", ["--notch" as string]: "10px" }}>
      <div className="px-6 pt-5 pb-6">
        <div className="flex items-center justify-between gap-4">
          <h2 id="tonight-title" className="text-overline text-on-hero-2">
            {closed ? (ctx.nowMin < 600 ? `Closed · yesterday's close (${F.dateWithDay(ds.days[t.today])})` : "Closed for the night") : "Tonight"}
          </h2>
          {closed ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-on-hero/10 px-3 py-1 text-label text-on-hero">
              <MoonStar size={16} strokeWidth={1.75} aria-hidden className="text-hero-accent" />
              Closed{t.firstShow && ctx.nowMin < 600 ? ` · first show ${F.clock(ds.shows[ds.index.showsByDayStart[ds.today]]?.startAt ?? t.firstShow)}` : ""}
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full bg-on-hero/10 px-3 py-1 text-label font-semibold text-on-hero" aria-label={`Live, ${F.clock(ctx.now)}`}>
              <span aria-hidden className="relative flex size-2">
                <span className="absolute inset-0 rounded-full bg-success opacity-60 animate-ping motion-reduce:animate-none" />
                <span className="relative size-2 rounded-full bg-success" />
              </span>
              LIVE <span className="font-medium tnum text-on-hero-2">{F.clock(ctx.now)}</span>
            </span>
          )}
        </div>

        <div className="mt-3 grid grid-cols-12 items-end gap-x-6 gap-y-4">
          <div className="col-span-12 min-w-0 xl:col-span-4">
            <Link to={todayLink("/admin/sales")} className="group block rounded-sm outline-offset-4">
              <span className="flex items-center gap-2 text-label text-on-hero-2">
                Net sales {closed ? "yesterday" : "today"}
                <SourceBadges sources={["APP", "CTR"]} className="opacity-80 [&_*]:border-on-hero/30 [&_*]:text-on-hero-2" />
              </span>
              <span className="mt-1 block adm-figure-hero text-on-hero">{m.net_sales.value != null ? F.inr(m.net_sales.value) : F.DASH}</span>
            </Link>
            <div className="mt-1.5">
              <HeroDelta delta={m.net_sales.delta} label={usualLabel} />
            </div>
          </div>
          <div className="col-span-12 grid grid-cols-5 gap-x-6 gap-y-4 xl:col-span-8">
            <Stat label="Orders" value={m.orders.display} sub={smallDelta(m.orders)} to={todayLink("/admin/sales")} />
            <Stat label="Spend per head" value={m.sph.display} sub={smallDelta(m.sph)} to={todayLink("/admin/sales")} />
            {closed ? (
              <Stat label="Served in interval" value={m.served_in_interval.display} sub={smallDelta(m.served_in_interval)} to={todayLink("/admin/operations")} />
            ) : (
              <Stat
                label="Open orders"
                value={F.count(t.open.open)}
                sub={
                  t.open.late ? (
                    <span className="inline-flex items-center gap-1">
                      <TriangleAlert size={16} strokeWidth={1.75} aria-hidden className="text-hero-accent" />
                      {t.open.late} late by counter rules
                    </span>
                  ) : (
                    "None late"
                  )
                }
                to={todayLink("/admin/operations")}
              />
            )}
            {closed ? (
              <Stat label="Strike rate" value={m.strike_rate.display} sub={smallDelta(m.strike_rate)} />
            ) : (
              <Stat
                label="Queue now"
                sources={["CV"]}
                value={t.queue ? (t.queue.len < 0.5 ? "No queue" : `${Math.round(t.queue.len)} ${Math.round(t.queue.len) === 1 ? "person" : "people"}`) : F.DASH}
                sub={
                  t.queue ? (
                    <span className="inline-flex items-center gap-1 tnum">
                      <Users size={16} strokeWidth={1.75} aria-hidden className="text-on-hero-2" />
                      {t.queue.len >= 0.5 && <>wait {F.mss(t.queue.waitMs)} · </>}
                      {t.queue.usual != null && <>{t.queue.len > t.queue.usual * 1.25 + 1 ? `above usual (${Math.round(t.queue.usual)})` : t.queue.len < t.queue.usual * 0.75 - 1 ? `below usual (${Math.round(t.queue.usual)})` : "as usual"}</>}
                    </span>
                  ) : (
                    "No camera reading yet"
                  )
                }
                to={todayLink("/admin/footfall")}
              />
            )}
            {closed ? (
              <Stat label="AOV" value={m.aov.display} sub={smallDelta(m.aov)} />
            ) : t.current ? (
              <Stat
                label="Interval now"
                value={`S${t.current.screen} · ${t.current.label}`}
                sub={`ends ${F.clock(t.current.end)} · ${t.current.orders} order${t.current.orders === 1 ? "" : "s"} so far`}
              />
            ) : t.next ? (
              <Stat label="Next interval" value={`S${t.next.screen} · ${t.next.label.split(" · ")[1]} in ${t.next.inMin}m`} sub={`expect ~${t.next.expected} orders · ${t.next.preorders} pre-ordered`} />
            ) : (
              <Stat label="Next interval" value="None left" sub="Every interval today is done" />
            )}
          </div>
        </div>
      </div>

      <div aria-hidden className="mx-3 border-t-2 border-dashed border-on-hero/15" />
      <div className="flex h-21 items-center gap-4 px-6">
        <span className="shrink-0 text-overline text-on-hero-2">{closed ? "Intervals" : "Today's intervals"}</span>
        <div className="min-w-0 flex-1">
          <IntervalStrip t={t} onOpen={onOpenInterval} />
        </div>
      </div>
    </section>
  );
}

/** Range excludes today: a slim summary on the plain surface (no navy slab). */
export function PeriodStrip() {
  const { ds, range, filters, compareLabel } = useAdminData();
  const [net, orders, admits, sph] = useMetrics(["net_sales", "orders", "admits", "sph"], { noSpark: true });
  const daily = useSeries("net_sales", "day", { noCompare: true });
  const best = daily.points.reduce<{ t: number; v: number } | null>((a, p) => (p.v != null && (!a || p.v > a.v) ? { t: p.t, v: p.v } : a), null);
  const days = range.to - range.from + 1;
  return (
    <section aria-label="Period summary" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-md border border-hairline bg-surface px-5 py-3.5 shadow-raised">
      <span className="text-overline text-fg-2">Period summary</span>
      <span className="text-label text-fg">
        {F.dateRange(ds.days[filters.from], ds.days[filters.to])} · {days} day{days === 1 ? "" : "s"}
      </span>
      <span className="text-label text-fg-2">
        <span className="font-semibold text-fg tnum">{net.display}</span> net sales
      </span>
      <span className="text-label text-fg-2">
        <span className="font-semibold text-fg tnum">{orders.display}</span> orders
      </span>
      <span className="text-label text-fg-2">
        <span className="font-semibold text-fg tnum">{admits.display}</span> admits
      </span>
      <span className="text-label text-fg-2">
        SPH <span className="font-semibold text-fg tnum">{sph.display}</span>
      </span>
      {best && days > 1 && (
        <span className="text-label text-fg-2">
          Best day <span className="font-semibold text-fg">{F.dateWithDay(best.t)}</span> <span className="tnum">{F.inrCompact(best.v)}</span>
        </span>
      )}
      {compareLabel && <span className="ml-auto text-caption text-fg-2">Deltas below compare {compareLabel.replace(/^vs /, "")}</span>}
    </section>
  );
}
