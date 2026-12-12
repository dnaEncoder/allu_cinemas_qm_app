/* Categories (5) and Category trends (7), plan §4.2 row 2. Five categories exceed the four-slot cap,
   so they are never stacked: ranked bars in one hue, then small multiples on one shared scale. */
import { useMemo } from "react";
import { LineChart, SmallMultiples, type SmallMultiplePanel } from "../../charts";
import { ChartTable } from "../../charts/ChartTable";
import { Legend } from "../../charts/Legend";
import { DeltaText, Panel } from "../../ui";
import { CATEGORY_IDS, CATEGORY_LABEL } from "../../data/entities";
import { useAdminData, useMetrics } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import type { MetricValue } from "../../metrics/types";
import { useAdminHref } from "../overview/common/links";
import { RankedBars } from "./charts";
import { cap, categoryWord, moversSentence, periodPhrase, relWord, useCategorySeries, useSplit } from "./model";

/* ---------------- Categories ---------------- */

/** Verb agreement: "Combos lead", "Popcorn leads". */
const vb = (key: string, verb: string) => (key === "popcorn" ? `${verb}s` : verb);

const BASKET_IDS = ["combo_share", "attach_rate", "upsize_rate", "items_per_order"] as const;
const BASKET_LABEL: Record<(typeof BASKET_IDS)[number], string> = { combo_share: "Combo share", attach_rate: "Attach rate", upsize_rate: "Upsize rate", items_per_order: "Items/order" };

export function Categories({ selected, onSelect }: { selected: string | null; onSelect: (cat: string | null) => void }) {
  const d = useAdminData();
  const href = useAdminHref();
  const net = useSplit("net_sales", "category");
  const cpct = useSplit("contribution_pct", "category");
  const basket = useMetrics([...BASKET_IDS], { noSpark: true });
  const period = periodPhrase(d);
  const cmpWord = d.compareLabel?.replace(/^vs /, "");

  const rows = useMemo(
    () =>
      CATEGORY_IDS.map((c) => {
        const n = net.get(c);
        const cp = cpct.get(c);
        return { key: c, label: CATEGORY_LABEL[c], value: n?.value ?? 0, compare: d.compare ? (n?.compare ?? 0) : null, second: cp?.value == null ? F.DASH : F.pct(cp.value, 0), cp: cp?.value ?? null, note: cp?.delta && !cp.delta.noChange && cp.delta.abs != null ? `Contribution margin ${cp.delta.text} against ${cmpWord}` : undefined };
      }),
    [net, cpct, d.compare, cmpWord],
  );

  const takeaway = useMemo(() => {
    const total = rows.reduce((a, r) => a + r.value, 0);
    if (!total) return "No sales in this range yet";
    const top = [...rows].sort((a, b) => b.value - a.value)[0];
    const first = `${top.label} ${vb(top.key, "lead")} at ${F.inrCompact(top.value)}, ${F.pct(top.value / total, 0)} of sales`;
    const mv = period ? moversSentence(rows.map((r) => ({ label: categoryWord(r.key), rel: r.compare ? (r.value - r.compare) / r.compare : null })), period, "categories") : null;
    if (mv && period) {
      const ranked = rows.filter((r) => r.compare).map((r) => ({ r, rel: (r.value - r.compare!) / r.compare! })).sort((a, b) => b.rel - a.rel);
      const fast = ranked[0];
      if (fast && Math.abs(fast.rel) >= 0.005) {
        const what = `${fast.rel > 0 ? "grew fastest" : "fell least"} (${relWord(fast.rel)})`;
        return fast.r.key === top.key ? `${first}, and ${what}` : `${first}; ${categoryWord(fast.r.key)} ${what}`;
      }
    }
    const keeps = [...rows].filter((r) => r.cp != null).sort((a, b) => (b.cp ?? 0) - (a.cp ?? 0))[0];
    return keeps ? `${first}; ${categoryWord(keeps.key)} ${vb(keeps.key, "keep")} the most of each rupee (${F.pct(keeps.cp!, 0)})` : first;
  }, [rows, period]);

  return (
    <Panel
      span={5}
      id="sl-categories"
      title="Categories"
      takeaway={takeaway}
      sources={["APP", "CTR", "RCP"]}
      exploreHref={href("/admin/explore", { "ex.mode": "break", "ex.y": "net_sales", "ex.by": "category" })}
      csv={() => ({ filename: "sales-categories", rows: [["Category", "Net sales", d.compareLabel ?? "Compare", "Contribution margin"], ...rows.map((r) => [r.label, Math.round(r.value), r.compare == null ? null : Math.round(r.compare), r.cp == null ? null : Number((r.cp * 100).toFixed(1))])] })}
      footnote={`Net sales; contribution margin = (net sales − cost of goods) ÷ net sales at today's recipes.${d.compare ? " Grey ticks: the compare period." : ""} Click a bar to filter the items table.`}
      bodyHeight={300}
    >
      {({ tableView }) => (
        <div className="space-y-4">
          <RankedBars
            tableView={tableView}
            rows={rows}
            valueFormat={F.inrCompact}
            valueLabel="Net sales"
            secondLabel="Contribution"
            compareLabel={cmpWord}
            selectedKey={selected}
            onSelect={(k) => onSelect(k === selected ? null : k)}
            ariaLabel="Net sales by category, ranked, with contribution margin"
          />
          <BasketFigures ms={basket} tableView={tableView} />
        </div>
      )}
    </Panel>
  );
}

