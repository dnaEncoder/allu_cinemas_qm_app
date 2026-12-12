/* Relationship mode (plan §4.6): scatter / bubble with trend, medians, log axes, outlier labels,
   rectangle brush that compares the selection with the rest, and click-through drawers. */
import { useEffect, useMemo, useState } from "react";
import { CircleSlash, ScatterChart as ScatterIcon } from "lucide-react";
import { Scatter } from "../../charts";
import { DataTable, type Column } from "../../ui";
import { computePoints, useAdminData } from "../../metrics/hooks";
import { getMetric } from "../../metrics/registry";
import type { Grain, ScatterPoint } from "../../metrics/types";
import { showLabel } from "../footfall/align";
import { COARSER, MAX_POINTS, grainNoun, metricName, validAt, withArticle } from "./catalog";
import { coloringOf, fitOf, outlierIds, relationshipSentence, selectionSummary, zeroVariance } from "./insight";
import { CanvasCard, CanvasHeader, CanvasMessage, DataCard, InsightStrip, type HeadProps } from "./Canvas";
import type { ExState } from "./url";

export interface RelViewProps {
  s: ExState;
  head: HeadProps;
  onOpen: (g: Grain, key: string) => void;
  canOpen: (g: Grain) => boolean;
}

/** Axis title with the unit when the tick labels don't carry one ("Pre-show lobby dwell (minutes)"). */
function axisLabel(id: string): string {
  const d = getMetric(id);
  const unit = d.unit === "minutes" ? "minutes" : d.unit === "hours" ? "hours" : d.unit === "people" ? "people" : null;
  return unit ? `${metricName(id)} (${unit})` : metricName(id);
}

