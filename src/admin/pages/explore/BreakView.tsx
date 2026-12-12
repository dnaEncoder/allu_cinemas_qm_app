/* Breakdown mode (plan §4.6): one metric across one dimension as ranked bars; with "compare
   segments" it becomes a dumbbell (this period vs comparison, weekdays vs weekends, app vs walk-up). */
import { useMemo } from "react";
import { BarChart3 } from "lucide-react";
import { BarChart, Dumbbell, leaderTakeaway, type BarDatum, type Dimension, type DumbbellRow } from "../../charts";
import { DataTable, type Column } from "../../ui";
import { computeBreakdown, useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { getMetric } from "../../metrics/registry";
import type { BreakdownRow, Filters, Grain } from "../../metrics/types";
import { grainNoun, metricName } from "./catalog";
import { CanvasCard, CanvasHeader, CanvasMessage, DataCard, InsightStrip, type HeadProps } from "./Canvas";
import type { ExState } from "./url";

export interface BreakViewProps {
  s: ExState;
  head: HeadProps;
  onOpen: (g: Grain, key: string) => void;
  canOpen: (g: Grain) => boolean;
}

const NATURAL: Grain[] = ["weekday", "hourOfDay", "dayPart", "week"];
const DIMENSION: Partial<Record<Grain, Dimension>> = { screen: "screen", movie: "movie", channel: "channel", payment: "payment" };

interface AbRow extends DumbbellRow {
  gap: number | null;
}

export function BreakView({ s, head, onOpen, canOpen }: BreakViewProps) {
  const d = useAdminData();
  const id = s.y!;
  const def = getMetric(id);
  const by = s.by;
  const noun = grainNoun(by);
  const natural = NATURAL.includes(by);
  // The store label reads "vs 17 Oct – 13 Nov"; charts add their own "vs".
  const cmpLabel = d.compareLabel ? d.compareLabel.replace(/^vs\s+/i, "") : "Comparison";

  /* ---- plain ranked rows (with the global comparison as ticks) ---- */
  const rows: BreakdownRow[] = useMemo(
    () => computeBreakdown(d, id, by, { sort: natural ? "natural" : "value" }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d.ctx, d.filters, d.compare, id, by, natural],
  );

  /* ---- A vs B ---- */
  const ab = useMemo((): { aLabel: string; bLabel: string; rows: AbRow[]; note: string | null } | null => {
    if (s.ab === "none") return null;
    const toAb = (a: Map<string, number | null>, b: Map<string, number | null>, labels: Map<string, string>): AbRow[] =>
      [...labels.entries()]
        .map(([key, label]) => {
          const av = a.get(key) ?? null;
          const bv = b.get(key) ?? null;
          return { key, label, a: av, b: bv, gap: av != null && bv != null ? bv - av : null };
        })
        .filter((r) => r.a != null || r.b != null);
    const run = (patch: Partial<Filters>, scale = 1) => {
      const r = computeBreakdown(d, id, by, { filters: patch, noCompare: true });
      return new Map(r.map((x) => [x.key, x.value == null ? null : def.additive ? x.value / scale : x.value]));
    };
    const labelsOf = (r: BreakdownRow[]) => new Map(r.map((x) => [x.key, x.label]));
    if (s.ab === "period") {
      if (!d.compare) return null;
      const a = new Map(rows.map((r) => [r.key, r.compare]));
      const b = new Map(rows.map((r) => [r.key, r.value]));
      return { aLabel: cmpLabel, bLabel: "This period", rows: toAb(a, b, labelsOf(rows)), note: null };
    }
    if (s.ab === "weekend") {
      const { from, to } = d.filters;
      const last = Math.min(to, d.ds.today);
      // Leave a part-finished today out unless it is the whole range.
      const days = [];
      for (let x = from; x <= last; x++) if (x < d.ds.today || from === last) days.push(x);
      const we = days.filter((x) => d.ds.weekday[x] === 0 || d.ds.weekday[x] === 6);
      const wd = days.filter((x) => !we.includes(x));
      if (!we.length || !wd.length) return { aLabel: "Mon–Fri", bLabel: "Sat–Sun", rows: [], note: "The range needs at least one weekday and one weekend day." };
      const a = run({ stackDays: wd }, wd.length);
      const b = run({ stackDays: we }, we.length);
      return {
        aLabel: def.additive ? "Mon–Fri, per day" : "Mon–Fri",
        bLabel: def.additive ? "Sat–Sun, per day" : "Sat–Sun",
        rows: toAb(a, b, labelsOf(rows)),
        note: `${wd.length} weekdays against ${we.length} weekend days${def.additive ? ", averaged per day so the two sides are comparable" : ""}${days.length < last - from + 1 ? "; today is left out until it finishes" : ""}.`,
      };
    }
    const a = run({ channels: ["app-seat", "app-pickup"] });
    const b = run({ channels: ["walkup"] });
    return { aLabel: "App", bLabel: "Walk-up", rows: toAb(a, b, labelsOf(rows)), note: d.filters.channels.length ? "The channel filter is set aside here: this view splits app from walk-up itself." : null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ab, d.ctx, d.filters, d.compare, id, by, rows]);

  const valued = rows.filter((r) => r.value != null);
  const empty = ab ? ab.rows.length === 0 : valued.length === 0;
  const clickable = canOpen(by);

  /* ---- insight ---- */
  let lead = "";
  let detail: string | null = null;
  if (ab && ab.rows.length) {
    const both = ab.rows.filter((r) => r.gap != null);
    const higher = both.filter((r) => r.gap! > 0).length;
    const big = both.reduce<AbRow | null>((m, r) => (!m || Math.abs(r.gap!) > Math.abs(m.gap!) ? r : m), null);
    lead = `${ab.bLabel.split(",")[0]} is higher for ${higher} of ${both.length} ${noun}.`;
    if (big) detail = `The biggest gap is ${big.label}: ${def.format(big.b!)} against ${def.format(big.a!)} (${gapText(big.gap!)}).`;
  } else if (valued.length) {
    const sorted = [...valued].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    if (def.additive) {
      lead = `${leaderTakeaway(valued, (v) => def.format(v), `all ${noun}`)}.`;
      const total = valued.reduce((t, r) => t + (r.value ?? 0), 0);
      if (sorted.length > 4 && total > 0) {
        const top3 = sorted.slice(0, 3).reduce((t, r) => t + (r.value ?? 0), 0);
        detail = `The top 3 ${noun} carry ${F.pct(top3 / total, 0)}.`;
      }
    } else {
      const hi = sorted[0];
      const lo = sorted[sorted.length - 1];
      lead = `Highest: ${hi.label} at ${def.format(hi.value!)}.`;
      if (lo !== hi) detail = `Lowest: ${lo.label} at ${def.format(lo.value!)}.`;
    }
  }

  function gapText(g: number): string {
    const sign = g < 0 ? F.MINUS : "+";
    if (def.unit === "pct") return `${sign}${Math.abs(g * 100).toFixed(1)}pp`;
    return `${sign}${def.format(Math.abs(g))}`;
  }

  /* ---- chart ---- */
  let chart;
  if (empty) chart = <CanvasMessage icon={BarChart3} title={ab?.note && !ab.rows.length ? ab.note : `No ${noun} with data in this slice`} body="Widen the date range or clear a filter." />;
  else if (ab)
    chart = (
      <div className="mt-4">
        <Dumbbell
          rows={ab.rows}
          aLabel={ab.aLabel}
          bLabel={ab.bLabel}
          format={(v) => def.format(v)}
          deltaFormat={gapText}
          sort={natural ? "none" : "delta"}
          direction={def.direction}
          zero={def.unit !== "rating"}
          tickStep={def.unit === "duration" ? 60_000 : undefined}
          onSelect={clickable ? (k) => onOpen(by, k) : undefined}
          ariaLabel={`${metricName(id)} by ${grainNoun(by, 1)}, ${ab.aLabel} against ${ab.bLabel}`}
        />
      </div>
    );
  else {
    const data: BarDatum[] = rows.map((r) => ({ key: r.key, label: r.label, value: r.value, compare: r.compare }));
    chart = (
      <div className="mt-4">
        <BarChart
          data={data}
          orientation="h"
          valueFormat={(v) => def.format(v)}
          sort={natural ? "none" : "desc"}
          showValues
          dimension={DIMENSION[by]}
          compareLabel={cmpLabel}
          valueLabel={metricName(id)}
          onSelect={clickable ? (k) => onOpen(by, k) : undefined}
          height={Math.max(120, rows.length * 30 + 24)}
          ariaLabel={`${metricName(id)} by ${grainNoun(by, 1)}`}
        />
      </div>
    );
  }

  /* ---- table ---- */
  const table = ab ? (
    <DataTable<AbRow>
      label={`${metricName(id)}, ${ab.aLabel} vs ${ab.bLabel}`}
      rows={ab.rows}
      rowKey={(r) => r.key}
      columns={[
        { key: "label", header: grainNoun(by, 1).replace(/^./, (c) => c.toUpperCase()), sticky: true, value: (r) => r.label },
        { key: "a", header: ab.aLabel, numeric: true, width: "10rem", value: (r) => r.a, format: (v) => def.format(Number(v)) },
        { key: "b", header: ab.bLabel, numeric: true, width: "10rem", value: (r) => r.b, format: (v) => def.format(Number(v)) },
        { key: "gap", header: "Gap", numeric: true, width: "8rem", value: (r) => r.gap, format: (v) => gapText(Number(v)) },
      ]}
      defaultSort={{ key: "gap", dir: "desc" }}
      onRowClick={clickable ? (r) => onOpen(by, r.key) : undefined}
      maxHeight="30rem"
      csvFilename={`explore-${id}-by-${by}-${s.ab}`}
    />
  ) : (
    <DataTable<BreakdownRow>
      label={`${metricName(id)} by ${grainNoun(by, 1)}`}
      rows={rows}
      rowKey={(r) => r.key}
      columns={[
        { key: "label", header: grainNoun(by, 1).replace(/^./, (c) => c.toUpperCase()), sticky: true, value: (r) => r.label },
        { key: "value", header: metricName(id), numeric: true, width: "12rem", value: (r) => r.value, format: (v) => def.format(Number(v)), inlineBar: def.additive ? {} : undefined },
        ...((d.compare
          ? [
              { key: "compare", header: cmpLabel, numeric: true, width: "10rem", value: (r: BreakdownRow) => r.compare, format: (v: number | string) => def.format(Number(v)) },
              { key: "delta", header: "Change", width: "8rem", delta: (r: BreakdownRow) => r.delta },
            ]
          : []) as Column<BreakdownRow>[]),
      ]}
      defaultSort={natural ? undefined : { key: "value", dir: "desc" }}
      onRowClick={clickable ? (r) => onOpen(by, r.key) : undefined}
      maxHeight="30rem"
      csvFilename={`explore-${id}-by-${by}`}
    />
  );

  const n = ab ? ab.rows.length : valued.length;
  return (
    <>
      <CanvasCard>
        <CanvasHeader head={head} n={`${n.toLocaleString("en-IN")} ${grainNoun(by, n)}`} />
        {chart}
        {!empty && (
          <InsightStrip
            lead={lead}
            detail={detail}
            hint={ab ? ab.note ?? undefined : d.compare ? `Ticks mark ${cmpLabel}.${clickable ? ` Click a bar to open the ${grainNoun(by, 1)}.` : ""}` : clickable ? `Click a bar to open the ${grainNoun(by, 1)}.` : undefined}
          />
        )}
        {def.venueWide && <p className="mt-3 text-caption text-fg-2">Camera metrics are venue-wide; screen and film filters don't narrow them.</p>}
      </CanvasCard>
      <DataCard title="Data" note={`One row per ${grainNoun(by, 1)}`}>
        {table}
      </DataCard>
    </>
  );
}
