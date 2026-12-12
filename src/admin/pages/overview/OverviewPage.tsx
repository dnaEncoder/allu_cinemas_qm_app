/* /admin · Overview (plan §4.1): in ten seconds, today live, the period's health across sales,
   operations, efficiency and guests, and what to look at next. Hierarchy: one live band, four pillars,
   then evidence (trend, movers, the cross-source journey, films, the week's rhythm, alerts, menu). */
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, ChevronRight, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import { MOVIES } from "@/data/movies";
import { PosterArt } from "@/components/ui/PosterArt";
import {
  BarChart,
  Funnel,
  Heatmap,
  LineChart,
  funnelTakeaway,
  trendTakeaway,
} from "../../charts";
import { DataTable, EmptyState, Panel, PanelGrid, type Column } from "../../ui";
import { SEVERITY_META } from "../../ui/meta";
import {
  CATEGORY_LABEL,
  channelLabel,
  filmDefs,
  movieShort,
  movieTitle,
} from "../../data/entities";
import * as F from "../../metrics/format";
import {
  computeBreakdown,
  useAdminData,
  useBreakdown,
  useGrid,
  useMetrics,
  useSeries,
} from "../../metrics/hooks";
import { useAlerts } from "../../metrics/alerts";
import { useMovers, type Mover } from "../../metrics/movers";
import { meClassLabel } from "../../metrics/registry";
import { useGlobalParams, usePageParam } from "../../state/filters";
import { showToast } from "../../state/toast";
import type { Delta } from "../../metrics/types";
import { ItemDrawer } from "../shared/ItemDrawer";
import { IntervalDrawer } from "../shared/IntervalDrawer";
import "./common/metrics";
import { useItemParam, useShowParam } from "./common/drawerParams";
import { rangeToken, useAdminHref } from "./common/links";
import { useWide } from "./common/useWide";
import { Segmented } from "./common/Segmented";
import { PillarRow } from "./Pillars";
import { PeriodStrip, TonightBand } from "./TonightBand";

/* ---------------- sales trend ---------------- */

const TREND_OPTS = [
  { value: "net_sales", label: "Net sales" },
  { value: "sph", label: "SPH" },
  { value: "orders", label: "Orders" },
] as const;
type TrendId = (typeof TREND_OPTS)[number]["value"];

