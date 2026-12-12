/* Shows (7) and Basket (5), plan §4.2 row 4.
   Shows: a strip plot of spend per head, one dot per show, one row per film, with the median and the
   compare period's median; a day-part filter (sl.dp, which Overview links to) and SPH by day-part.
   Basket: order values in ₹50 bins with the median and the live promo minimum spends, then the five
   item pairs that share an order most often against chance (lift). */
import { useMemo } from "react";
import { cn } from "@/lib/cn";
import { Histogram, type HistogramBin } from "../../charts";
import { ChartTable } from "../../charts/ChartTable";
import { Legend } from "../../charts/Legend";
import { DeltaText, Panel } from "../../ui";
import { DAY_PARTS, movieTitle } from "../../data/entities";
import type { DayPart } from "../../data/types";
import { useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { Segmented } from "../overview/common/Segmented";
import { useAdminHref } from "../overview/common/links";
import { DotStrip } from "./charts";
import { cap, median, periodPhrase, shareBetween, useBasket, useShowRows, useSplit } from "./model";

/* ---------------- Shows ---------------- */

const DP_OPTS = [{ value: "all", label: "All" }, ...DAY_PARTS.map((d) => ({ value: d.id, label: d.label }))] as { value: "all" | DayPart; label: string }[];
const DP_WORD: Record<DayPart, string> = { matinee: "matinee", afternoon: "afternoon", evening: "evening", night: "night" };

export function ShowsPanel({ dayPart, onDayPart, onOpen }: { dayPart: DayPart | null; onDayPart: (v: DayPart | null) => void; onOpen: (showIdx: number) => void }) {
  const d = useAdminData();
  const { ds, compare, compareLabel } = d;
  const href = useAdminHref();
  const { rows, all, allCompare } = useShowRows(dayPart);
  const byDp = useSplit("sph", "dayPart");
  const period = periodPhrase(d);
  const cmpWord = compare?.stackDays?.length ? `usual ${F.WEEKDAY_LONG[ds.weekday[ds.today]]}` : compareLabel?.replace(/^vs /, "");

  const strip = useMemo(
    () =>
      rows.map((r) => ({
        key: r.key,
        label: r.label,
        median: r.median,
        compareMedian: r.compareN >= 3 ? r.compareMedian : null,
        dots: r.dots.map((s) => ({
          id: String(s.idx),
          x: s.sph,
          title: `${r.key === "earlier" ? "Earlier titles" : movieTitle(r.key)} · ${s.label}`,
          lines: [
            { label: "admits", value: F.count(s.admits) },
            { label: "net sales", value: F.inr(s.net) },
          ],
        })),
      })),
    [rows],
  );

  const takeaway = useMemo(() => {
    if (!all.length) return dayPart ? `No ${DP_WORD[dayPart]} shows with 20+ admits have finished their interval in this range` : "No show has finished its interval in this range yet";
    const withMedian = rows.filter((r) => r.median != null && r.dots.length >= 2);
    // Rank real films against each other; "Earlier titles" only counts when it is all there is to compare.
    const films = withMedian.filter((r) => r.key !== "earlier");
    const ranked = films.length >= 2 ? films : withMedian;
    const med = median(all.map((s) => s.sph))!;
    if (ranked.length >= 2) {
      const top = ranked[0];
      const low = ranked[ranked.length - 1];
      const gap = top.median! - low.median!;
      const name = (r: { key: string; label: string }) => (r.key === "earlier" ? "earlier titles" : r.label);
      const first = `${cap(name(top))} audiences spend most per head${dayPart ? ` at ${DP_WORD[dayPart]} shows` : ""} (median ${F.inr(top.median!)}), ${F.inr(gap)} more than ${name(low)}`;
      const pm = median(allCompare.map((s) => s.sph));
      if (pm != null && period && allCompare.length >= 3 && Math.abs(med - pm) >= 1) return `${first}; the typical show is ${med > pm ? "up" : "down"} ${F.inr(Math.abs(med - pm))} against ${period}`;
      return first;
    }
    return `${all.length} ${all.length === 1 ? "show" : "shows"} so far, median spend per head ${F.inr(med)}`;
  }, [all, allCompare, rows, dayPart, period]);

  const dpRows = DAY_PARTS.map((p) => ({ ...p, m: byDp.get(p.id) ?? null }));

  return (
    <Panel
      span={7}
      id="sl-shows"
      title="Spend per head by show"
      takeaway={takeaway}
      sources={["APP", "CTR", "BO"]}
      legend={
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Legend
            className="mb-0!"
          items={[
            { key: "dot", label: "One show", color: "var(--viz-1)", kind: "dot" },
            { key: "med", label: "Median", color: "var(--fg)", kind: "line" },
            ...(compare ? [{ key: "cmp", label: `Median, ${cmpWord}`, color: "var(--viz-ghost)", kind: "ghost" as const }] : []),
          ]}
          />
          <Segmented label="Day-part" value={dayPart ?? "all"} onChange={(v) => onDayPart(v === "all" ? null : v)} options={DP_OPTS} />
        </div>
      }
      exploreHref={href("/admin/explore", { "ex.mode": "rel", "ex.y": "sph", "ex.x": "occupancy", "ex.by": "show" })}
      csv={() => ({ filename: "sales-shows-sph", rows: [["Show", "Film", "Day-part", "SPH", "Admits", "Net sales"], ...all.map((s) => [ds.shows[s.idx].id, s.movieKey === "earlier" ? "Earlier titles" : movieTitle(s.movieKey), s.dayPart, Math.round(s.sph), s.admits, Math.round(s.net)])] })}
      footnote="Shows with 20+ admits whose interval has ended. SPH = net sales ÷ admits. Click a dot for the show; ←/→ step through a film's shows."
      bodyHeight={320}
    >
      {({ tableView }) => (
        <div className="space-y-4">
          {strip.length ? (
            <DotStrip tableView={tableView} rows={strip} rowHeight={Math.min(64, Math.max(44, Math.floor(220 / strip.length)))} format={(v) => F.inr(v)} xLabel="Spend per head" compareLabel={cmpWord} onSelect={(id) => onOpen(Number(id))} ariaLabel={`Spend per head per show, by film${dayPart ? `, ${DP_WORD[dayPart]} shows` : ""}`} />
          ) : (
            <div className="flex h-40 items-center justify-center rounded-xs bg-surface-muted px-6 text-center text-label text-fg-2">{takeaway}</div>
          )}
          <ul className="grid grid-cols-4 gap-2" aria-label="Spend per head by day-part">
            {dpRows.map((p) => {
              const on = dayPart === p.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => onDayPart(on ? null : p.id)}
                    className={cn(
                      "relative w-full rounded-sm px-3 py-2 text-left transition-colors duration-(--dur-quick)",
                      on ? "bg-accent-soft" : "bg-surface-muted hover:bg-tonal",
                    )}
                  >
                    {on && <span aria-hidden className="absolute inset-y-2 left-0 w-0.75 rounded-r-full bg-mark" />}
                    <span className="block text-caption text-fg-2">{p.label}</span>
                    <span className="block adm-figure-sm text-fg">{p.m?.value == null ? F.DASH : F.inr(p.m.value)}</span>
                    {p.m?.delta ? <DeltaText delta={p.m.delta} size="sm" hidePeriod /> : <span className="block text-caption text-fg-3">No comparison</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}

/* ---------------- Basket ---------------- */

export function BasketPanel({ onOpenItem }: { onOpenItem: (id: string) => void }) {
  const { ctx } = useAdminData();
  const b = useBasket();

  const hist = useMemo(() => {
    const v = b.values;
    if (!v.length) return { bins: [] as HistogramBin[], hi: 0, above: 0 };
    const p98 = v[Math.min(v.length - 1, Math.floor(v.length * 0.98))];
    const hi = Math.max(400, Math.ceil(p98 / 50) * 50);
    const bins: HistogramBin[] = [];
    for (let from = 0; from < hi; from += 50) bins.push({ from, to: from + 50, count: 0 });
    let above = 0;
    for (const x of v) {
      if (x >= hi) above++;
      else bins[Math.floor(x / 50)].count++;
    }
    // Drop empty leading bins (no ₹0–₹50 baskets) so the plot starts where orders start.
    while (bins.length > 1 && bins[0].count === 0) bins.shift();
    return { bins, hi, above };
  }, [b.values]);

  const mins = useMemo(
    () =>
      ctx.discounts
        .filter((dd) => dd.minSpend && dd.status !== "ended")
        .map((dd) => ({ code: dd.code, min: dd.minSpend! }))
        .sort((x, y) => x.min - y.min),
    [ctx.discounts],
  );

  const markers = [...(b.median != null ? [{ x: b.median, label: `Median ${F.inr(b.median)}` }] : []), ...mins.filter((m) => m.min < hist.hi).map((m) => ({ x: m.min, label: `${m.code} ${F.inr(m.min)}` }))];

  const takeaway = useMemo(() => {
    if (!b.orders || b.median == null) return "No orders in this range yet";
    const first = `Median basket ${F.inr(b.median)}`;
    const m = mins[0];
    if (m) {
      const above = shareBetween(b.values, m.min, m.min + 50);
      const below = shareBetween(b.values, m.min - 50, m.min);
      const word = above > below * 1.15 ? "more than" : above < below * 0.87 ? "fewer than" : "about as many as";
      return `${first}; ${F.pct(above, 0)} of orders land within ₹50 above the ${F.inr(m.min)} ${m.code} minimum, ${word} the ${F.pct(below, 0)} just below it`;
    }
    const q1 = b.values[Math.floor(b.values.length * 0.25)];
    const q3 = b.values[Math.floor(b.values.length * 0.75)];
    return `${first}; half of all orders fall between ${F.inr(q1)} and ${F.inr(q3)}`;
  }, [b, mins]);

  const pairs = b.pairs.map((p) => ({ ...p, an: ctx.catalog[p.a]?.product, bn: ctx.catalog[p.b]?.product }));

  return (
    <Panel
      span={5}
      id="sl-basket"
      title="Basket"
      takeaway={takeaway}
      sources={["APP", "CTR"]}
      csv={() => ({ filename: "sales-basket", rows: [["From ₹", "To ₹", "Orders"], ...hist.bins.map((x) => [x.from, x.to, x.count])] })}
      footnote={`Order value before discounts, the amount a minimum spend tests; ${F.count(b.orders)} orders${hist.above ? `, ${F.count(hist.above)} above ${F.inr(hist.hi)} not drawn` : ""}. Lift: how many times more often two items share an order than chance would put them together.`}
      bodyHeight={320}
    >
      {({ tableView }) => (
        <div className="space-y-4">
          <Histogram tableView={tableView} bins={hist.bins} markers={markers} format={(v) => F.inr(v)} noun="orders" height={232} ariaLabel="Orders by order value in ₹50 steps" />
          <div>
            <p className="mb-1 flex items-baseline justify-between text-overline text-fg-2">
              <span>Bought together</span>
              <span title="Times more often than chance">Lift</span>
            </p>
            {tableView ? (
              <ChartTable
                caption="Item pairs by lift"
                columns={[
                  { key: "pair", header: "Pair" },
                  { key: "lift", header: "Lift", align: "right" },
                  { key: "n", header: "Orders", align: "right" },
                ]}
                rows={pairs.map((p) => ({ pair: `${p.an?.name ?? "?"} + ${p.bn?.name ?? "?"}`, lift: F.ratio(p.lift, 1), n: F.count(p.n) }))}
              />
            ) : pairs.length ? (
              <ol className="divide-y divide-hairline">
                {pairs.map((p) => (
                  <li key={`${p.a}-${p.b}`} className="flex items-center gap-3 py-1.5">
                    <span className="min-w-0 flex-1 truncate text-label text-fg">
                      <PairLink name={p.an?.name} onClick={() => p.an && onOpenItem(p.an.id)} />
                      <span className="px-1 text-fg-3">+</span>
                      <PairLink name={p.bn?.name} onClick={() => p.bn && onOpenItem(p.bn.id)} />
                    </span>
                    <span className="shrink-0 text-caption text-fg-2 tnum">{F.count(p.n)} orders</span>
                    <span className="w-11 shrink-0 text-right text-label font-semibold text-fg tnum">{F.ratio(p.lift, 1)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-2 text-label text-fg-2">Too few orders to find pairs that beat chance.</p>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}

function PairLink({ name, onClick }: { name?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-xs font-[inherit] underline-offset-2 hover:underline">
      {name ?? "Unknown item"}
    </button>
  );
}

