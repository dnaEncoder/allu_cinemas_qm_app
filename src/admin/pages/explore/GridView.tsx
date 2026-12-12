/* Grid mode (plan §4.6): one metric across two dimensions as a heatmap with printed values and a
   scale legend. Navy sequential; diverging around the target when the metric has one. */
import { useMemo } from "react";
import { Grid3x3 } from "lucide-react";
import { Heatmap } from "../../charts";
import { DataTable, type Column } from "../../ui";
import { computeGrid, useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { getMetric } from "../../metrics/registry";
import type { Grain } from "../../metrics/types";
import { grainNoun, metricName } from "./catalog";
import { CanvasCard, CanvasHeader, CanvasMessage, DataCard, InsightStrip, type HeadProps } from "./Canvas";
import type { ExState } from "./url";

export interface GridViewProps {
  s: ExState;
  head: HeadProps;
}

interface Row {
  key: string;
  label: string;
  vals: Record<string, number | null>;
}

export function GridView({ s, head }: GridViewProps) {
  const d = useAdminData();
  const id = s.y!;
  const def = getMetric(id);
  const rowsG: Grain = s.by;
  const colsG: Grain = s.by2;
  const grid = useMemo(
    () => computeGrid(d, id, rowsG, colsG),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d.ctx, d.filters, id, rowsG, colsG],
  );
  // Drop rows and columns with no data at all (closed hours, archived items).
  const live = useMemo(() => {
    const has = (pred: (c: { row: string; col: string; value: number | null }) => boolean) => grid.cells.some((c) => pred(c) && c.value != null);
    const rows = grid.rows.filter((r) => has((c) => c.row === r.key));
    const cols = grid.cols.filter((c0) => has((c) => c.col === c0.key));
    const rk = new Set(rows.map((r) => r.key));
    const ck = new Set(cols.map((c) => c.key));
    return { rows, cols, cells: grid.cells.filter((c) => rk.has(c.row) && ck.has(c.col)) };
  }, [grid]);

  const target = def.target?.(d.ctx.settings);
  const diverging = target != null;
  const vals = live.cells.map((c) => c.value).filter((v): v is number => v != null);
  const nCells = vals.length;
  // Cells print compact money and counts (₹88K) so every value fits; tooltips and the table keep the full figure.
  const maxAbs = Math.max(0, ...vals.map(Math.abs));
  const cellFormat = def.unit === "inr" ? F.tickFormatter("inr", maxAbs) : def.unit === "count" ? F.tickFormatter("count", maxAbs) : (v: number) => def.format(v);

  /* ---- insight ---- */
  let lead = "";
  let detail: string | null = null;
  const rowLabel = (k: string) => live.rows.find((r) => r.key === k)?.label ?? k;
  const colLabel = (k: string) => live.cols.find((c) => c.key === k)?.label ?? k;
  const withV = live.cells.filter((c) => c.value != null) as { row: string; col: string; value: number }[];
  if (withV.length) {
    const hi = withV.reduce((a, b) => (b.value > a.value ? b : a));
    const lo = withV.reduce((a, b) => (b.value < a.value ? b : a));
    lead = `Highest at ${rowLabel(hi.row)}, ${colLabel(hi.col)}: ${def.format(hi.value)}.`;
    const parts = [`Lowest at ${rowLabel(lo.row)}, ${colLabel(lo.col)}: ${def.format(lo.value)}.`];
    if (def.additive) {
      const total = withV.reduce((t, c) => t + c.value, 0);
      const sorted = [...withV].sort((a, b) => b.value - a.value);
      const k = Math.max(1, Math.round(withV.length * 0.1));
      const topShare = sorted.slice(0, k).reduce((t, c) => t + c.value, 0) / Math.max(1e-9, total);
      if (total > 0 && withV.length >= 10) parts.push(`The busiest tenth of cells carries ${F.pct(topShare, 0)} of the total.`);
    }
    if (diverging) {
      const over = withV.filter((c) => (def.direction === "down" ? c.value <= target! : c.value >= target!)).length;
      parts.push(`${over} of ${withV.length} cells meet the ${def.format(target!)} target.`);
    }
    detail = parts.join(" ");
  }

  const rowsT: Row[] = live.rows.map((r) => ({ key: r.key, label: r.label, vals: Object.fromEntries(live.cells.filter((c) => c.row === r.key).map((c) => [c.col, c.value])) }));
  const cols: Column<Row>[] = [
    { key: "label", header: grainNoun(rowsG, 1).replace(/^./, (c) => c.toUpperCase()), sticky: true, width: "10rem", value: (r) => r.label },
    ...live.cols.map((c) => ({ key: `c-${c.key}`, header: c.label, numeric: true, width: "6.5rem", value: (r: Row) => r.vals[c.key] ?? null, format: (v: number | string) => def.format(Number(v)) })),
  ];

  return (
    <>
      <CanvasCard>
        <CanvasHeader head={head} n={`${live.rows.length} × ${live.cols.length} cells`} />
        {nCells === 0 ? (
          <CanvasMessage icon={Grid3x3} title="No cells with data in this slice" body="Widen the date range or clear a filter." />
        ) : (
          <div className="mt-4">
            <Heatmap
              rows={live.rows}
              cols={live.cols}
              cells={live.cells}
              scale={diverging ? "diverging" : "seq-a"}
              mid={target}
              showValues="auto"
              valueFormat={cellFormat}
              legendLabel={diverging ? `${metricName(id)}, against the ${def.format(target!)} target` : metricName(id)}
              rowHeight={live.rows.length > 14 ? 24 : 32}
              ariaLabel={`${metricName(id)} by ${grainNoun(rowsG, 1)} and ${grainNoun(colsG, 1)}`}
            />
          </div>
        )}
        {nCells > 0 && (
          <InsightStrip
            lead={lead}
            detail={detail}
            hint={def.additive ? `Totals over the whole range. Hover a cell for its value.` : `Each cell is the ${metricName(id, true).toLowerCase()} of that slice. Hover for the value.`}
          />
        )}
        {def.venueWide && <p className="mt-3 text-caption text-fg-2">Camera metrics are venue-wide; screen and film filters don't narrow them.</p>}
      </CanvasCard>
      <DataCard title="Data" note={`Rows are ${grainNoun(rowsG)}, columns are ${grainNoun(colsG)}`}>
        <DataTable<Row> label={`${metricName(id)} grid`} rows={rowsT} columns={cols} rowKey={(r) => r.key} maxHeight="30rem" csvFilename={`explore-${id}-${rowsG}-by-${colsG}`} />
      </DataCard>
    </>
  );
}