function BasketFigures({ ms, tableView }: { ms: MetricValue[]; tableView: boolean }) {
  if (tableView)
    return (
      <ChartTable
        caption="Basket-building metrics"
        columns={[
          { key: "label", header: "Metric" },
          { key: "value", header: "Value", align: "right" },
          { key: "delta", header: "Change", align: "right" },
        ]}
        rows={ms.map((m, i) => ({ label: BASKET_LABEL[BASKET_IDS[i]], value: m.na ?? m.display, delta: m.delta?.text ?? "–" }))}
      />
    );
  return (
    <dl className="grid grid-cols-4 gap-3 border-t border-hairline pt-3" aria-label="Basket-building metrics">
      {ms.map((m, i) => (
        <div key={m.id} className="min-w-0" title={m.def.definition}>
          <dt className="truncate text-caption text-fg-2">{BASKET_LABEL[BASKET_IDS[i]]}</dt>
          <dd className="adm-figure-sm text-fg">{m.na ?? m.display}</dd>
          <dd>
            <DeltaText delta={m.delta} size="sm" hidePeriod />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------------- Category trends ---------------- */

export function CategoryTrends({ selected }: { selected: string | null }) {
  const d = useAdminData();
  const { grain, compare, compareLabel, ds, filters } = d;
  const series = useCategorySeries();
  const period = periodPhrase(d);
  const unit = grain === "hour" ? "hour" : grain === "week" ? "week" : "day";
  const cmpWord = compareLabel?.replace(/^vs /, "") ?? "Compare";
  const multiDay = grain === "hour" && Math.min(filters.to, ds.today) > filters.from;

  const takeaway = useMemo(() => {
    if (!series.some((s) => s.total > 0)) return "No sales in this range yet";
    const mv = period ? moversSentence(series.map((s) => ({ label: categoryWord(s.key), rel: s.prevTotal ? (s.total - s.prevTotal) / s.prevTotal : null })), period, "categories") : null;
    if (mv) return mv;
    // No comparison: which category swings most bucket to bucket.
    const cv = series
      .map((s) => {
        const v = s.points.map((p) => p.v ?? 0);
        const m = v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
        const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length));
        return { s, cv: m ? sd / m : 0 };
      })
      .sort((a, b) => b.cv - a.cv);
    if (cv.length < 2 || series[0].points.length < 3) {
      const top = [...series].sort((a, b) => b.total - a.total)[0];
      return `${cap(categoryWord(top.key))} ${vb(top.key, "sell")} the most`;
    }
    return `${cap(categoryWord(cv[0].s.key))} ${vb(cv[0].s.key, "swing")} most from ${unit} to ${unit}; ${categoryWord(cv[cv.length - 1].s.key)} ${vb(cv[cv.length - 1].s.key, "hold")} steadiest`;
  }, [series, period, unit]);

  const max = Math.max(1, ...series.flatMap((s) => [...s.points.map((p) => p.v ?? 0), ...(s.compare ?? []).map((p) => p.v ?? 0)]));
  const xFormat = grain === "hour" ? (t: number) => (multiDay ? `${F.dateWithDay(t)}, ${F.clock(t)}` : F.clock(t)) : grain === "week" ? (t: number) => `Week of ${F.dateShort(t)}` : undefined;

  return (
    <Panel
      span={7}
      id="sl-category-trends"
      title={`Category trends by ${unit}`}
      takeaway={takeaway}
      sources={["APP", "CTR"]}
      legend={
        compare ? (
          <Legend
            items={[
              { key: "cur", label: "Net sales", color: "var(--viz-1)", kind: "line" },
              { key: "cmp", label: cmpWord, color: "var(--viz-ghost)", kind: "ghost" },
            ]}
          />
        ) : undefined
      }
      csv={() => ({
        filename: "sales-category-trends",
        rows: [["Period", ...series.map((s) => s.label)], ...(series[0]?.points ?? []).map((p, i) => [new Date(p.t).toISOString().slice(0, grain === "hour" ? 16 : 10), ...series.map((s) => Math.round(s.points[i]?.v ?? 0))])],
      })}
      footnote={`Net sales per ${unit}, same ₹ scale in every panel. Panel figure: the range total${compare ? " and its change" : ""}.`}
      bodyHeight={300}
    >
      {({ tableView }) =>
        tableView ? (
          <ChartTable
            caption={`Net sales per ${unit} by category`}
            columns={[{ key: "t", header: grain === "hour" ? "Hour" : grain === "week" ? "Week of" : "Day" }, ...series.map((s) => ({ key: s.key, header: s.label, align: "right" as const }))]}
            rows={(series[0]?.points ?? []).map((p, i) => ({ t: xFormat ? xFormat(p.t) : F.dateWithDay(p.t), ...Object.fromEntries(series.map((s) => [s.key, F.inrCompact(s.points[i]?.v ?? 0)])) }))}
          />
        ) : (
          <SmallMultiples
            columns={3}
            sharedY
            syncCrosshair
            panelHeight={124}
            yDomain={[0, max]}
            panels={series.map((s): SmallMultiplePanel => ({
              key: s.key,
              title: s.key === "snacks" ? "Snacks" : s.label,
              figure: <PanelFigure total={s.total} prev={s.prevTotal} dim={selected != null && selected !== s.key} />,
              render: (size, sh) => (
                <div className={selected != null && selected !== s.key ? "opacity-50 transition-opacity duration-(--dur-quick)" : "transition-opacity duration-(--dur-quick)"}>
                  <LineChart
                    height={size.height}
                    series={[{ key: s.key, label: s.label, points: s.points, color: "var(--viz-1)" }, ...(s.compare ? [{ key: `${s.key}-cmp`, label: cmpWord, points: s.compare, ghost: true }] : [])]}
                    compareLabel={cmpWord}
                    legend={false}
                    yDomain={sh.yDomain}
                    hoverT={sh.hoverT}
                    onHoverT={sh.setHoverT}
                    hideYLabels={!sh.firstColumn}
                    yFormat={F.inrCompact}
                    xFormat={xFormat}
                    ariaLabel={`${s.label}: net sales per ${unit}`}
                  />
                </div>
              ),
            })).concat([
              {
                key: "share",
                title: "Share of net sales",
                figure: null,
                render: (size) => <ShareList series={series} height={size.height} hasCompare={!!compare} />,
              },
            ])}
          />
        )
      }
    </Panel>
  );
}

/** The sixth cell of the 3 × 2 grid: each category's share of net sales and its move in points. */
function ShareList({ series, height, hasCompare }: { series: { key: string; label: string; total: number; prevTotal: number | null }[]; height: number; hasCompare: boolean }) {
  const tot = series.reduce((a, s) => a + s.total, 0);
  const prevTot = series.reduce((a, s) => a + (s.prevTotal ?? 0), 0);
  return (
    <ul className="@container flex flex-col justify-between rounded-xs bg-surface-muted px-2.5 py-2" style={{ height }} aria-label="Share of net sales by category">
      {[...series]
        .sort((a, b) => b.total - a.total)
        .map((s) => {
          const sh = tot ? s.total / tot : 0;
          const ppd = hasCompare && prevTot ? sh - (s.prevTotal ?? 0) / prevTot : null;
          return (
            <li key={s.key} className="flex items-baseline gap-1.5 text-caption">
              <span className="min-w-0 flex-1 truncate text-fg-2">{s.key === "snacks" ? "Snacks" : s.label}</span>
              <span className="font-semibold text-fg tnum">{F.pct(sh, 0)}</span>
              {ppd != null && <span className="hidden w-11 text-right text-fg-2 tnum @[9.5rem]:inline">{Math.abs(ppd) < 0.0005 ? "level" : F.pp(ppd)}</span>}
            </li>
          );
        })}
    </ul>
  );
}

function PanelFigure({ total, prev, dim }: { total: number; prev: number | null; dim: boolean }) {
  const rel = prev ? (total - prev) / prev : null;
  return (
    <span className={dim ? "text-fg-2" : undefined}>
      {F.inrCompact(total)}
      {rel != null && (
        <span className="ml-1.5 text-caption text-fg-2">
          {Math.abs(rel) < 0.005 ? "level" : relWord(rel)}
        </span>
      )}
    </span>
  );
}
