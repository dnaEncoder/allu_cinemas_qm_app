/* Day or week summary drawer, opened from an Explore point (plan §4.6 "day summary"). */
import { useMemo } from "react";
import { CalendarDays } from "lucide-react";
import { BarChart } from "../../charts";
import { Drawer, SourceBadges } from "../../ui";
import { computeBreakdown, computeMetrics, useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { getMetric } from "../../metrics/registry";

const FIGURES = ["net_sales", "orders", "aov", "admits", "sph", "occupancy", "served_in_interval", "fulfil_time_p90", "rating", "footfall"];

export function SliceDrawer({ slice, onClose }: { slice: { grain: "day" | "week"; key: string } | null; onClose: () => void }) {
  const d = useAdminData();
  const range = useMemo(() => {
    if (!slice) return null;
    const from = Math.max(0, Number(slice.key));
    const to = slice.grain === "week" ? Math.min(from + 6, d.ds.today) : from;
    return { from, to };
  }, [slice, d.ds.today]);

  const figures = useMemo(() => (range ? computeMetrics(d, FIGURES, { filters: { from: range.from, to: range.to, stackDays: undefined }, noCompare: true, noSpark: true }) : []), [d, range]);
  const hourly = useMemo(
    () => (range ? computeBreakdown(d, "net_sales", "hourOfDay", { filters: { from: range.from, to: range.to, stackDays: undefined }, noCompare: true, sort: "natural" }) : []),
    [d, range],
  );

  const title = !range ? "" : slice?.grain === "week" ? `Week of ${F.dateShort(d.ds.days[range.from])}` : F.dateWithDay(d.ds.days[range.from]);
  const isToday = range ? range.to >= d.ds.today : false;
  return (
    <Drawer
      open={!!slice}
      onClose={onClose}
      title={title}
      subtitle={range ? `${slice?.grain === "week" ? F.dateRange(d.ds.days[range.from], d.ds.days[range.to]) : "Whole trading day"}${isToday ? ", up to now" : ""} · all screens and films in your filters` : undefined}
      leading={
        <span className="flex size-10 items-center justify-center rounded-sm bg-tonal text-fg-2">
          <CalendarDays size={20} strokeWidth={1.75} aria-hidden />
        </span>
      }
      width={480}
    >
      <dl className="grid grid-cols-2 gap-2">
        {figures.map((m) => {
          const def = getMetric(m.id);
          return (
            <div key={m.id} className="min-w-0 rounded-xs border border-hairline px-3 py-2.5">
              <dt className="flex items-center justify-between gap-1.5 text-caption text-fg-2">
                <span className="truncate">{def.short ?? def.name}</span>
                <SourceBadges sources={def.sources} dataOnly />
              </dt>
              <dd className="tnum mt-0.5 text-title-3 text-fg">{m.na ?? m.display}</dd>
            </div>
          );
        })}
      </dl>
      <h3 className="mt-6 mb-2 text-headline text-fg">Net sales by hour</h3>
      <BarChart
        data={hourly.map((r) => ({ key: r.key, label: r.label, value: r.value }))}
        orientation="v"
        valueFormat={(v) => F.inr(v)}
        tickFormat={F.tickFormatter("inr", Math.max(0, ...hourly.map((r) => r.value ?? 0)))}
        sort="none"
        height={200}
        valueLabel="Net sales"
        ariaLabel="Net sales by hour of the day"
      />
      <p className="mt-2 text-caption text-fg-2">Footfall is simulated camera data (CV preview).</p>
    </Drawer>
  );
}
