/* Trend mode (plan §4.6): 1–3 metrics as stacked panels on one shared time axis, each with its
   own y scale and one crosshair, compare-period ghosts. "Index to 100" merges them onto one
   axis as indexed lines. This is the replacement for the banned dual-axis chart. */
import { useMemo, useState } from "react";
import { Legend, LineChart, SmallMultiples, slotColor, trendTakeaway, type LegendItem } from "../../charts";
import { DataTable, type Column } from "../../ui";
import { computeSeries, useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { getMetric } from "../../metrics/registry";
import type { MetricDef, SeriesResult, TimeGrain } from "../../metrics/types";
import { alignedScales } from "../footfall/align";
import { grainNoun, metricName } from "./catalog";
import { coMovement, seriesR } from "./insight";
import { CanvasCard, CanvasHeader, DataCard, InsightStrip, type HeadProps } from "./Canvas";
import type { ExState } from "./url";

export interface TrendViewProps {
  s: ExState;
  head: HeadProps;
  grain: TimeGrain;
}

function tickFor(def: MetricDef, max: number): (v: number) => string {
  switch (def.unit) {
    case "inr":
      return F.tickFormatter("inr", max);
    case "count":
      return F.tickFormatter("count", max);
    case "pct":
      return F.tickFormatter("pct", max);
    case "duration":
      return F.tickFormatter("duration", max);
    case "rating":
      return F.tickFormatter("rating", max);
    default:
      return (v) => def.format(v);
  }
}

function timeLabel(g: TimeGrain, t: number): string {
  if (g === "hour") return `${F.dateWithDay(t)} ${F.clock(t)}`;
  if (g === "week") return `w/c ${F.dateShort(t)}`;
  return F.dateWithDay(t);
}

interface Row {
  t: number;
  vals: (number | null)[];
  cmp: (number | null)[];
}

export function TrendView({ s, head, grain }: TrendViewProps) {
  const d = useAdminData();
  const ids = s.ms;
  const defs = ids.map((id) => getMetric(id));
  const indexed = s.opts.includes("index") && ids.length > 1;
  const [hoverT, setHoverT] = useState<number | null>(null);

  const idsKey = ids.join(",");
  const series: SeriesResult[] = useMemo(
    () => (idsKey ? idsKey.split(",") : []).map((id) => computeSeries(d, id, grain)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d.ctx, d.filters, d.compare, idsKey, grain],
  );
  // The store label reads "vs 17 Oct – 13 Nov"; charts add their own "vs".
  const compareLabel = d.compare && d.compareLabel ? d.compareLabel.replace(/^vs\s+/i, "") : null;
  const hasCompare = !indexed && series.some((r) => r.compare?.some((p) => p.v != null));

  /* ---- index to 100: each line divided by its first value ---- */
  const indexedSeries = useMemo(() => {
    if (!indexed) return null;
    return series.map((r) => {
      const base = r.points.find((p) => p.v != null && p.v !== 0)?.v ?? null;
      return { base, points: r.points.map((p) => ({ t: p.t, v: base != null && p.v != null ? (p.v / base) * 100 : null })) };
    });
  }, [indexed, series]);

  /* ---- insight ---- */
  const n = series[0]?.points.length ?? 0;
  const noun = grainNoun(grain === "hour" ? "hour" : grain === "week" ? "week" : "day", n);
  let lead: string;
  let detail: string | null = null;
  if (ids.length === 1) {
    lead = `${metricName(ids[0])}: ${trendTakeaway({ points: series[0].points, compare: series[0].compare, periodLabel: compareLabel ?? undefined, weekdays: grain === "day", mode: defs[0].additive ? "sum" : "mean" })}.`;
  } else {
    const pairs: { a: number; b: number; r: number; n: number }[] = [];
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const rr = seriesR(series[i].points.map((p) => p.v), series[j].points.map((p) => p.v));
        if (rr) pairs.push({ a: i, b: j, ...rr });
      }
    pairs.sort((p, q) => Math.abs(q.r) - Math.abs(p.r));
    if (pairs.length) {
      const top = pairs[0];
      lead = `${coMovement(metricName(ids[top.a]), metricName(ids[top.b]), top.r, top.n, noun)}.`;
      if (pairs.length > 1) {
        const low = pairs[pairs.length - 1];
        detail = `${coMovement(metricName(ids[low.a]), metricName(ids[low.b]), low.r, low.n, noun)}.`;
      }
    } else lead = "Too few points to compare these lines.";
    if (indexed && indexedSeries) {
      const ends = indexedSeries.map((r, i) => ({ i, v: [...r.points].reverse().find((p) => p.v != null)?.v ?? null })).filter((e) => e.v != null);
      if (ends.length) {
        const best = ends.reduce((a, b) => (b.v! > a.v! ? b : a));
        detail = `${detail ? `${detail} ` : ""}${metricName(ids[best.i])} ends highest against its start (${Math.round(best.v!)}).`;
      }
    }
  }

  /* ---- legend ---- */
  const legendItems: LegendItem[] = ids.map((id, i) => ({ key: id, label: metricName(id), color: slotColor(i + 1), kind: "line" as const }));
  if (hasCompare && compareLabel) legendItems.push({ key: "ghost", label: `vs ${compareLabel}`, color: "var(--viz-ghost)", kind: "ghost" });

  /* ---- aligned scales so the stacked panels share one left edge ---- */
  const scales = useMemo(
    () =>
      alignedScales(
        series.map((r, i) => {
          const vals = r.points.map((p) => p.v);
          const extra = hasCompare ? (r.compare ?? []).map((p) => p.v).filter((v): v is number => v != null) : [];
          const max = Math.max(0, ...vals.filter((v): v is number => v != null), ...extra);
          return { values: vals, extra, format: tickFor(defs[i], max) };
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, hasCompare],
  );

  const panelH = ids.length === 1 ? 320 : ids.length === 2 ? 200 : 164;

  const chart = indexed ? (
    <LineChart
      height={380}
      series={indexedSeries!.map((r, i) => ({ key: ids[i], label: metricName(ids[i]), points: r.points, color: slotColor(i + 1) }))}
      yFormat={(v) => Math.round(v).toString()}
      target={100}
      targetLabel="Start"
      legend={false}
      ariaLabel={`${ids.map((id) => metricName(id)).join(", ")} indexed to 100 at the start of the range`}
    />
  ) : (
    <SmallMultiples
      columns={1}
      panelHeight={0}
      panels={ids.map((id, i) => ({
        key: id,
        title: metricName(id),
        render: () => (
          <LineChart
            height={panelH + (i === ids.length - 1 ? 24 : 0)}
            series={[
              ...(hasCompare && series[i].compare ? [{ key: `${id}-cmp`, label: compareLabel ?? "Comparison", points: series[i].compare!, ghost: true }] : []),
              { key: id, label: metricName(id), points: series[i].points, color: slotColor(i + 1) },
            ]}
            yFormat={(v) => defs[i].format(v)}
            yTickFormat={scales[i].tickFormat}
            yDomain={scales[i].domain}
            target={defs[i].target?.(d.ctx.settings)}
            hideXLabels={i < ids.length - 1}
            legend={false}
            area={ids.length === 1}
            hoverT={hoverT}
            onHoverT={setHoverT}
            compareLabel={compareLabel ?? undefined}
            ariaLabel={`${metricName(id)} by ${grain}`}
          />
        ),
      }))}
    />
  );

  /* ---- table ---- */
  const rows: Row[] = (series[0]?.points ?? []).map((p, k) => ({
    t: p.t,
    vals: series.map((r) => r.points[k]?.v ?? null),
    cmp: series.map((r) => r.compare?.[k]?.v ?? null),
  }));
  const cols: Column<Row>[] = [
    { key: "t", header: grain === "hour" ? "Hour" : grain === "week" ? "Week" : "Day", sticky: true, value: (r) => r.t, format: (_v, r) => timeLabel(grain, r.t) },
    ...ids.flatMap((id, i) => {
      const def = defs[i];
      const main: Column<Row> = { key: `v${i}`, header: metricName(id), numeric: true, width: "10rem", value: (r) => r.vals[i], format: (v) => def.format(Number(v)) };
      if (!hasCompare) return [main];
      const cmp: Column<Row> = { key: `c${i}`, header: `${metricName(id, true)}, comparison`, numeric: true, width: "10rem", value: (r) => r.cmp[i], format: (v) => def.format(Number(v)), defaultHidden: ids.length > 1 };
      return [main, cmp];
    }),
  ];

  const venueWide = defs.some((x) => x.venueWide);
  return (
    <>
      <CanvasCard>
        <CanvasHeader head={head} n={`${n.toLocaleString("en-IN")} ${noun}`} />
        {legendItems.length > 1 && (
          <div className="mt-3">
            <Legend items={legendItems} />
          </div>
        )}
        <div className="mt-4">{chart}</div>
        <InsightStrip
          lead={lead}
          detail={detail}
          hint={
            indexed
              ? "Each line is divided by its first value, so 120 means 20% above where it started. Moving together is not cause."
              : ids.length > 1
                ? "Each panel keeps its own scale; the crosshair is shared. Moving together is not cause."
                : "Add a second or third metric to see whether they move together."
          }
        />
        {venueWide && <p className="mt-3 text-caption text-fg-2">Camera metrics are venue-wide; screen and film filters don't narrow them.</p>}
      </CanvasCard>
      <DataCard title="Data" note={`One row per ${grainNoun(grain === "hour" ? "hour" : grain === "week" ? "week" : "day", 1)}`}>
        <DataTable<Row> label="Trend data" rows={rows} columns={cols} rowKey={(r) => String(r.t)} defaultSort={{ key: "t", dir: "asc" }} maxHeight="30rem" csvFilename={`explore-trend-${ids.join("-")}`} />
      </DataCard>
    </>
  );
}
