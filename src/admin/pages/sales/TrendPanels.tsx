/* Sales over time (8) and Channel mix (4), plan §4.2 row 1. Channel colours follow the entity
   (palette.ts: app-seat slot 1, walk-up slot 2, app-pickup slot 3), so app is navy and counter gold. */
import { useMemo } from "react";
import { ChartTable } from "../../charts/ChartTable";
import { LineChart, SegmentedBar, StackedBar } from "../../charts";
import { colorFor } from "../../charts/palette";
import { DeltaText, Panel } from "../../ui";
import { CHANNELS } from "../../data/entities";
import type { ChannelId } from "../../data/types";
import { agg, timeKeys, useAdminData, useMetrics, useSeries } from "../../metrics/hooks";
import { delta as deltaOf } from "../../metrics/compare";
import { getMetric } from "../../metrics/registry";
import * as F from "../../metrics/format";
import { usePageParam } from "../../state/filters";
import { Segmented } from "../overview/common/Segmented";
import { useAdminHref } from "../overview/common/links";
import { CHANNEL_WORD, cap, moversSentence, periodPhrase, rangeDays, useChannelsInScope, useSplit } from "./model";

const MODES = [
  { value: "stacked", label: "Stacked" },
  { value: "lines", label: "Lines" },
  { value: "share", label: "Share %" },
] as const;
type Mode = (typeof MODES)[number]["value"];

/* ---------------- Sales over time ---------------- */

