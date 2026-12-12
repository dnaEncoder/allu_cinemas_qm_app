/* Detail page evidence panels (plan §4.9): redemptions over time (active window shaded, app orders as
   context on its own axis), who redeems (tier share vs app-order share, new-guest share), basket shape
   (with / without the code, minimum-spend marker, stretch), what they buy (over-indexed items) and the
   ROI workings (a plain figures table, labelled Estimate). */
import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import { Legend, LineChart, BarChart, Histogram, niceTicks } from "../../charts";
import { DAY_MS } from "../../data/calendar";
import { TIER_IDS, TIER_LABEL } from "../../data/entities";
import type { DiscountDef, TierId } from "../../data/types";
import * as F from "../../metrics/format";
import { useAdminData, useBreakdown, useSeries } from "../../metrics/hooks";
import type { Filters, MetricValue } from "../../metrics/types";
import { Panel, Tooltip } from "../../ui";
import { rupees } from "./model";
import { basketShape, overIndexed, workingsOf, type CodeMetricId } from "./stats";

const APP: Filters["channels"] = ["app-seat", "app-pickup"];
/** Below this many redemptions, patterns are noise: say so instead of reading them. */
const FEW = 20;
/** Counts axis: hide the half-steps small domains produce ("1, 1, 2, 2"). */
const intTick = (v: number) => (Number.isInteger(v) ? F.count(v) : "");
const ZERO_CUT = { cutMin: undefined, stackDays: undefined };

/* ---------------- redemptions over time ---------------- */

