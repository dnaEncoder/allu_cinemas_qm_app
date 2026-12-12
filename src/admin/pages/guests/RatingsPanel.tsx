/* Ratings (plan §4.5): 1★–5★ as a diverging stacked bar centred on 3★, per film or per week, then the
   reasons behind ratings of 2★ or lower as ranked bars. Star counts come from the guest pass
   (model.ts) under the same rules as the `rating` metric, so their mean is the tile's average. */
import { BarChart } from "../../charts";
import { Panel } from "../../ui";
import { movieShort } from "../../data/entities";
import { useAdminData, useMetrics } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { useGlobalParams, usePageParam } from "../../state/filters";
import { Segmented } from "../overview/common/Segmented";
import { REASONS, useSliceScan, type StarCounts } from "./model";
import { RatingsDiverging, type RatingRow } from "./RatingsDiverging";
import { STAR_LABEL } from "./stars";
import { plural, useWalkupEmpty, vsText } from "./shared";

type By = "film" | "time";
const total = (c: StarCounts) => c.reduce((a, b) => a + b, 0);

export function RatingsPanel() {
  const { ds, filters, compare, compareLabel } = useAdminData();
  const [params, update] = useGlobalParams();
  const walkup = useWalkupEmpty();
  const scan = useSliceScan();
  const prev = useSliceScan(true);
  const [rating, low] = useMetrics(["rating", "low_rating_share"], { noSpark: true });
  const [raw, setBy] = usePageParam("gu.rby", "film");
  // Time rows: days up to two weeks, calendar weeks beyond; a single day has films only.
  const len = Math.min(filters.to, ds.today) - filters.from + 1;
  const daily = len <= 14;
  const by: By = raw === "time" && len > 1 ? "time" : "film";
  const timeWord = daily ? "day" : "week";
  const byOpts: { value: By; label: string }[] = [
    { value: "film", label: "By film" },
    { value: "time", label: daily ? "By day" : "By week" },
  ];

  const end = Math.min(filters.to, ds.today);
  let rows: RatingRow[] = [];
  if (scan) {
    if (by === "film")
      rows = [...scan.starsByFilm.entries()]
        .filter(([, c]) => total(c) > 0)
        .sort((a, b) => total(b[1]) - total(a[1]))
        .map(([k, c]) => ({ key: k, label: movieShort(k === "earlier" ? null : k), counts: c }));
    else if (daily)
      rows = [...scan.starsByDay.entries()].sort((a, b) => a[0] - b[0]).map(([d, c]) => ({ key: String(d), label: F.dateWithDay(ds.days[d]), counts: c }));
    else
      rows = [...scan.starsByWeek.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([w, c]) => {
          const from = Math.max(w, filters.from);
          const to = Math.min(w + 6, end);
          return { key: String(w), label: from === w && to === w + 6 ? `w/c ${F.dateShort(ds.days[w])}` : from === to ? F.dateShort(ds.days[from]) : `${F.dateShort(ds.days[from])} – ${F.dateShort(ds.days[to])}`, counts: c };
        });
  }
  const rated = scan ? total(scan.stars) : 0;
  const lowN = scan ? scan.stars[0] + scan.stars[1] : 0;
  const n = compare?.stackDays?.length ?? 1;
  const reasons = REASONS.map((r) => ({
    key: r.key,
    label: r.label,
    value: scan?.reasons[r.key] ?? 0,
    compare: prev && compare ? Math.round(prev.reasons[r.key] / n) : undefined,
    tone: r.key === "none" ? "muted" : undefined,
  }));
  const topReason = [...reasons].filter((r) => r.key !== "none").sort((a, b) => b.value - a.value)[0];
  const lowest = rows.length > 1 ? [...rows].filter((r) => total(r.counts) >= 20).sort((a, b) => lowShare(b) - lowShare(a))[0] : null;

  const takeaway = !rated
    ? "No rated app orders in this range"
    : `Average ${rating.display}${vsText(rating, compareLabel)}; ${low.display} of ratings are 2★ or lower${topReason && topReason.value ? `, most often for ${topReason.label.toLowerCase()} (${lowN < 10 ? `${topReason.value} of ${lowN}` : F.pct(topReason.value / lowN, 0)})` : ""}`;

  const activeFilm = params.m.length === 1 ? (params.m[0] ?? "earlier") : null;
  const onSelect = by === "film" ? (k: string) => update(activeFilm === k ? { m: [], s: [] } : { m: [k === "earlier" ? null : k], s: [] }) : undefined;

  return (
    <Panel
      span={6}
      id="guests-ratings"
      title="Ratings"
      takeaway={takeaway}
      sources={["APP"]}
      controls={len > 1 ? <Segmented label="Rows" value={by} onChange={(v) => setBy(v)} options={byOpts} /> : undefined}
      csv={() => ({
        filename: `guests-ratings-by-${by === "film" ? "film" : timeWord}`,
        rows: [[by === "film" ? "Film" : daily ? "Date" : "Week", "Ratings", ...STAR_LABEL], ...rows.map((r) => [r.label, total(r.counts), ...r.counts]), [], ["Low-rating reason", "Ratings ≤ 2★"], ...reasons.map((r) => [r.label, r.value])],
      })}
      footnote={
        <>
          {F.count(rated)} rated app {plural(rated, "order")}; bars are centred on the middle of 3★, gold left for 2★ and below, navy right for 4★ and up.
          {lowest && lowShare(lowest) > 0 ? ` ${lowest.label} draws the most low ratings (${F.pct(lowShare(lowest), 1)}).` : ""} Late includes slow orders flagged by the counter where the guest raised no issue.
          {by === "film" ? " Click a film to filter every page to it." : ""}
        </>
      }
      bodyHeight={420}
      {...walkup}
    >
      {({ tableView }) =>
        !rated ? (
          <p className="py-10 text-center text-label text-fg-2">No rated app orders in this range.</p>
        ) : (
          <div className="space-y-5">
            <RatingsDiverging rowHeader={by === "film" ? "Film" : daily ? "Day" : "Week"} rows={rows} tableView={tableView} onSelect={onSelect} ariaLabel={`Share of 1 to 5 star ratings by ${by === "film" ? "film" : timeWord}, centred on 3 stars`} />
            <div>
              <p className="mb-2 text-label text-fg-2">
                Why ratings were 2★ or lower <span className="tnum">({F.count(lowN)})</span>
              </p>
              <BarChart tableView={tableView} data={reasons} valueFormat={(v) => F.count(v)} sort="desc" valueLabel="Low ratings" compareLabel={compareLabel?.replace(/^vs /, "")} height={reasons.length * 30 + 8} ariaLabel="Ratings of 2 stars or lower by reason" />
            </div>
          </div>
        )
      }
    </Panel>
  );
}

function lowShare(r: RatingRow): number {
  const n = total(r.counts);
  return n ? (r.counts[0] + r.counts[1]) / n : 0;
}