export function SalesOverTime() {
  const d = useAdminData();
  const { ctx, ds, filters, grain, compare, compareLabel, isLive } = d;
  const href = useAdminHref();
  const [raw, setMode] = usePageParam("sl.mode", "stacked");
  const mode = (MODES.some((m) => m.value === raw) ? raw : "stacked") as Mode;
  const channels = useChannelsInScope();
  const total = useSeries("net_sales", grain);
  const split = useSplit("net_sales", "channel");
  const period = periodPhrase(d);
  const days = rangeDays(filters, ds.today);
  const multiDayHours = grain === "hour" && days > 1;

  const buckets = useMemo(() => {
    const keys = timeKeys(grain, ctx, filters);
    const by = agg(ctx, filters, grain, "channel");
    return keys.map((k, i) => {
      const dt = new Date(k.t);
      const label =
        grain === "hour" ? (multiDayHours ? `${F.weekdayShort(dt.getDay())} ${F.hourLabel(dt.getHours())}` : F.hourLabel(dt.getHours())) : grain === "week" ? F.dateShort(k.t) : keys.length <= 10 ? F.dateWithDay(k.t) : F.dateShort(k.t);
      const tipLabel = grain === "hour" ? `${F.dateWithDay(k.t)}, ${F.hourLabel(dt.getHours())}` : grain === "week" ? `Week of ${F.dateWithDay(k.t)}` : F.dateWithDay(k.t);
      const vals = Object.fromEntries(CHANNELS.map((c) => [c.id, by.get(`${k.key}|${c.id}`)?.net ?? 0])) as Record<ChannelId, number>;
      return { key: k.key, t: k.t, label, tipLabel, vals, compareTotal: total.compare?.[i]?.v ?? null };
    });
  }, [ctx, filters, grain, total.compare, multiDayHours]);

  const sum = buckets.reduce((a, b) => a + channels.reduce((x, c) => x + b.vals[c.id], 0), 0);
  const prevSum = total.compare ? total.compare.reduce((a, p) => a + (p.v ?? 0), 0) : null;
  const unit = grain === "hour" ? "hour" : grain === "week" ? "week" : "day";

  const takeaway = useMemo(() => {
    if (!sum) return "No sales in this range yet";
    const rel = prevSum ? (sum - prevSum) / prevSum : null;
    const vs = rel != null && period ? (Math.abs(rel) < 0.005 ? `level with ${period}` : `${rel > 0 ? "up" : "down"} ${F.pct(Math.abs(rel), Math.abs(rel) >= 0.1 ? 0 : 1)} against ${period}`) : null;
    const single = days === 1;
    const lead = single ? (isLive ? `${F.inrCompact(sum)} so far today` : `${F.inrCompact(sum)} on ${F.dateWithDay(ds.days[filters.from])}`) : `${F.inrCompact(sum)} over ${days} days`;
    if (mode === "lines") {
      const mv = period ? moversSentence(channels.map((c) => ({ label: CHANNEL_WORD[c.id], rel: rel != null ? relOf(split.get(c.id)) : null })), period, "channels") : null;
      if (mv) return mv;
      const wins = new Map<ChannelId, number>();
      for (const b of buckets) {
        const top = channels.reduce((a, c) => (b.vals[c.id] > b.vals[a.id] ? c : a), channels[0]);
        if (b.vals[top.id] > 0) wins.set(top.id, (wins.get(top.id) ?? 0) + 1);
      }
      const best = [...wins.entries()].sort((a, b) => b[1] - a[1])[0];
      const n = buckets.filter((b) => channels.some((c) => b.vals[c.id] > 0)).length;
      return best ? `${cap(CHANNEL_WORD[best[0]])} leads in ${best[1]} of ${n} ${unit}s` : lead;
    }
    if (mode === "share") {
      if (channels.length < 2) return `Only ${CHANNEL_WORD[channels[0].id]} is in the channel filter, so every bar is 100%`;
      const appIds = channels.filter((c) => c.id !== "walkup").map((c) => c.id);
      const app = appIds.reduce((a, id) => a + (split.get(id)?.value ?? 0), 0);
      const appPrev = appIds.reduce((a, id) => a + (split.get(id)?.compare ?? 0), 0);
      const all = channels.reduce((a, c) => a + (split.get(c.id)?.value ?? 0), 0);
      const allPrev = channels.reduce((a, c) => a + (split.get(c.id)?.compare ?? 0), 0);
      if (!appIds.length) return "Only walk-up is in the channel filter, so every bar is 100%";
      const sh = all ? app / all : 0;
      const shPrev = allPrev ? appPrev / allPrev : null;
      let peak = { label: "", v: -1 };
      for (const b of buckets) {
        const tot = channels.reduce((x, c) => x + b.vals[c.id], 0);
        const a = appIds.reduce((x, id) => x + b.vals[id], 0);
        if (tot > 0 && a / tot > peak.v) peak = { label: b.tipLabel, v: a / tot };
      }
      const word = appIds.length === 2 ? "The app" : cap(CHANNEL_WORD[appIds[0]]);
      const change = shPrev != null && period ? (Math.abs(sh - shPrev) < 0.0005 ? `, level with ${period}` : `, ${sh > shPrev ? "up" : "down"} ${F.pp(Math.abs(sh - shPrev)).replace("+", "")} against ${period}`) : "";
      return buckets.length > 1 && peak.v >= 0 ? `${word} takes ${F.pct(sh, 0)} of sales${change}; highest ${grain === "hour" ? "at" : "on"} ${peak.label} (${F.pct(peak.v, 0)})` : `${word} takes ${F.pct(sh, 0)} of sales${change}`;
    }
    // Stacked: total, change, and the strongest bucket.
    let best = buckets[0];
    for (const b of buckets) if (channels.reduce((x, c) => x + b.vals[c.id], 0) > channels.reduce((x, c) => x + best.vals[c.id], 0)) best = b;
    const bestV = channels.reduce((x, c) => x + best.vals[c.id], 0);
    const bestPart = buckets.length > 1 ? `; ${grain === "hour" ? "busiest hour" : `best ${unit}`} ${grain === "week" ? `starting ${F.dateShort(best.t)}` : grain === "hour" ? (multiDayHours ? best.tipLabel : F.hourLabel(new Date(best.t).getHours())) : F.dateWithDay(best.t)} at ${F.inrCompact(bestV)}` : "";
    return `${lead}${vs ? `, ${vs}` : ""}${bestPart}`;
  }, [sum, prevSum, period, days, isLive, ds, filters, mode, channels, split, buckets, unit, grain, multiDayHours]);

  const series = channels.map((c) => ({ key: c.id, label: c.label }));
  const stackData = buckets.map((b) => ({ key: b.key, label: b.label, segments: channels.map((c) => ({ seriesKey: c.id, value: b.vals[c.id] })), compareTotal: mode === "stacked" ? b.compareTotal : null }));
  const ghostNote = compare && mode === "stacked" ? (compare.stackDays?.length ? `Grey ticks: the usual ${F.WEEKDAY_LONG[ds.weekday[ds.today]]} hour by hour (average of the last 4).` : `Grey ticks: the total for the matching ${unit} in ${compareLabel?.replace(/^vs /, "")}.`) : null;

  return (
    <Panel
      span={8}
      id="sl-time"
      title={`Net sales by ${unit}, by channel`}
      takeaway={takeaway}
      sources={["APP", "CTR"]}
      controls={<Segmented label="Chart mode" value={mode} onChange={(v) => setMode(v)} options={[...MODES]} />}
      exploreHref={href("/admin/explore", { "ex.mode": "trend", "ex.m": "net_sales,app_share" })}
      csv={() => ({
        filename: "sales-by-channel",
        rows: [["Period", ...channels.map((c) => c.label), "Total", compareLabel ?? "Compare"], ...buckets.map((b) => [b.tipLabel, ...channels.map((c) => Math.round(b.vals[c.id])), Math.round(channels.reduce((x, c) => x + b.vals[c.id], 0)), b.compareTotal == null ? null : Math.round(b.compareTotal)])],
      })}
      footnote={[ghostNote, "Net sales after discounts, before GST and fees. Click a legend entry to isolate a channel."].filter(Boolean).join(" ")}
      bodyHeight={330}
    >
      {({ tableView }) =>
        mode === "lines" ? (
          <LineChart
            tableView={tableView}
            height={330}
            dimension="channel"
            series={channels.map((c) => ({ key: c.id, label: c.label, points: buckets.map((b) => ({ t: b.t, v: b.vals[c.id] })) }))}
            yFormat={F.inrCompact}
            xFormat={grain === "hour" ? (t) => (multiDayHours ? `${F.dateWithDay(t)}, ${F.clock(t)}` : F.clock(t)) : grain === "week" ? (t) => `Week of ${F.dateShort(t)}` : undefined}
            zero
            ariaLabel={`Net sales by ${unit} for each channel`}
          />
        ) : (
          <StackedBar
            tableView={tableView}
            height={330}
            // The kit centres the last date under the last bar; let it run into the card padding instead of clipping.
            className="[&_svg]:overflow-visible"
            data={stackData}
            series={series}
            dimension="channel"
            mode={mode === "share" ? "share" : "absolute"}
            valueFormat={F.inrCompact}
            showTotals={mode === "stacked" && buckets.length <= 16}
            compareLabel={compareLabel ? compareLabel.replace(/^vs /, "") : undefined}
            ariaLabel={`Net sales by ${unit}, stacked by channel${mode === "share" ? " as shares of each bar" : ""}`}
          />
        )
      }
    </Panel>
  );
}

