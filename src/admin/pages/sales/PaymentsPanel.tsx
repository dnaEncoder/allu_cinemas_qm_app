/* Payments & deductions (12), plan §4.2 row 5: a thin segmented bar of how guests paid, with a row per
   method, beside the deductions ledger as a figures table (six numbers read better as rows than as a
   waterfall): gross → discounts → net → GST → seat fees → refunds → collected. */
import { useMemo } from "react";
import { SegmentedBar } from "../../charts";
import { ChartTable } from "../../charts/ChartTable";
import { colorFor } from "../../charts/palette";
import { DeltaText, Panel } from "../../ui";
import { PAYMENT_LABEL } from "../../data/entities";
import { useAdminData, useMetrics } from "../../metrics/hooks";
import { delta as deltaOf } from "../../metrics/compare";
import { getMetric } from "../../metrics/registry";
import * as F from "../../metrics/format";
import type { MetricValue } from "../../metrics/types";
import { cn } from "@/lib/cn";
import { periodPhrase, useSplit } from "./model";

const METHODS = ["upi", "card", "wallet", "counter"] as const;

const LEDGER = [
  { id: "gross_sales", label: "Gross sales", sign: "", strong: false },
  { id: "discount_value", label: "Discounts given", sign: "−", strong: false },
  { id: "net_sales", label: "Net sales", sign: "=", strong: true },
  { id: "tax", label: "GST collected", sign: "+", strong: false },
  { id: "delivery_fees", label: "Seat-delivery fees", sign: "+", strong: false },
  { id: "refund_value", label: "Refunds", sign: "−", strong: false },
  { id: "sl_collected", label: "Collected", sign: "=", strong: true },
] as const;

