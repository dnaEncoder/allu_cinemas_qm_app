/* Retention (plan §4.5): first-order cohort heatmap, and new vs returning guests per period with the
   repeat rate on its own panel underneath (two panels, one time axis, no dual axis). */
import { Heatmap, LineChart, StackedBar } from "../../charts";
import { DeltaText, Panel } from "../../ui";
import { weekStartOf } from "../../data/calendar";
import { useAdminData, useMetrics, useSeries } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { useAdminHref } from "../overview/common/links";
import { COHORT_FLOOR, useCohorts } from "./model";
import { bucketGrain, grainNoun, useWalkupEmpty, vsText } from "./shared";

/* ---------------- cohorts ---------------- */

export function CohortPanel() {
  const { ds } = useAdminData();
  const href = useAdminHref();
  const walkup = useWalkupEmpty();
  const grid = useCohorts();
  const m = grid.colMeans;
  const firstK = m.findIndex((v) => v != null);
  const laterK = m[3] != null ? 3 : m.reduce<number>((acc, v, i) => (v != null ? i : acc), -1);
  const takeaway =
    firstK !== 0 || m[0] == null
      ? "Too few complete weeks after a first order to read retention yet"
      : `On average ${F.pct(m[0], 0)} of new guests order again the week after their first order${laterK > 0 ? `; ${F.pct(m[laterK]!, 0)} still do in week ${laterK + 1}` : ""}`;
  const rows = grid.rows.map((r) => ({ key: r.key, label: `${r.label} · ${F.count(r.size)}` }));
  const total = grid.rows.reduce((a, r) => a + r.size, 0);
  const vals = grid.cells.map((c) => c.value).filter((v): v is number => v != null);
  return (
    <Panel
      span={7}
      id="guests-cohorts"
      title="Retention by first-order week"
      takeaway={takeaway}
      sources={["APP"]}
      exploreHref={href("/admin/explore", { "ex.mode": "trend", "ex.m": "repeat_rate" })}
      csv={() => ({
        filename: "guests-retention-cohorts",
        rows: [["First-order week", "New guests", ...grid.cols.map((c) => c.label)], ...grid.rows.map((r) => [ds.days[Number(r.key)], r.size, ...grid.cols.map((c) => grid.cells.find((x) => x.row === r.key && x.col === c.key)?.value ?? null)])],
      })}
      footnote={`The latest first-order weeks up to the range end, so a short range still shows several. Rows: the week of a guest's first app order, with how many new guests it holds (${F.count(total)} in all). Cells: the share who ordered again in each later week. Hatched cells haven't happened yet. Cohorts start from ${F.dateShort(ds.days[Math.min(ds.today, COHORT_FLOOR)])}, since earlier "first" orders are mostly existing guests first seen by the history.`}
      bodyHeight={330}
      {...walkup}
    >
      {({ tableView }) =>
        rows.length ? (
          <Heatmap
            tableView={tableView}
            rows={rows}
            cols={grid.cols}
            cells={grid.cells}
            scale="seq-a"
            domain={[0, Math.max(0.05, ...vals)]}
            valueFormat={(v) => F.pct(v, 0)}
            legendLabel="Ordered again that week"
            rowHeight={rows.length <= 8 ? 38 : 32}
            ariaLabel="Share of each first-order week's new guests who ordered again, by weeks since the first order"
          />
        ) : (
          <p className="py-10 text-center text-label text-fg-2">No cohorts in this range yet.</p>
        )
      }
    </Panel>
  );
}

/* ---------------- new vs returning ---------------- */

export function NewReturningPanel() {
  const { ds, filters, compareLabel } = useAdminData();
  const walkup = useWalkupEmpty();
  const g = bucketGrain(filters, ds.today);
  const nw = useSeries("new_guests", g, { noCompare: true });
  const rt = useSeries("gu_returning_guests", g, { noCompare: true });
  const rr = useSeries("repeat_rate", g, { noCompare: true });
  const [active, fresh, repeat] = useMetrics(["active_guests", "new_guests", "repeat_rate"], { noSpark: true });

  const label = (t: number) => {
    if (g === "hour") {
      const h = new Date(t).getHours();
      return F.hourLabel(h < 10 ? h + 24 : h);
    }
    if (g === "day") return F.dateShort(t);
    return `w/c ${F.dateShort(t)}`;
  };
  const data = nw.points.map((p, i) => ({
    key: String(p.t),
    label: label(p.t),
    segments: [
      { seriesKey: "returning", value: rt.points[i]?.v ?? 0 },
      { seriesKey: "new", value: p.v ?? 0 },
    ],
  }));
  const a = active.value ?? 0;
  const n = fresh.value ?? 0;
  // The order history starts 90 days back: a range that reaches its first weeks sees existing guests "for the first time".
  const early = filters.from < COHORT_FLOOR;
  const takeaway = !a
    ? "No signed-in guests ordered in this range"
    : early
      ? `Repeat rate ${repeat.display}${vsText(repeat, compareLabel)}; ${F.pct(n / a, 0)} look new only because the order history starts ${F.dateShort(ds.days[0])}`
      : `${F.count(n)} of ${F.count(a)} active guests were new (${F.pct(n / a, 0)}); repeat rate ${repeat.display}${vsText(repeat, compareLabel)}`;
  const end = Math.min(filters.to, ds.today);
  const partial = g === "week" && (weekStartOf(ds.weekday, filters.from) !== filters.from || weekStartOf(ds.weekday, end) + 6 !== end);
  const per = grainNoun(g, 1);

  return (
    <Panel
      span={5}
      id="guests-new-returning"
      title="New vs returning"
      takeaway={takeaway}
      sources={["APP"]}
      csv={() => ({ filename: "guests-new-vs-returning", rows: [[per === "hour" ? "Hour" : per === "day" ? "Date" : "Week from", "Returning guests", "New guests", "Repeat rate"], ...nw.points.map((p, i) => [new Date(p.t).toISOString().slice(0, g === "hour" ? 16 : 10), rt.points[i]?.v ?? null, p.v, rr.points[i]?.v ?? null])] })}
      footnote={`Distinct guests each ${per}, so ${grainNoun(g)} don't add up to the range's active guests; each new guest counts once.${partial ? " Weeks run Monday to Sunday; the first or last bar covers part of a week." : ""} Repeat rate: active guests with orders on two or more days in the trailing 60 days.${early ? ` Guests are "new" the first time the history sees them, so the early weeks count existing guests as new.` : ""}`}
      bodyHeight={330}
      {...walkup}
    >
      {({ tableView }) => (
        <div className="space-y-4">
          <StackedBar
            tableView={tableView}
            data={data}
            series={[
              { key: "returning", label: "Returning", color: "var(--viz-1)" },
              { key: "new", label: "New", color: "var(--viz-2)" },
            ]}
            valueFormat={(v) => F.count(v)}
            height={180}
            ariaLabel={`Active guests per ${per}, returning and new`}
          />
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="text-label text-fg-2">Repeat rate</span>
              <span className="flex items-baseline gap-2">
                <span className="text-label font-semibold text-fg tnum">{repeat.display}</span>
                <DeltaText delta={repeat.delta} size="sm" hidePeriod />
              </span>
            </div>
            <LineChart tableView={tableView} height={110} series={[{ key: "rr", label: "Repeat rate", points: rr.points }]} yFormat={(v) => F.pct(v, 0)} xFormat={(t) => label(t)} legend={false} ariaLabel={`Repeat rate per ${per}`} />
          </div>
        </div>
      )}
    </Panel>
  );
}