function SalesTrend() {
  const { ds, filters, compareLabel, grain } = useAdminData();
  const [, update] = useGlobalParams();
  const href = useAdminHref();
  const [raw, setMetric] = usePageParam("ov.trend", "net_sales");
  const metric = (
    TREND_OPTS.some((o) => o.value === raw) ? raw : "net_sales"
  ) as TrendId;
  const raw0 = useSeries(metric, grain);
  // Weekly buckets cut by the range edges hold fewer days, so additive totals would dip at the ends:
  // drop a partial leading week and draw a partial trailing week dashed.
  const s = useMemo(() => {
    if (grain !== "week" || !raw0.points.length)
      return {
        ...raw0,
        partialFrom: undefined as number | undefined,
        partialDays: 0,
      };
    const first = ds.dayStart[filters.from];
    const lastEnd = ds.dayStart[Math.min(filters.to, ds.today)] + 86_400_000;
    const keep = raw0.points.map((p) => p.t >= first - 3_600_000);
    const points = raw0.points.filter((_, i) => keep[i]);
    const compare = raw0.compare?.filter((_, i) => keep[i]);
    const lastT = points[points.length - 1]?.t;
    const partialDays =
      lastT != null ? Math.round((lastEnd - lastT) / 86_400_000) : 7;
    return {
      ...raw0,
      points,
      compare,
      partialFrom:
        lastT != null && partialDays < 7 && points.length > 1
          ? points[points.length - 2].t
          : undefined,
      partialDays,
    };
  }, [raw0, grain, ds, filters]);
  const label = TREND_OPTS.find((o) => o.value === metric)!.label;
  const fmt =
    metric === "net_sales"
      ? F.inrCompact
      : metric === "sph"
        ? (v: number) => F.inr(v)
        : (v: number) => F.count(v);
  const annotations =
    grain === "hour"
      ? []
      : ds.annotations
          .filter((a) => a.day >= filters.from && a.day <= filters.to)
          .map((a) => ({
            t: ds.dayStart[a.day],
            label: a.label,
            kind: a.kind,
          }));
  const periodWord = compareLabel
    ? compareLabel.replace(/^vs /, "")
    : undefined;
  const complete = s.partialFrom != null ? s.points.slice(0, -1) : s.points;
  const peak = complete.reduce<{ t: number; v: number } | null>(
    (a, p) => (p.v != null && (!a || p.v > a.v) ? { t: p.t, v: p.v } : a),
    null,
  );
  const takeaway = s.compare
    ? trendTakeaway({
        points: s.points,
        compare: s.compare,
        periodLabel: periodWord,
        weekdays: grain === "day",
        mode: metric === "sph" ? "mean" : "sum",
      })
    : peak && grain === "week"
      ? `Best full week: w/c ${F.dateShort(peak.t)} at ${fmt(peak.v)}`
      : trendTakeaway({
          points: s.points,
          compare: s.compare,
          periodLabel: periodWord,
          weekdays: grain === "day",
          mode: metric === "sph" ? "mean" : "sum",
        });
  const onBrush = (from: number, to: number) => {
    const a = Math.max(
      filters.from,
      ds.dayStart.findIndex((t) => t + 86_400_000 > from),
    );
    let b = ds.dayStart.findIndex((t) => t > to) - 1;
    if (b < 0) b = filters.to;
    if (b < a) return;
    const label2 = F.dateRange(ds.days[a], ds.days[b]);
    showToast({
      tone: "neutral",
      title: `Zoom to ${label2}`,
      detail: "Sets a custom date range for every page",
      action: {
        label: "Apply",
        onAction: () => update({ r: rangeToken(ds.days[a], ds.days[b]) }),
      },
    });
  };
  return (
    <Panel
      span={8}
      id="overview-trend"
      title={`${label} ${grain === "hour" ? "by hour" : grain === "week" ? "by week" : "by day"}`}
      takeaway={takeaway}
      sources={
        s.points.length
          ? metric === "sph"
            ? ["APP", "CTR", "BO"]
            : ["APP", "CTR"]
          : undefined
      }
      controls={
        <Segmented
          label="Trend metric"
          value={metric}
          onChange={(v) => setMetric(v)}
          options={[...TREND_OPTS]}
        />
      }
      exploreHref={href("/admin/explore", {
        "ex.mode": "trend",
        "ex.y": metric,
      })}
      csv={() => ({
        filename: `overview-${metric}`,
        rows: [
          ["Date", label, compareLabel ?? "Compare"],
          ...s.points.map((p, i) => [
            new Date(p.t).toISOString().slice(0, grain === "hour" ? 16 : 10),
            p.v,
            s.compare?.[i]?.v ?? null,
          ]),
        ],
      })}
      footnote={
        grain === "hour"
          ? undefined
          : `${s.partialFrom != null ? `Dashed: the latest week so far (${s.partialDays} of 7 days). ` : ""}Shift-drag across the chart to zoom every page to those days.`
      }
      bodyHeight={280}
    >
      {({ tableView }) => (
        <LineChart
          tableView={tableView}
          height={280}
          area={metric !== "sph"}
          series={[
            {
              key: metric,
              label,
              points: s.points,
              projectFrom: s.partialFrom,
            },
            ...(s.compare
              ? [
                  {
                    key: `${metric}-cmp`,
                    label: compareLabel ?? "Compare",
                    points: s.compare,
                    ghost: true,
                  },
                ]
              : []),
          ]}
          compareLabel={periodWord}
          annotations={annotations}
          yFormat={fmt}
          legend={false}
          onBrush={grain !== "hour" ? onBrush : undefined}
          ariaLabel={`${label} ${grain === "hour" ? "by hour" : "by day"}, with ${compareLabel ?? "no comparison"}`}
        />
      )}
    </Panel>
  );
}

/* ---------------- what changed ---------------- */

interface Change {
  key: string;
  label: string;
  detail: string;
  impact: string;
  up: boolean;
  good: boolean;
  to?: string;
  onClick?: () => void;
}