export function PaymentsPanel() {
  const d = useAdminData();
  const net = useSplit("net_sales", "payment");
  const orders = useSplit("orders", "payment");
  const ms = useMetrics([...LEDGER.map((l) => l.id), "discount_rate"], { noSpark: true });
  const ledger = LEDGER.map((l, i) => ({ ...l, m: ms[i] }));
  const discRate = ms[LEDGER.length];
  const period = periodPhrase(d);
  const shareDef = getMetric("mix_share");

  const rows = useMemo(() => {
    const tot = METHODS.reduce((a, k) => a + (net.get(k)?.value ?? 0), 0);
    const totPrev = METHODS.reduce((a, k) => a + (net.get(k)?.compare ?? 0), 0);
    return METHODS.map((k) => {
      const v = net.get(k)?.value ?? 0;
      const share = tot ? v / tot : null;
      const sharePrev = d.compare && totPrev ? (net.get(k)?.compare ?? 0) / totPrev : null;
      return { key: k, label: PAYMENT_LABEL[k], net: v, orders: orders.get(k)?.value ?? 0, share, shareDelta: d.compare ? deltaOf(share, sharePrev, shareDef) : null };
    });
  }, [net, orders, d.compare, shareDef]);

  const takeaway = useMemo(() => {
    const live = rows.filter((r) => r.net > 0).sort((a, b) => b.net - a.net);
    if (!live.length) return "No payments in this range yet";
    const top = live[0];
    const first = `${top.label} carries ${F.pct(top.share ?? 0, 0)} of sales`;
    const dr = discRate.value;
    if (dr == null) return first;
    const drd = discRate.delta && !discRate.delta.noChange && period ? `, ${discRate.delta.abs! > 0 ? "up" : "down"} ${F.pp(Math.abs(discRate.delta.abs!)).replace("+", "")} against ${period}` : "";
    if (dr < 0.0005) return `${first}; no discounts were taken in this view`;
    return `${first}; discounts took ${F.pct(dr, 1)} off gross sales${drd}`;
  }, [rows, discRate, period]);

  return (
    <Panel
      span={12}
      id="sl-payments"
      title="Payments & deductions"
      takeaway={takeaway}
      sources={["APP", "CTR"]}
      csv={() => ({
        filename: "sales-payments-deductions",
        rows: [["Line", "Amount", d.compareLabel ?? "Compare"], ...ledger.map((l) => [l.label, l.m.value == null ? null : Math.round(l.m.value), l.m.compare == null ? null : Math.round(l.m.compare)]), [], ["Payment method", "Net sales", "Orders", "Share"], ...rows.map((r) => [r.label, Math.round(r.net), r.orders, r.share == null ? null : Number((r.share * 100).toFixed(1))])],
      })}
      footnote="Pay at counter: app orders paid at the counter by QR. GST is 5% of net item sales; seat-delivery fees are ₹30 where not waived by tier. Collected = net sales + GST + fees − refunds."
      bodyHeight={260}
    >
      {({ tableView }) => (
        <div className="grid grid-cols-2 gap-x-10 gap-y-4">
          <section aria-label="Payment methods" className="min-w-0">
            <p className="mb-2 text-overline text-fg-2">How guests paid</p>
            <SegmentedBar tableView={tableView} variant="thin" legend dimension="payment" parts={rows.map((r) => ({ key: r.key, label: r.label, value: r.net }))} format={F.inrCompact} ariaLabel="Share of net sales by payment method" />
            {!tableView && (
              <table className="mt-3 w-full">
                <caption className="sr-only">Net sales, orders and share by payment method</caption>
                <thead>
                  <tr className="border-b border-hairline text-overline text-fg-2">
                    <th scope="col" className="pb-1.5 text-left font-[inherit]">
                      Method
                    </th>
                    <th scope="col" className="pb-1.5 text-right font-[inherit]">
                      Orders
                    </th>
                    <th scope="col" className="pb-1.5 text-right font-[inherit]">
                      Net sales
                    </th>
                    <th scope="col" className="w-28 pb-1.5 text-right font-[inherit]">
                      Share
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key} className="border-b border-hairline last:border-b-0">
                      <th scope="row" className="py-2 text-left font-[inherit]">
                        <span className="flex items-center gap-2 text-label text-fg">
                          <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colorFor("payment", r.key) }} />
                          {r.label}
                        </span>
                      </th>
                      <td className="py-2 text-right text-label text-fg tnum">{F.count(r.orders)}</td>
                      <td className="py-2 text-right text-label text-fg tnum">{F.inr(r.net)}</td>
                      <td className="py-2 text-right">
                        <span className="text-label text-fg tnum">{r.share == null ? F.DASH : F.pct(r.share, 1)}</span>
                        {r.shareDelta && !r.shareDelta.noChange && r.shareDelta.abs != null && <span className="ml-1.5 text-caption text-fg-2 tnum">{F.pp(r.shareDelta.abs)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section aria-label="Deductions" className="min-w-0">
            <p className="mb-2 text-overline text-fg-2">From gross to collected</p>
            {tableView ? (
              <ChartTable
                caption="Deductions from gross sales to collected"
                columns={[
                  { key: "label", header: "Line" },
                  { key: "value", header: "Amount", align: "right" },
                  { key: "delta", header: "Change", align: "right" },
                ]}
                rows={ledger.map((l) => ({ label: `${l.sign ? `${l.sign} ` : ""}${l.label}`, value: l.m.value == null ? "–" : F.inr(l.m.value), delta: l.m.delta?.text ?? "–" }))}
              />
            ) : (
              <Ledger rows={ledger} gross={ledger[0].m.value} />
            )}
          </section>
        </div>
      )}
    </Panel>
  );
}

function Ledger({ rows, gross }: { rows: { id: string; label: string; sign: string; strong: boolean; m: MetricValue }[]; gross: number | null }) {
  return (
    <table className="w-full">
      <caption className="sr-only">Deductions from gross sales to collected</caption>
      <thead>
        <tr className="border-b border-hairline text-overline text-fg-2">
          <th scope="col" className="pb-1.5 text-left font-[inherit]">
            Line
          </th>
          <th scope="col" className="pb-1.5 text-right font-[inherit]">
            Of gross
          </th>
          <th scope="col" className="pb-1.5 text-right font-[inherit]">
            Amount
          </th>
          <th scope="col" className="w-36 pb-1.5 text-right font-[inherit]">
            Change
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className={cn("border-b border-hairline last:border-b-0", r.strong && "bg-surface-muted")}>
            <th scope="row" className={cn("py-1.5 text-left font-[inherit]", r.strong && "pl-2")}>
              <span className={cn("flex items-baseline gap-2 text-label", r.strong ? "font-semibold text-fg" : "text-fg")}>
                <span aria-hidden className="w-3 text-center text-fg-2 tnum">
                  {r.sign}
                </span>
                <span title={r.m.def.definition}>{r.label}</span>
              </span>
            </th>
            <td className="py-1.5 text-right text-caption text-fg-2 tnum">{gross && r.m.value != null && r.id !== "gross_sales" ? F.pct(r.m.value / gross, 1) : ""}</td>
            <td className={cn("py-1.5 text-right text-label tnum", r.strong ? "font-semibold text-fg" : "text-fg")}>{r.m.value == null ? F.DASH : `${r.sign === "−" && r.m.value ? F.MINUS : ""}${F.inr(r.m.value)}`}</td>
            <td className={cn("py-1.5 text-right", r.strong && "pr-2")}>
              <DeltaText delta={r.m.delta} size="sm" hidePeriod />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