function relOf(r: { value: number | null; compare: number | null } | undefined): number | null {
  return r && r.value != null && r.compare ? (r.value - r.compare) / r.compare : null;
}

/* ---------------- Channel mix ---------------- */

export function ChannelMix() {
  const d = useAdminData();
  const channels = useChannelsInScope();
  const net = useSplit("net_sales", "channel");
  const aov = useSplit("aov", "channel");
  const orders = useSplit("orders", "channel");
  const [appShare, seatShare] = useMetrics(["app_share", "seat_share"], { noSpark: true });
  const shareDef = getMetric("mix_share");
  const period = periodPhrase(d);

  const rows = useMemo(() => {
    const tot = channels.reduce((a, c) => a + (net.get(c.id)?.value ?? 0), 0);
    const totPrev = channels.reduce((a, c) => a + (net.get(c.id)?.compare ?? 0), 0);
    return channels.map((c) => {
      const n = net.get(c.id);
      const share = tot ? (n?.value ?? 0) / tot : null;
      const sharePrev = d.compare && totPrev ? (n?.compare ?? 0) / totPrev : null;
      return { id: c.id, label: c.label, net: n?.value ?? 0, share, shareDelta: d.compare ? deltaOf(share, sharePrev, shareDef) : null, orders: orders.get(c.id)?.value ?? 0, aov: aov.get(c.id) ?? null };
    });
  }, [channels, net, aov, orders, d.compare, shareDef]);

  const takeaway = useMemo(() => {
    const live = rows.filter((r) => r.net > 0);
    if (!live.length) return "No sales in this range yet";
    if (live.length === 1) return `All sales in this view come through ${CHANNEL_WORD[live[0].id]}`;
    const top = [...live].sort((a, b) => b.net - a.net)[0];
    const big = [...live].filter((r) => r.aov?.value != null).sort((a, b) => (b.aov!.value ?? 0) - (a.aov!.value ?? 0))[0];
    const mover = [...live].filter((r) => r.shareDelta?.abs != null && !r.shareDelta.noChange).sort((a, b) => Math.abs(b.shareDelta!.abs!) - Math.abs(a.shareDelta!.abs!))[0];
    const first = `${cap(CHANNEL_WORD[top.id])} carries ${F.pct(top.share ?? 0, 0)} of sales`;
    if (mover && period && Math.abs(mover.shareDelta!.abs!) >= 0.01 && mover.id === top.id) return `${first}, ${mover.shareDelta!.abs! > 0 ? "up" : "down"} ${F.pp(Math.abs(mover.shareDelta!.abs!)).replace("+", "")} against ${period}`;
    if (mover && period && Math.abs(mover.shareDelta!.abs!) >= 0.01) return `${first}; ${CHANNEL_WORD[mover.id]}'s share ${mover.shareDelta!.abs! > 0 ? "rose" : "fell"} ${F.pp(Math.abs(mover.shareDelta!.abs!)).replace("+", "")} against ${period}`;
    return big ? `${first}; ${CHANNEL_WORD[big.id]} orders are the biggest at ${F.inr(big.aov!.value!)}` : first;
  }, [rows, period]);

  return (
    <Panel
      span={4}
      id="sl-channels"
      title="Channel mix"
      takeaway={takeaway}
      sources={["APP", "CTR"]}
      csv={() => ({ filename: "sales-channel-mix", rows: [["Channel", "Net sales", "Share", "Orders", "AOV"], ...rows.map((r) => [r.label, Math.round(r.net), r.share == null ? null : Number((r.share * 100).toFixed(1)), r.orders, r.aov?.value == null ? null : Math.round(r.aov.value)])] })}
      footnote="Share of net sales. AOV is net sales ÷ orders in that channel; changes read against the compare period."
      bodyHeight={300}
    >
      {({ tableView }) =>
        tableView ? (
          <ChartTable
            caption="Net sales, share and average order value by channel"
            columns={[
              { key: "label", header: "Channel" },
              { key: "net", header: "Net sales", align: "right" },
              { key: "share", header: "Share", align: "right" },
              { key: "orders", header: "Orders", align: "right" },
              { key: "aov", header: "AOV", align: "right" },
              { key: "d", header: "AOV change", align: "right" },
            ]}
            rows={rows.map((r) => ({ label: r.label, net: F.inr(r.net), share: r.share == null ? "–" : F.pct(r.share, 1), orders: F.count(r.orders), aov: r.aov?.value == null ? "–" : F.inr(r.aov.value), d: r.aov?.delta?.text ?? "–" }))}
          />
        ) : (
          <div className="flex h-full flex-col">
            <SegmentedBar variant="tall" dimension="channel" parts={rows.map((r) => ({ key: r.id, label: r.label, value: r.net }))} format={F.inrCompact} ariaLabel="Share of net sales by channel" />
            <table className="mt-4 w-full">
              <caption className="sr-only">Net sales, share and average order value by channel</caption>
              <thead>
                <tr className="border-b border-hairline text-overline text-fg-2">
                  <th scope="col" className="pb-1.5 text-left font-[inherit]">
                    Channel
                  </th>
                  <th scope="col" className="pb-1.5 text-right font-[inherit]">
                    Share
                  </th>
                  <th scope="col" className="pb-1.5 text-right font-[inherit]">
                    AOV
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-hairline last:border-b-0">
                    <th scope="row" className="py-2 text-left font-[inherit]">
                      <span className="flex items-center gap-2">
                        <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colorFor("channel", r.id) }} />
                        <span className="min-w-0">
                          <span className="block truncate text-label text-fg">{r.label}</span>
                          <span className="block text-caption text-fg-2 tnum">
                            {F.inrCompact(r.net)} · {F.count(r.orders)} orders
                          </span>
                        </span>
                      </span>
                    </th>
                    <td className="py-2 text-right align-top">
                      <span className="block text-label text-fg tnum">{r.share == null ? F.DASH : F.pct(r.share, 0)}</span>
                      {r.shareDelta && <DeltaText delta={r.shareDelta} size="sm" hidePeriod />}
                    </td>
                    <td className="py-2 text-right align-top">
                      <span className="block text-label text-fg tnum">{r.aov?.value == null ? F.DASH : F.inr(r.aov.value)}</span>
                      {/* Rupee change only: the narrow panel has no room for the % as well. */}
                      {r.aov?.delta && <DeltaText delta={{ ...r.aov.delta, text: r.aov.delta.text.replace(/ \(.*\)$/, "") }} size="sm" hidePeriod />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-hairline pt-3">
              {[
                { label: "App share of sales", m: appShare },
                { label: "Seat delivery share", m: seatShare },
              ].map(({ label, m }) => (
                <div key={label} className="min-w-0">
                  <dt className="truncate text-caption text-fg-2" title={m.def.definition}>{label}</dt>
                  <dd className="adm-figure-sm text-fg">{m.na ?? m.display}</dd>
                  <dd>
                    <DeltaText delta={m.delta} size="sm" hidePeriod />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )
      }
    </Panel>
  );
}