export function RedemptionsOverTime({ def, chartFrom, chartTo, active, filters }: { def: DiscountDef; chartFrom: number; chartTo: number; active: { from: number; to: number } | null; filters: Filters }) {
  const { ds } = useAdminData();
  const hourly = chartTo - chartFrom < 2;
  const grain = hourly ? "hour" : "day";
  const appCh = filters.channels.length ? filters.channels.filter((c) => c !== "walkup") : APP;
  const red = useSeries("redemptions", grain, { filters: { promo: def.code, from: chartFrom, to: chartTo, ...ZERO_CUT }, noCompare: true });
  const ord = useSeries("orders", grain, { filters: { from: chartFrom, to: chartTo, channels: appCh.length ? appCh : APP, ...ZERO_CUT }, noCompare: true });
  const [hoverT, setHoverT] = useState<number | null>(null);

  const rPts = red.points.map((p) => ({ t: p.t, v: p.v ?? 0 }));
  const oPts = ord.points.map((p) => ({ t: p.t, v: p.v ?? 0 }));
  const total = rPts.reduce((s, p) => s + p.v, 0);
  const shade = hourly
    ? def.createdAt != null && def.createdAt > ds.dayStart[ds.today]
      ? [{ from: def.createdAt, to: Math.max(def.createdAt + 15 * 60_000, rPts[rPts.length - 1]?.t ?? def.createdAt), label: `Live from ${F.clock(def.createdAt)}` }]
      : []
    : active && (active.from > chartFrom || active.to < chartTo)
      ? [{ from: ds.dayStart[active.from] - DAY_MS / 2, to: ds.dayStart[Math.min(active.to, ds.today)] + DAY_MS / 2, label: def.status === "ended" ? "Ran" : "Active" }]
      : [];
  // Align the two plots' left edges: pad tick labels to the longer axis's widest label.
  const width = Math.max(...[rPts, oPts].map((pts) => F.count(niceTicks(0, Math.max(1, ...pts.map((p) => p.v)), 4).max).length));
  const pad = (s: string) => s.padStart(width, " ");
  const rMax = Math.max(0, ...rPts.map((p) => p.v));

  const takeaway = useMemo(() => {
    if (!total) return "No redemptions yet in this window.";
    const activeDays = active ? Math.max(1, active.to - active.from + 1) : 1;
    if (hourly) {
      const peak = rPts.reduce((b, p) => (p.v > b.v ? p : b), rPts[0]);
      return `${F.count(total)} ${total === 1 ? "redemption" : "redemptions"} since it went live today; most in the ${F.clock(peak.t)} hour (${F.count(peak.v)}).`;
    }
    // Weekday pattern: share of redemptions on Fri–Sun.
    let wk = 0;
    rPts.forEach((p, i) => {
      const wd = ds.weekday[chartFrom + i];
      if (wd === 0 || wd === 5 || wd === 6) wk += p.v;
    });
    const per = total / activeDays;
    const since = def.status === "ended" ? "over its run" : def.startDay <= chartFrom ? `since ${F.dateShort(ds.days[chartFrom])}` : `since it started on ${F.dateShort(ds.days[def.startDay])}`;
    const peak = rPts.reduce((b, p) => (p.v > b.v ? p : b), rPts[0]);
    return `${F.count(total)} redemptions ${since}, about ${F.dec1(per)} a day; Fri–Sun carry ${F.pct(wk / total, 0)}. Busiest day ${F.dateWithDay(peak.t)} (${F.count(peak.v)}).`;
  }, [total, active, hourly, rPts, ds, chartFrom, def.status, def.startDay]);

  const xFormat = hourly ? (t: number) => F.clock(t) : (t: number) => F.dateWithDay(t);
  return (
    <Panel
      span={8}
      title="Redemptions over time"
      takeaway={takeaway}
      sources={["APP"]}
      legend={<Legend items={[{ key: "r", label: `Redemptions of ${def.code}`, color: "var(--viz-1)", kind: "rect" }, { key: "o", label: "All app orders (context)", color: "var(--viz-3)", kind: "line" }, ...(shade.length ? [{ key: "s", label: shade[0].label, color: "var(--viz-ghost)", kind: "rect" as const }] : [])]} />}
      footnote={`${hourly ? "Per hour" : "Per day"}, ${F.dateRange(ds.days[chartFrom], ds.days[chartTo])}. App orders sit on their own axis below so the scales never mix.`}
      csv={() => ({ filename: `${def.code.toLowerCase()}-redemptions`, rows: [["Time", "Redemptions", "App orders"], ...rPts.map((p, i) => [xFormat(p.t), p.v, oPts[i]?.v ?? 0])] })}
    >
      {({ tableView }) => (
        <div className="space-y-2">
          <div>
            <p className="mb-1 text-label text-fg-2">Redemptions {hourly ? "per hour" : "per day"}</p>
            <LineChart
              height={190}
              series={[{ key: "r", label: "Redemptions", points: rPts, color: "var(--viz-1)" }]}
              area
              zero
              yDomain={rMax <= 4 ? [0, 4] : undefined}
              shade={shade}
              yFormat={(v) => F.count(v)}
              yTickFormat={(v) => pad(intTick(v))}
              xFormat={xFormat}
              hoverT={hoverT}
              onHoverT={setHoverT}
              hideXLabels={!tableView}
              legend={false}
              tableView={tableView}
              ariaLabel={`${def.code} redemptions ${hourly ? "per hour" : "per day"}`}
            />
          </div>
          {!tableView && (
            <div>
              <p className="mb-1 text-label text-fg-2">All app orders {hourly ? "per hour" : "per day"}</p>
              <LineChart
                height={104}
                series={[{ key: "o", label: "App orders", points: oPts, color: "var(--viz-3)" }]}
                zero
                shade={shade.map((s) => ({ ...s, label: undefined }))}
                yFormat={(v) => F.count(v)}
                yTickFormat={(v) => pad(F.count(v))}
                xFormat={xFormat}
                hoverT={hoverT}
                onHoverT={setHoverT}
                legend={false}
                ariaLabel={`All app orders ${hourly ? "per hour" : "per day"}`}
              />
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ---------------- who redeems ---------------- */

export function WhoRedeems({ def, filters, newGuest }: { def: DiscountDef; filters: Partial<Filters>; newGuest: MetricValue }) {
  const red = useBreakdown("redemptions", "tier", { filters: { ...filters, promo: def.code }, noCompare: true, sort: "natural" });
  const ord = useBreakdown("orders", "tier", { filters: { ...filters, channels: APP }, noCompare: true, sort: "natural" });
  const tiers = TIER_IDS.map((t) => red.find((r) => r.key === t)).filter((r): r is (typeof red)[number] => !!r);
  const rt = tiers.reduce((s, r) => s + (r.value ?? 0), 0);
  const ot = ord.filter((r) => r.key !== "walkup").reduce((s, r) => s + (r.value ?? 0), 0);
  const data = tiers.map((r) => {
    const o = ord.find((x) => x.key === r.key)?.value ?? 0;
    return { key: r.key, label: TIER_LABEL[r.key as TierId] ?? r.label, value: rt ? (r.value ?? 0) / rt : 0, compare: ot ? o / ot : null, note: `${F.count(r.value ?? 0)} redemptions` };
  });
  const over = [...data].filter((d) => d.compare).sort((a, b) => b.value / (b.compare ?? 1) - a.value / (a.compare ?? 1))[0];
  const takeaway = !rt ? "No redemptions in this window." : rt < FEW ? `Only ${F.count(rt)} ${rt === 1 ? "redemption" : "redemptions"} so far: too few to read a tier pattern yet.` : over && over.compare ? `${over.label} members redeem ${F.ratio(over.value / over.compare, 1)} their share of app orders.` : "Redemptions follow the tier mix of app orders.";
  const restricted = def.audience.kind !== "everyone";
  return (
    <Panel
      span={4}
      title="Who redeems"
      takeaway={takeaway}
      sources={["APP"]}
      legend={<Legend items={[{ key: "r", label: "Share of redemptions", color: "var(--viz-1)", kind: "rect" }, { key: "o", label: "Share of app orders", color: "var(--viz-ghost)", kind: "ghost" }]} />}
      footnote={restricted ? (def.audience.kind === "first-order" ? "First-order code: only new app guests can redeem." : `Only ${TIER_LABEL[(def.audience as { min: TierId }).min]} members and above can redeem.`) : undefined}
    >
      {({ tableView }) => (
        <div className="space-y-4">
          <BarChart data={data} orientation="h" valueFormat={(v) => F.pct(v, 0)} sort="none" valueLabel="Share of redemptions" compareLabel="Share of app orders" tableView={tableView} ariaLabel="Share of redemptions by loyalty tier against share of app orders" />
          <div className="flex items-start justify-between gap-4 border-t border-hairline pt-3">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1 text-label text-fg-2">
                New-guest share
                <Tooltip content={newGuest.def.definition}>
                  <span tabIndex={0} className="inline-flex text-fg-3">
                    <Info size={16} strokeWidth={1.75} aria-label="What this means" />
                  </span>
                </Tooltip>
              </p>
              <p className="text-caption text-fg-2">Redemptions that were a guest's first app order</p>
            </div>
            <p className="adm-figure-sm shrink-0 text-fg">{newGuest.display}</p>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ---------------- basket shape ---------------- */

export function BasketShapePanel({ def, filters, stretch }: { def: DiscountDef; filters: Filters; stretch: MetricValue }) {
  const { ctx } = useAdminData();
  const min = def.minSpend ?? null;
  const b = useMemo(() => basketShape(ctx, filters, def.code, min), [ctx, filters, def.code, min]);
  const markers = min ? [{ x: min, label: `Min ${rupees(min)}` }] : [];
  const otherBand = min && b.withoutN ? b.withoutStretch / b.withoutN : null;
  const takeaway =
    b.withN > 0 && b.withN < FEW
      ? `Only ${F.count(b.withN)} redeeming ${b.withN === 1 ? "basket" : "baskets"} so far; the shape settles as more come in.`
      : b.withMedian != null && b.withoutMedian != null
      ? `Median basket ${F.inr(b.withMedian)} with the code against ${F.inr(b.withoutMedian)} without${min && stretch.value != null ? `; ${F.pct(stretch.value, 0)} of redeeming baskets land just above the ${rupees(min)} minimum` : ""}.`
      : "Not enough orders to compare baskets.";
  const fmtX = (v: number) => (v >= b.bins[b.bins.length - 1]?.to ? `${F.inr(v)}+` : F.inr(v));
  return (
    <Panel
      span={6}
      title="Basket shape"
      takeaway={takeaway}
      sources={["APP"]}
      footnote={`Basket before the code, ₹${b.binWidth} bands; the last band holds everything above it. "Without" is app orders that used no code in the same window.`}
    >
      {({ tableView }) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {(["with", "without"] as const).map((k) => (
              <div key={k} className="min-w-0">
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <p className="truncate text-label text-fg-2">{k === "with" ? `With ${def.code}` : "Without a code"}</p>
                  <span className="text-label tnum text-fg">{F.count(k === "with" ? b.withN : b.withoutN)} orders</span>
                </div>
                <Histogram
                  bins={b.bins.map((x) => ({ from: x.from, to: x.to, count: x[k] }))}
                  markers={markers}
                  format={fmtX}
                  noun="orders"
                  countFormat={intTick}
                  height={180}
                  color={k === "with" ? "var(--viz-1)" : "var(--viz-3)"}
                  tableView={tableView}
                  ariaLabel={k === "with" ? `Basket sizes of orders using ${def.code}` : "Basket sizes of app orders without a code"}
                />
              </div>
            ))}
          </div>
          {min ? (
            <div className="flex items-start gap-3 rounded-sm bg-tonal px-3.5 py-3">
              <span className="adm-figure-sm shrink-0 text-fg">{stretch.display}</span>
              <p className="text-label font-medium text-fg-2">
                <span className="text-fg">Min-spend stretch.</span> Redeeming baskets within ₹50 above the {rupees(min)} minimum{otherBand != null ? `, against ${F.pct(otherBand, 0)} of baskets without a code` : ""}. {stretch.value != null && otherBand != null && stretch.value > otherBand * 1.3 ? "The threshold is pulling baskets up." : "Little sign the threshold moves baskets."}
              </p>
            </div>
          ) : (
            <p className="text-label text-fg-2">No minimum spend on this code, so there is no threshold to stretch toward.</p>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ---------------- what they buy ---------------- */

export function WhatTheyBuy({ def, filters }: { def: DiscountDef; filters: Filters }) {
  const { ctx } = useAdminData();
  const r = useMemo(() => overIndexed(ctx, filters, def.code), [ctx, filters, def.code]);
  const rows = r.rows.filter((x) => x.index > 1).slice(0, 6);
  const data = rows.map((x) => ({ key: x.id, label: x.name, value: x.index, note: `${F.pct(x.shareWith, 1)} of units with the code · ${F.pct(x.shareWithout, 1)} without` }));
  const top = rows[0];
  const takeaway = top ? `${top.name} sells ${F.ratio(top.index, 1)} its usual share in orders using ${def.code}.` : "No item stands out in redeeming orders.";
  return (
    <Panel
      span={6}
      title="What they buy"
      takeaway={takeaway}
      sources={["APP"]}
      empty={!rows.length ? { title: "Nothing over-indexes yet", body: "Redeeming orders buy the same mix as other app orders, or there are too few to tell." } : undefined}
      footnote={`Share of units in ${F.count(r.ordersWith)} redeeming orders ÷ share in app orders without a code. 1.0× = the usual mix; items with fewer than ${Math.max(4, Math.ceil(r.ordersWith * 0.03))} units are left out.`}
    >
      {({ tableView }) => <BarChart data={data} orientation="h" valueFormat={(v) => F.ratio(v, 1)} sort="desc" valueLabel="Over-index" tableView={tableView} ariaLabel={`Items over-indexed in orders using ${def.code}`} />}
    </Panel>
  );
}

/* ---------------- ROI workings ---------------- */

export function RoiWorkings({ def, filters, m }: { def: DiscountDef; filters: Filters; m: Record<CodeMetricId, MetricValue> }) {
  const { ctx } = useAdminData();
  const w = useMemo(() => workingsOf(ctx, filters), [ctx, filters]);
  if (!w) return null;
  const rows: { label: string; value: string; note?: string; strong?: boolean }[] = [
    { label: "Redeeming orders", value: F.count(w.orders), note: `${F.count(w.newGuests)} of them a guest's first app order` },
    { label: "Contribution per redeeming order, before the code", value: F.inr(w.perOrder), note: "Net + code discount − recipe cost" },
    { label: "Matched baseline contribution per order", value: w.basePerOrder != null ? F.inr(w.basePerOrder) : F.DASH, note: `Non-redeeming app orders like them; ${F.count(w.matched)} of ${F.count(w.orders)} redeeming orders had a match` },
    { label: "Lift per order from existing guests", value: w.lift != null ? F.inr(w.lift, { signed: true }) : F.DASH, note: "Redeeming − baseline" },
    { label: `× ${F.count(w.existing)} existing-guest redemptions`, value: w.liftTotal != null ? F.inr(w.liftTotal, { signed: true }) : F.DASH },
    { label: "+ Contribution from first app orders", value: F.inr(w.newContribution, { signed: true }), note: "Counted in full as new business" },
    { label: "Incremental contribution (est.)", value: w.incremental != null ? F.inr(w.incremental) : F.DASH, strong: true },
    { label: "Discount cost", value: F.inr(w.cost), note: `Σ discount given under ${def.code}` },
    { label: "ROI", value: m.disc_roi.display, note: "Incremental ÷ discount cost; 1.0× pays for itself", strong: true },
  ];
  const roi = m.disc_roi.value;
  const early = w.orders < FEW ? ` Early read: ${F.count(w.orders)} ${w.orders === 1 ? "order" : "orders"} so far.` : "";
  const takeaway = (roi == null ? "Too few matched orders to estimate a return." : roi >= 1 ? `Each rupee of discount brings back about ${F.inr2(roi)} of contribution.` : `Each rupee of discount brings back only ${F.inr2(roi)}; the code costs more than it earns.`) + early;
  return (
    <Panel
      span={12}
      title="ROI workings"
      takeaway={takeaway}
      sources={["APP", "RCP"]}
      estimate
      tableToggle={false}
      footnote="Method: each redeeming order is compared with non-redeeming app orders of the same day-part, loyalty tier and fulfilment (seat or pickup), at today's recipe costs; guests whose first app order used the code count in full."
      csv={() => ({ filename: `${def.code.toLowerCase()}-roi-workings`, rows: [["Step", "Value", "Note"], ...rows.map((r) => [r.label, r.value, r.note ?? ""])] })}
    >
      <table className="w-full text-label">
        <caption className="sr-only">ROI workings for {def.code}</caption>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className={r.strong ? "border-t border-hairline" : undefined}>
              <th scope="row" className={r.strong ? "py-2.5 pr-4 text-left text-fg" : "py-2 pr-4 text-left font-medium text-fg-2"}>
                {r.label}
              </th>
              <td className={r.strong ? "w-40 py-2.5 text-right tnum text-headline text-fg" : "w-40 py-2 text-right tnum text-fg"}>{r.value}</td>
              <td className="w-[45%] py-2 pl-6 text-caption text-fg-2">{r.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}