function useChanges(openItem: (id: string) => void): Change[] | null {
  const { compare } = useAdminData();
  const href = useAdminHref();
  const movers = useMovers(8);
  const svc = useBreakdown("served_in_interval", "screen");
  return useMemo(() => {
    if (!compare || compare.stackDays?.length) return null;
    const all: (Mover & { score: number })[] = [
      ...movers.up,
      ...movers.down,
    ].map((m) => ({ ...m, score: Math.abs(m.impact) }));
    all.sort((a, b) => b.score - a.score);
    const out: Change[] = [];
    const seen = new Set<string>();
    // One mover per lens first (an item, a film, a channel…), so the list explains rather than repeats.
    const firstPass = new Set<string>();
    const ordered = [
      ...all.filter((m) => !firstPass.has(m.grain) && firstPass.add(m.grain)),
      ...all,
    ];
    const picked: typeof all = [];
    for (const m of ordered) {
      if (picked.length >= 4) break;
      const id = `${m.grain}:${m.key}`;
      if (seen.has(id)) continue;
      seen.add(id);
      picked.push(m);
    }
    // Picked for variety, shown by size, so the ranks read top-down.
    picked.sort((a, b) => b.score - a.score);
    for (const m of picked) {
      const id = `${m.grain}:${m.key}`;
      const up = m.impact > 0;
      const base = {
        key: id,
        up,
        good: up,
        impact: `${up ? "+" : F.MINUS}${F.inrCompact(Math.abs(m.impact))}`,
      };
      if (m.metric === "sph") {
        const admits =
          Math.abs(m.value - m.prev) > 0
            ? Math.abs(m.impact / (m.value - m.prev))
            : 0;
        const name =
          m.grain === "movie"
            ? movieShort(m.key === "earlier" ? null : m.key)
            : m.label;
        out.push({
          ...base,
          label: `${name} spend per head`,
          detail: `${m.delta.text} across ${F.countCompact(admits)} admits`,
          to:
            m.grain === "movie"
              ? href("/admin/sales", undefined, {
                  m: [m.key === "earlier" ? null : m.key],
                })
              : href("/admin/sales", { "sl.dp": m.key }),
        });
      } else if (m.grain === "item") {
        out.push({
          ...base,
          label: m.label,
          detail: `Net sales ${m.delta.text}`,
          onClick: () => openItem(m.key),
        });
      } else if (m.grain === "channel") {
        out.push({
          ...base,
          label: channelLabel(m.key),
          detail: `Net sales ${m.delta.text}`,
          to: href("/admin/sales", undefined, { ch: [m.key as "app-seat"] }),
        });
      } else {
        out.push({
          ...base,
          label:
            CATEGORY_LABEL[m.key as keyof typeof CATEGORY_LABEL] ?? m.label,
          detail: `Net sales ${m.delta.text}`,
          to: href("/admin/sales", { "sl.cat": m.key }),
        });
      }
    }
    // The largest swing in a ratio metric: service level by screen.
    const swing = svc
      .filter((r) => r.delta?.abs != null && !r.delta.noChange)
      .sort((a, b) => Math.abs(b.delta!.abs!) - Math.abs(a.delta!.abs!))[0];
    if (swing && Math.abs(swing.delta!.abs!) >= 0.01) {
      const up = swing.delta!.abs! > 0;
      out.push({
        key: `svc:${swing.key}`,
        label: `${swing.label} served in interval`,
        detail: `${swing.value != null ? F.pct(swing.value, 1) : F.DASH} now, ${swing.delta!.text}`,
        impact: F.pp(swing.delta!.abs!),
        up,
        good: up,
        to: href("/admin/operations", undefined, { s: [Number(swing.key)] }),
      });
    }
    return out;
  }, [compare, movers, svc, href, openItem]);
}