export function RelView({ s, head, onOpen, canOpen }: RelViewProps) {
  const d = useAdminData();
  const { ctx, ds } = d;
  const xId = s.x!;
  const yId = s.y!;
  const X = getMetric(xId);
  const Y = getMetric(yId);
  const logx = s.opts.includes("logx");
  const logy = s.opts.includes("logy");

  /* ---- points at the requested grain, coarsened past 1,200 ---- */
  const { points, eff, coarsened, dropped, coloring } = useMemo(() => {
    const at = (g: Grain) => computePoints(d, xId, yId, g, { size: s.sz ?? undefined });
    let g = s.by;
    let pts = at(g);
    let co: { from: Grain; n: number } | null = null;
    const c = COARSER[g];
    if (pts.length > MAX_POINTS && c && validAt(xId, [c]) && validAt(yId, [c])) {
      co = { from: g, n: pts.length };
      g = c;
      pts = at(g);
    }
    const coloring = coloringOf(s.c, g, ctx, pts.map((p) => p.id));
    let out: ScatterPoint[] = pts.map((p) => ({
      ...p,
      label: g === "show" ? showLabel(ds, Number(p.id)) : g === "interval" ? showLabel(ds, Number(p.id)) : p.label,
      colorKey: coloring?.keyOf(p.id),
    }));
    const before = out.length;
    out = out.filter((p) => (!logx || p.x > 0) && (!logy || p.y > 0) && (p.size == null || p.size >= 0));
    return { points: out, eff: g, coarsened: co, dropped: before - out.length, coloring };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.ctx, d.filters, xId, yId, s.by, s.sz, s.c, logx, logy]);

  const log = { x: logx, y: logy };
  const fit = useMemo(() => fitOf(points, log), [points, logx, logy]); // eslint-disable-line react-hooks/exhaustive-deps
  const labelIds = useMemo(() => (s.opts.includes("labels") ? outlierIds(points, fit, log) : []), [points, fit, s.opts]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- brush selection (not in the URL: plan §4.6 omits ex.sel) ---- */
  const [sel, setSel] = useState<Set<string> | null>(null);
  const [epoch, setEpoch] = useState(0);
  const clear = () => {
    setSel(null);
    setEpoch((e) => e + 1);
  };
  useEffect(() => {
    if (!sel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !(e.target as HTMLElement)?.closest?.("[role=dialog]")) {
        setSel(null);
        setEpoch((x) => x + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel]);

  const noun = grainNoun(eff, points.length);
  const nText = `n = ${points.length.toLocaleString("en-IN")} ${noun}`;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const zeroX = zeroVariance(xs);
  const zeroY = zeroVariance(ys);
  const xRange = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
  const sentence = relationshipSentence({ xId, yId, fit, n: points.length, noun: grainNoun(eff), xRange, log: logx || logy });
  const summary = sel && sel.size ? selectionSummary({ points, selected: sel, by: eff, ctx, xId, yId }) : null;
  const clickable = canOpen(eff);
  const sizeDef = s.sz ? getMetric(s.sz) : null;

  // Plot units: durations are drawn in minutes so the axis ticks land on whole minutes (5:00, 10:00),
  // not on round millisecond counts (8:20). Analysis and the table keep the metric's own units.
  const toPlot = (id: string) => (getMetric(id).unit === "duration" ? 1 / 60_000 : 1);
  const kx = toPlot(xId);
  const ky = toPlot(yId);
  const plotPoints = useMemo(() => (kx === 1 && ky === 1 ? points : points.map((p) => ({ ...p, x: p.x * kx, y: p.y * ky }))), [points, kx, ky]);
  // Bounded measures stop at their ceiling (shares at 100%, ratings at 5); the chart pads 6% past the domain.
  const capAt = (id: string, vals: number[], isLog: boolean): [number, number] | undefined => {
    const u = getMetric(id).unit;
    const ceil = u === "pct" ? 1 : u === "rating" ? 5 : null;
    if (isLog || ceil == null || !vals.length) return undefined;
    const a = Math.min(...vals);
    const b = Math.max(...vals);
    if (b > ceil || b < ceil * 0.9) return undefined;
    return [a, (ceil + 0.06 * a) / 1.06];
  };
  const xDomain = capAt(xId, xs, logx);
  const yDomain = capAt(yId, ys, logy);

  const notes: string[] = [];
  if (sizeDef) notes.push(`Dot area shows ${sizeDef.name.toLowerCase()}.`);
  if (coarsened) notes.push(`${coarsened.n.toLocaleString("en-IN")} ${grainNoun(coarsened.from)} is more than one chart can show clearly, so each point is ${withArticle(grainNoun(eff, 1))}.`);
  if (dropped) notes.push(`${dropped} ${grainNoun(eff, dropped)} at or below zero left off the log axis.`);
  if (X.venueWide || Y.venueWide) notes.push("Camera metrics are venue-wide; screen and film filters don't narrow them.");

  const cols: Column<ScatterPoint>[] = [
    { key: "label", header: grainNoun(eff, 1).replace(/^./, (c) => c.toUpperCase()), sticky: true, truncate: false, value: (p) => p.label, render: (p) => <span className="block py-1.5 leading-snug">{p.label}</span> },
    { key: "y", header: metricName(yId, true), unit: "Y", headerTitle: metricName(yId), numeric: true, width: "8rem", value: (p) => p.y, format: (v) => Y.format(Number(v)) },
    { key: "x", header: metricName(xId, true), unit: "X", headerTitle: metricName(xId), numeric: true, width: "8rem", value: (p) => p.x, format: (v) => X.format(Number(v)) },
    ...(sizeDef ? [{ key: "size", header: sizeDef.name, unit: "size", numeric: true, width: "8rem", value: (p: ScatterPoint) => p.size ?? null, format: (v: number | string) => sizeDef.format(Number(v)) }] : []),
    ...(coloring ? [{ key: "group", header: "Colour", width: "9rem", value: (p: ScatterPoint) => (p.colorKey ? coloring.labels[p.colorKey] ?? p.colorKey : "") }] : []),
    ...(fit && !logx && !logy
      ? [
          {
            key: "resid",
            header: "Off the trend",
            width: "9rem",
            unit: "Y",
            numeric: true,
            headerTitle: "How far the point sits above (+) or below (−) the trend line",
            value: (p: ScatterPoint) => p.y - (fit.slope * p.x + fit.intercept),
            format: (v: number | string) => {
              const n = Number(v);
              return `${n < 0 ? "−" : "+"}${Y.format(Math.abs(n))}`;
            },
            defaultHidden: true,
          },
        ]
      : []),
  ];
  const tableRows = sel && sel.size ? points.filter((p) => sel.has(p.id)) : points;

  let body;
  if (points.length < 3) body = <CanvasMessage icon={ScatterIcon} title={`Only ${points.length} ${grainNoun(eff, points.length)} in this slice`} body="Widen the date range or clear a filter to see a relationship." />;
  else if (zeroX || zeroY)
    body = <CanvasMessage icon={CircleSlash} title={`Every point has the same ${zeroX ? "X" : "Y"} value, nothing to compare`} body={`${metricName(zeroX ? xId : yId)} doesn't vary by ${grainNoun(eff, 1)} in this slice.`} />;
  else
    body = (
      <div className="mt-4">
        <Scatter
          key={epoch}
          points={plotPoints}
          xFormat={(v) => X.format(v / kx)}
          yFormat={(v) => Y.format(v / ky)}
          xTickFormat={(v) => X.format(v / kx).replace(/\.0(?=\D*$)/, "")}
          yTickFormat={(v) => Y.format(v / ky).replace(/\.0(?=\D*$)/, "")}
          xDuration={kx !== 1 ? 60_000 : undefined}
          yDuration={ky !== 1 ? 60_000 : undefined}
          xLabel={axisLabel(xId)}
          yLabel={axisLabel(yId)}
          height={460}
          xDomain={xDomain}
          yDomain={yDomain}
          trend={s.opts.includes("trend")}
          medians={s.opts.includes("medians")}
          labelIds={labelIds}
          log={logx || logy ? log : undefined}
          colorDimension={coloring?.dimension}
          colorOrder={coloring?.order}
          colorLabels={coloring?.labels}
          sizeLabel={sizeDef?.name}
          sizeFormat={sizeDef ? (v) => sizeDef.format(v) : undefined}
          onBrush={(ids) => setSel(ids.length ? new Set(ids) : null)}
          onSelect={clickable ? (id) => onOpen(eff, id) : undefined}
          ariaLabel={`${metricName(yId)} against ${metricName(xId)}, one dot per ${grainNoun(eff, 1)}`}
        />
      </div>
    );

  const ok = points.length >= 3 && !zeroX && !zeroY;
  return (
    <>
      <CanvasCard>
        <CanvasHeader head={head} n={nText} />
        {body}
        {ok && (
          <InsightStrip
            lead={sentence.lead}
            detail={sentence.detail}
            selection={summary?.sentence}
            onClearSelection={clear}
            hint={`Drag a rectangle to compare a group of ${grainNoun(eff)} with the rest.${clickable ? ` Click a dot to open the ${grainNoun(eff, 1)}.` : ""} Correlation, not cause.`}
          />
        )}
        {notes.length > 0 && <p className="mt-3 text-caption text-fg-2">{notes.join(" ")}</p>}
      </CanvasCard>
      <DataCard title="Data" note={sel && sel.size ? `${sel.size.toLocaleString("en-IN")} selected of ${points.length.toLocaleString("en-IN")}` : `One row per ${grainNoun(eff, 1)}`}>
        <DataTable<ScatterPoint>
          label={`${metricName(yId)} vs ${metricName(xId)}`}
          rows={tableRows}
          columns={cols}
          rowKey={(p) => p.id}
          itemLabel={[grainNoun(eff, 1), grainNoun(eff)]}
          search={{ placeholder: `Search ${grainNoun(eff)}` }}
          defaultSort={{ key: "y", dir: "desc" }}
          onRowClick={clickable ? (p) => onOpen(eff, p.id) : undefined}
          maxHeight="30rem"
          csvFilename={`explore-${yId}-vs-${xId}`}
          toolbar={
            sel && sel.size ? (
              <button type="button" onClick={clear} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-tonal px-3 text-caption font-semibold text-fg hover:bg-tonal-strong">
                Showing the selection · Show all
              </button>
            ) : undefined
          }
        />
      </DataCard>
    </>
  );
}