function WhatChanged({ openItem }: { openItem: (id: string) => void }) {
  const { compareLabel } = useAdminData();
  const changes = useChanges(openItem);
  return (
    <Panel
      span={4}
      title="What changed"
      takeaway={
        changes?.length
          ? `The ${changes.length} largest moves ${compareLabel ?? ""}`.trim()
          : "Nothing moved beyond the noise floor"
      }
      sources={["APP", "CTR", "BO"]}
      bodyHeight={280}
    >
      {!changes ? (
        <EmptyState
          size="panel"
          title="No comparison"
          body="Pick a comparison period in the filter bar to see what moved. Today-only ranges compare with the usual day in the band above."
        />
      ) : !changes.length ? (
        <EmptyState
          size="panel"
          title="Steady"
          body="No item, film, channel or screen moved beyond its noise floor."
        />
      ) : (
        <ol className="-mx-2">
          {changes.map((c, i) => {
            const Icon = c.up ? ArrowUpRight : ArrowDownRight;
            const inner = (
              <>
                <span className="w-4 shrink-0 text-caption text-fg-3 tnum">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label text-fg">
                    {c.label}
                  </span>
                  <span className="block truncate text-caption text-fg-2 tnum">
                    {c.detail}
                  </span>
                </span>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-0.5 text-label font-semibold tnum",
                    c.good ? "text-success" : "text-danger",
                  )}
                >
                  <Icon size={16} strokeWidth={1.75} aria-hidden />
                  {c.impact}
                </span>
                <ChevronRight
                  size={16}
                  strokeWidth={1.75}
                  aria-hidden
                  className="shrink-0 text-fg-3 opacity-0 transition-opacity group-hover:opacity-100"
                />
              </>
            );
            const cls =
              "group flex min-h-13 w-full items-center gap-3 rounded-xs px-2 py-1.5 text-left transition-colors hover:bg-tonal";
            return (
              <li
                key={c.key}
                className="border-b border-hairline last:border-b-0"
              >
                {c.to ? (
                  <Link to={c.to} className={cls}>
                    {inner}
                  </Link>
                ) : (
                  <button type="button" onClick={c.onClick} className={cls}>
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

/* ---------------- the guest journey (all sources) ---------------- */

function JourneyFunnel() {
  const href = useAdminHref();
  const navigate = useNavigate();
  const { compareLabel } = useAdminData();
  const [admits, passed, engaged, ordered, served, sii] = useMetrics(
    [
      "fn_admits",
      "walk_past",
      "sa_journey_engaged",
      "orders",
      "sa_interval_served",
      "served_in_interval",
    ],
    { noSpark: true },
  );
  const v = (m: typeof admits) => m.value ?? 0;
  const c = (m: typeof admits) => m.compare ?? undefined;
  const stages = [
    {
      key: "admits",
      label: "Admits",
      value: v(admits),
      compare: c(admits),
      source: ["BO" as const],
      note: "Guests scanned in for these shows",
    },
    {
      key: "passed",
      label: "Passed the concession",
      value: v(passed),
      compare: c(passed),
      source: ["CV" as const],
      note: "Parties whose path crossed the concession frontage (CV preview)",
    },
    {
      key: "engaged",
      label: "Started buying: app cart or queue",
      value: v(engaged),
      compare: c(engaged),
      source: ["APP" as const, "CV" as const],
      note: "App sessions that added to cart plus parties who joined the queue (CV preview)",
    },
    {
      key: "ordered",
      label: "Ordered",
      value: v(ordered),
      compare: c(ordered),
      source: ["APP" as const, "CTR" as const],
      note: "Paid orders, app and walk-up",
    },
    {
      key: "served",
      label: "Served before the interval ended",
      value: v(served),
      compare: c(served),
      source: ["CTR" as const, "BO" as const],
      note: `Interval orders handed over in time: ${sii.display} of interval orders`,
    },
  ];
  const owners: Record<string, string> = {
    admits: "/admin/sales",
    passed: "/admin/footfall",
    engaged: "/admin/guests",
    ordered: "/admin/sales",
    served: "/admin/operations",
  };
  const empty = !admits.value;
  return (
    <Panel
      span={12}
      id="overview-journey"
      title="The guest journey, all sources"
      takeaway={empty ? "No admits in this slice" : funnelTakeaway(stages)}
      sources={["BO", "CV", "APP", "CTR"]}
      preview
      empty={empty ? { title: "No shows match these filters" } : undefined}
      footnote="Each stage comes from a different source, so units shift: guests at the door, parties at the frontage, orders at the till. Click a stage to open the page that owns it. CV stages are a simulated preview."
      bodyHeight={260}
    >
      {({ tableView }) => (
        <Funnel
          tableView={tableView}
          stages={stages}
          onSelect={(k) =>
            navigate(
              href(
                owners[k],
                owners[k] === "/admin/guests" ? { "gu.stage": k } : undefined,
              ),
            )
          }
          compareLabel={compareLabel?.replace(/^vs /, "") ?? "Compare"}
          ariaLabel="Guest journey from admits to orders served before the interval ended"
        />
      )}
    </Panel>
  );
}

/* ---------------- by film ---------------- */

interface FilmRow {
  key: string;
  movieId: string | null;
  admits: number | null;
  net: number | null;
  sph: number | null;
  sphDelta: Delta | null;
  /** Opening date when the film has no shows in the compare period (so no change can be shown). */
  opened: string | null;
  strike: number | null;
  served: number | null;
  rating: number | null;
}

function FilmTable() {
  const wide = useWide();
  const d = useAdminData();
  const [params, update] = useGlobalParams();
  const rows = useMemo<FilmRow[]>(() => {
    const opts = { filters: { movies: [], screens: [] } };
    const by = (id: string) =>
      new Map(computeBreakdown(d, id, "movie", opts).map((r) => [r.key, r]));
    const admits = by("admits");
    const sph = by("sph");
    const strike = by("strike_rate");
    const served = by("served_in_interval");
    const rating = by("rating");
    const net = by("net_sales");
    const films = filmDefs(d.ds.days);
    const openedAfterCompare = (k: string) => {
      const f = films.find((x) => x.movieId === k);
      return f && d.compare && f.openDay > d.compare.to ? F.dateShort(d.ds.days[f.openDay]) : null;
    };
    return [...admits.keys()]
      .filter((k) => (admits.get(k)?.value ?? 0) > 0)
      .map((k) => ({
        key: k,
        movieId: k === "earlier" ? null : k,
        admits: admits.get(k)?.value ?? null,
        net: net.get(k)?.value ?? null,
        sph: sph.get(k)?.value ?? null,
        sphDelta: sph.get(k)?.delta ?? null,
        opened: openedAfterCompare(k),
        strike: strike.get(k)?.value ?? null,
        served: served.get(k)?.value ?? null,
        rating: rating.get(k)?.value ?? null,
      }))
      .sort((a, b) => (b.admits ?? 0) - (a.admits ?? 0));
  }, [d]);
  const active = params.m.length === 1 ? (params.m[0] ?? "earlier") : null;
  const toggle = (r: FilmRow) => {
    if (active === r.key) update({ m: [], s: [] });
    else update({ m: [r.movieId], s: [] });
  };
  const best = rows
    .filter((r) => r.sph != null)
    .sort((a, b) => b.sph! - a.sph!)[0];
  const cols: Column<FilmRow>[] = [
    {
      key: "film",
      header: "Film",
      sticky: true,
      width: "10rem",
      value: (r) => movieTitle(r.movieId),
      render: (r) => {
        const mv = MOVIES.find((m) => m.id === r.movieId);
        return (
          <span className="flex min-w-0 items-center gap-2.5">
            {mv ? (
              <span className="h-11 w-8 shrink-0 overflow-hidden rounded-[4px]">
                <PosterArt movie={mv} className="h-full w-full" />
              </span>
            ) : (
              <span
                className="h-11 w-8 shrink-0 rounded-[4px] bg-surface-muted"
                aria-hidden
              />
            )}
            <span className="min-w-0">
              <span className="block truncate text-label text-fg">
                {movieTitle(r.movieId)}
              </span>
              <span
                className="block truncate text-caption text-fg-2"
                title={r.opened ? `${movieTitle(r.movieId)} opened ${r.opened}, after the comparison period, so it has no change to show` : undefined}
              >
                {r.net != null ? `${F.inrCompact(r.net)}${r.opened ? "" : " net"}` : ""}
                {r.opened ? " · new" : ""}
              </span>
            </span>
          </span>
        );
      },
    },
    {
      key: "admits",
      header: "Admits",
      numeric: true,
      value: (r) => r.admits,
      format: (v) => F.count(Number(v)),
      inlineBar: {},
    },
    {
      key: "sph",
      header: "SPH",
      unit: "₹",
      numeric: true,
      value: (r) => r.sph,
      format: (v) => F.inr(Number(v)),
    },
    {
      key: "strike",
      header: "Strike",
      numeric: true,
      value: (r) => r.strike,
      format: (v) => F.pct(Number(v), 0),
    },
    {
      key: "served",
      header: "On time",
      headerTitle: "Served before the interval ended (interval orders)",
      numeric: true,
      value: (r) => r.served,
      format: (v) => F.pct(Number(v), 1),
    },
    {
      key: "rating",
      header: "Rating",
      numeric: true,
      value: (r) => r.rating,
      format: (v) => F.rating(Number(v)),
    },
  ];
  return (
    <Panel
      span={wide ? 7 : 12}
      id="overview-films"
      title="By film"
      takeaway={
        best
          ? `${movieTitle(best.movieId)} earns the most per head at ${F.inr(best.sph!)}${active ? "; filtered to one film" : ""}`
          : "No shows in this range"
      }
      sources={["BO", "APP", "CTR"]}
      footnote={
        active
          ? "Click the highlighted film again, or remove its chip above, to clear the filter."
          : "Click a film to filter every page to it. Screens map 1:1 to films."
      }
      flush
    >
      <DataTable<FilmRow>
        label="Films"
        rows={rows}
        columns={cols}
        rowKey={(r) => r.key}
        itemLabel={["film", "films"]}
        tools={false}
        onRowClick={toggle}
        activeKey={active}
        rowDimmed={(r) => active != null && r.key !== active}
        defaultSort={{ key: "admits", dir: "desc" }}
      />
    </Panel>
  );
}

/* ---------------- hour × weekday ---------------- */

const HW_OPTS = [
  { value: "net_sales", label: "Sales" },
  { value: "orders", label: "Orders" },
  { value: "queue_wait", label: "Queue wait" },
] as const;

function HourWeekday() {
  const wide = useWide();
  const { ds, filters } = useAdminData();
  const [raw, setMetric] = usePageParam("ov.hw", "net_sales");
  const metric = (
    HW_OPTS.some((o) => o.value === raw) ? raw : "net_sales"
  ) as (typeof HW_OPTS)[number]["value"];
  const single = filters.from === filters.to;
  const to = single ? filters.to : Math.min(filters.to, ds.today - 1);
  const grid = useGrid(metric, "weekday", "hourOfDay", { filters: { to } });
  const nByWd = useMemo(() => {
    const n = new Array(7).fill(0);
    for (let d = filters.from; d <= to; d++) n[ds.weekday[d]]++;
    return n;
  }, [ds, filters.from, to]);
  const additive = metric !== "queue_wait";
  const rows = grid.rows.filter((r) => nByWd[Number(r.key)] > 0);
  const cols = grid.cols
    .filter((c) => Number(c.key) >= 10 && Number(c.key) <= 25)
    .map((c) => ({
      key: c.key,
      label: F.hourLabel(Number(c.key)).replace(" ", ""),
    }));
  const cells = grid.cells
    .filter(
      (c) =>
        nByWd[Number(c.row)] > 0 && Number(c.col) >= 10 && Number(c.col) <= 25,
    )
    .map((c) => ({
      row: c.row,
      col: c.col,
      value:
        c.value == null
          ? null
          : additive
            ? c.value / nByWd[Number(c.row)]
            : c.value,
    }));
  const fmt =
    metric === "net_sales"
      ? (v: number) => F.inrCompact(v)
      : metric === "orders"
        ? (v: number) => (v < 10 ? v.toFixed(1) : F.count(v))
        : (v: number) => F.mss(v);
  const top = cells.reduce<(typeof cells)[number] | null>(
    (a, b) => (b.value != null && (!a || b.value > (a.value ?? -1)) ? b : a),
    null,
  );
  const noun =
    metric === "net_sales"
      ? "net sales an hour"
      : metric === "orders"
        ? "orders an hour"
        : "median queue wait";
  const takeaway = top
    ? `${metric === "queue_wait" ? "Longest waits" : "Busiest"}: ${F.WEEKDAY_LONG[Number(top.row)]}s at ${F.hourLabel(Number(top.col))}, ${metric === "net_sales" ? F.inrCompact(top.value!) : metric === "orders" ? F.dec1(top.value!) : F.mss(top.value!)} ${noun}${additive && !single ? " on average" : ""}`
    : "No trading in this range";
  return (
    <Panel
      span={wide ? 5 : 12}
      id="overview-hours"
      title="Hour × weekday"
      takeaway={takeaway}
      sources={metric === "queue_wait" ? ["CV"] : ["APP", "CTR"]}
      preview={metric === "queue_wait"}
      controls={
        wide ? undefined : (
          <Segmented
            label="Heatmap metric"
            value={metric}
            onChange={(v) => setMetric(v)}
            options={[...HW_OPTS]}
          />
        )
      }
      footnote={`${additive ? "Average per hour across" : "Median across"} ${to - filters.from + 1} complete day${to === filters.from ? "" : "s"}${metric === "queue_wait" ? "; queue wait is venue-wide (CV preview), so screen and film filters don't apply" : ""}.`}
      bodyHeight={260}
    >
      {({ tableView }) => (
        <div>
          {/* In the narrow 5-column slot the toggle sits in the body, so the title and takeaway keep the header's width. */}
          {wide && (
            <Segmented
              className="mb-3"
              label="Heatmap metric"
              value={metric}
              onChange={(v) => setMetric(v)}
              options={[...HW_OPTS]}
            />
          )}
          <Heatmap
            tableView={tableView}
            rows={rows}
            cols={cols}
            cells={cells}
            scale="seq-a"
            valueFormat={fmt}
            legendLabel={
              metric === "net_sales"
                ? "Net sales per hour"
                : metric === "orders"
                  ? "Orders per hour"
                  : "Median queue wait (m:ss)"
            }
            rowHeight={rows.length <= 2 ? 40 : 30}
            ariaLabel={`${HW_OPTS.find((o) => o.value === metric)!.label} by weekday and hour`}
          />
        </div>
      )}
    </Panel>
  );
}

/* ---------------- needs attention ---------------- */

function NeedsAttention() {
  const alerts = useAlerts();
  const href = useAdminHref();
  const top = alerts.slice(0, 4);
  const crit = alerts.filter((a) => a.severity === "critical").length;
  return (
    <Panel
      span={6}
      title="Needs attention"
      takeaway={
        alerts.length
          ? `${alerts.length} open alert${alerts.length === 1 ? "" : "s"}${crit ? `, ${crit} critical` : ""}; the worst first`
          : "Nothing needs you in this range"
      }
      controls={
        <Link
          to={href("/admin/alerts")}
          className="inline-flex h-8 items-center gap-0.5 rounded-full px-3 text-label font-semibold text-fg hover:bg-tonal"
        >
          View all
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
        </Link>
      }
      bodyHeight={220}
    >
      {!top.length ? (
        <div className="flex min-h-55 flex-col items-center justify-center text-center">
          <p className="text-title-2 text-fg">All clear.</p>
          <p className="mt-1 text-label text-fg-2">
            No rule has been breached in this range.
          </p>
        </div>
      ) : (
        <ul className="-mx-2">
          {top.map((a) => {
            const meta = SEVERITY_META[a.severity];
            const Icon = meta.icon;
            return (
              <li
                key={a.key}
                className="border-b border-hairline last:border-b-0"
              >
                <Link
                  to={a.href}
                  className="group flex items-start gap-3 rounded-xs px-2 py-2.5 transition-colors hover:bg-tonal"
                >
                  <Icon
                    size={20}
                    strokeWidth={1.75}
                    aria-hidden
                    className={cn("mt-0.5 shrink-0", meta.iconCls)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-caption text-fg-2">
                      <span className="font-semibold text-fg">
                        {meta.label}
                      </span>{" "}
                      · {a.category} · {F.dateShort(a.at)} {F.clock(a.at)}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-label text-fg">
                      {a.title}
                    </span>
                  </span>
                  <span className="mt-0.5 inline-flex shrink-0 items-center gap-0.5 text-label font-semibold text-fg opacity-80 group-hover:opacity-100">
                    {a.action}
                    <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ---------------- menu snapshot ---------------- */

const CLASS_ORDER = ["Star", "Plowhorse", "Puzzle", "Dog"] as const;
const CLASS_HINT: Record<(typeof CLASS_ORDER)[number], string> = {
  Star: "feature",
  Plowhorse: "reprice",
  Puzzle: "promote",
  Dog: "fix or drop",
};

function MenuSnapshot({ openItem }: { openItem: (id: string) => void }) {
  const href = useAdminHref();
  const { compareLabel } = useAdminData();
  const top = useBreakdown("contribution", "item", { sort: "value", limit: 5 });
  const classes = useBreakdown("me_class", "item", { noCompare: true });
  const counts = useMemo(() => {
    const c: Record<string, string[]> = {
      Star: [],
      Plowhorse: [],
      Puzzle: [],
      Dog: [],
    };
    for (const r of classes)
      if (r.value != null) c[meClassLabel(r.value)].push(r.label);
    return c;
  }, [classes]);
  const data = top
    .filter((r) => r.value != null)
    .map((r) => ({
      key: r.key,
      label: r.label,
      value: Math.round(r.value!),
      compare: r.compare != null ? Math.round(r.compare) : undefined,
    }));
  return (
    <Panel
      span={6}
      title="Menu snapshot"
      takeaway={
        data.length
          ? `${data[0].label} earns the most contribution at ${F.inrCompact(data[0].value!)}; ${counts.Star.length} stars on the menu`
          : "No sales in this range"
      }
      sources={["APP", "CTR"]}
      controls={
        <Link
          to={href("/admin/recipes", { "rc.tab": "matrix" })}
          className="inline-flex h-8 items-center gap-0.5 rounded-full px-3 text-label font-semibold text-fg hover:bg-tonal"
        >
          Matrix
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
        </Link>
      }
      footnote="Contribution = net sales − cost of goods at today's recipes. Click a bar for the item."
      bodyHeight={220}
    >
      {({ tableView }) => (
        <div>
          <BarChart
            tableView={tableView}
            data={data}
            valueFormat={F.inrCompact}
            onSelect={openItem}
            valueLabel="Contribution"
            compareLabel={compareLabel?.replace(/^vs /, "")}
            ariaLabel="Top five items by contribution"
          />
          <ul
            className="mt-4 grid grid-cols-4 gap-2"
            aria-label="Items per menu-engineering class"
          >
            {CLASS_ORDER.map((k) => (
              <li
                key={k}
                className="rounded-sm bg-surface-muted px-3 py-2"
                title={counts[k].join(", ")}
              >
                <span className="flex items-center gap-1 text-caption text-fg-2">
                  {k === "Star" && (
                    <Star
                      size={16}
                      strokeWidth={1.75}
                      aria-hidden
                      className="text-mark"
                    />
                  )}
                  {k}s
                </span>
                <span className="block adm-figure-sm text-fg">
                  {counts[k].length}
                </span>
                <span className="block truncate text-caption text-fg-2">
                  {CLASS_HINT[k]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

/* ---------------- page ---------------- */

export default function OverviewPage() {
  const { isLive, ds, ctx, filters } = useAdminData();
  const [, update] = useGlobalParams();
  const [itemId, setItem] = useItemParam("ov.item");
  const [ivIdx, setIv] = useShowParam("ov.interval");
  // Today-only before the doors open: nothing has traded yet, so the pillars would read ₹0 and dashes.
  const preOpen =
    filters.from === ds.today && filters.to === ds.today && ctx.nowMin < 600;
  return (
    <div className="space-y-(--adm-gap)">
      {isLive ? <TonightBand onOpenInterval={setIv} /> : <PeriodStrip />}
      {preOpen ? (
        <div className="rounded-lg border border-hairline bg-surface px-6 py-10">
          <EmptyState
            size="panel"
            title="Nothing has traded yet today"
            body="The counter opens before the first show. Yesterday's close is in the band above; the last 7 days give the fuller picture."
            action={{
              label: "Show the last 7 days",
              onClick: () => update({ r: "7d" }),
            }}
          />
        </div>
      ) : (
        <>
          <PillarRow />
          <PanelGrid>
            <SalesTrend />
            <WhatChanged openItem={setItem} />
            <JourneyFunnel />
            <FilmTable />
            <HourWeekday />
            <NeedsAttention />
            <MenuSnapshot openItem={setItem} />
          </PanelGrid>
        </>
      )}
      <ItemDrawer productId={itemId} onClose={() => setItem(null)} />
      <IntervalDrawer showIdx={ivIdx} onClose={() => setIv(null)} />
    </div>
  );
}
